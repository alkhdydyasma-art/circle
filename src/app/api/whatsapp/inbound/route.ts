import { z } from "zod";
import { runAgent, type AgentResult } from "@/lib/agent";
import { after } from "next/server";
import { alertClinic, type AlertKind } from "@/lib/staff-alert";
import { agentDegraded, errorText, fallbackReply, recordOps } from "@/lib/ops";
import { detectEmergency, emergencyReply } from "@/lib/emergency";
import { allow } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";
import { fromN8n } from "@/lib/whatsapp";

// POST /api/whatsapp/inbound — called by n8n for every WhatsApp message a patient sends to a
// clinic number. Records it, runs the AI assistant (unless staff took over or the clinic
// turned it off) and returns the reply for n8n to send. { reply: null } means "send nothing".
//
// One assistant run per conversation: a burst of messages gets ONE reply. Each request waits a
// moment, then only the request carrying the newest message may start a run; a message that
// arrives during a run is picked up by that run before it finishes (public.agent_claim/release).
// Shadow mode (clinic setting): the reply and any booking change become a draft the front desk
// approves in the inbox; nothing is sent or booked automatically. Emergencies are never drafted.

export const maxDuration = 60;

const body = z.object({
  phone_number_id: z.string().regex(/^\d{5,30}$/),
  from: z.string().min(8).max(20),
  name: z.string().max(120).optional().nullable(),
  message_id: z.string().min(1).max(200),
  type: z.string().max(30).default("text"),
  text: z.string().max(4096).optional().nullable(),
});

const BURST_MS = 2500;      // wait for the rest of a burst before answering
const RUN_BUDGET_MS = 30_000; // don't start another pass after this (maxDuration is 60s)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Clinic alerts go out after the response, so they never delay the patient's reply.
const alert = (clinicId: string, conversationId: string, kind: AlertKind, detail?: string | null) =>
  after(() => alertClinic(clinicId, conversationId, kind, detail));

const PLACEHOLDER: Record<string, string> = { audio: "[voice]", voice: "[voice]", image: "[image]", video: "[video]", document: "[document]", sticker: "[sticker]", location: "[location]" };

export async function POST(request: Request) {
  if (!fromN8n(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_body" }, { status: 400 });
  const m = parsed.data;
  // Quick-reply buttons (template "button", interactive replies) arrive with their title as text.
  const typed = ["text", "button", "interactive"].includes(m.type) && !!m.text?.trim();
  const text = typed ? m.text!.trim() : PLACEHOLDER[m.type] ?? `[${m.type}]`;
  if (!text) return Response.json({ reply: null });

  const db = createServiceClient();
  const { data: conv, error } = await db.rpc("agent_inbound", {
    p_phone_number_id: m.phone_number_id, p_from: m.from, p_name: m.name ?? null, p_wa_message_id: m.message_id, p_body: text,
  });
  if (error) {
    const known = /unknown_number|invalid_phone/.exec(error.message)?.[0];
    if (!known) {
      console.error("[whatsapp] inbound failed", error.message);
      await recordOps("whatsapp", "error", `agent_inbound: ${error.message}`);
    }
    return Response.json({ error: known ?? "error" }, { status: known ? 422 : 500 });
  }
  if (!conv) return Response.json({ reply: null, duplicate: true });
  const c = conv as { clinic_id: string; conversation_id: string; phone: string; status: string; ai_enabled: boolean };

  // Medical emergency protocol: checked before anything else and before any AI call.
  // Raises the red alert for the clinic, stops the assistant for this chat and sends the
  // fixed safety message (997 + clinic phone).
  const alarm = typed ? detectEmergency(text) : null;
  if (alarm) {
    await db.rpc("agent_emergency", { p_conversation: c.conversation_id, p_reason: `«${alarm}»` });
    alert(c.clinic_id, c.conversation_id, "emergency");
    if (!c.ai_enabled) return Response.json({ reply: null, emergency: true, conversation_id: c.conversation_id });
    const { data: site } = await db.from("clinic_sites").select("phone").eq("clinic_id", c.clinic_id).maybeSingle();
    const reply = emergencyReply(site?.phone);
    await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: reply });
    return Response.json({ reply, emergency: true, conversation_id: c.conversation_id });
  }

  // Staff handles this chat, or the assistant is off: the message waits in the inbox.
  if (!c.ai_enabled || c.status === "human") {
    alert(c.clinic_id, c.conversation_id, "waiting");
    return Response.json({ reply: null, conversation_id: c.conversation_id, handled_by: "staff" });
  }
  // Subscription lapsed (past the grace period): no model calls; messages wait in the inbox.
  const { data: bill } = await db.rpc("billing_state", { p_clinic: c.clinic_id });
  if (bill === "expired") return Response.json({ reply: null, conversation_id: c.conversation_id, handled_by: "staff", billing: "expired" });
  if (!(await allow("whatsapp", `${c.clinic_id}:${c.phone}`))) {
    await db.rpc("agent_handoff", { p_conversation: c.conversation_id, p_reason: "Too many messages in an hour" });
    alert(c.clinic_id, c.conversation_id, "handoff", "رسائل كثيرة خلال ساعة");
    return Response.json({ reply: null, conversation_id: c.conversation_id, handled_by: "staff" });
  }
  // Hard daily cost ceiling per clinic: past it, patients get the self-service booking link.
  if (!(await allow("agentDay", c.clinic_id))) {
    const reply = await fallbackReply(c.clinic_id);
    await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: reply });
    await recordOps("agent", "degraded", null, c.clinic_id);
    return Response.json({ reply, capped: true, conversation_id: c.conversation_id });
  }

  // Let the rest of a burst arrive, then answer only from the request with the newest message.
  await sleep(BURST_MS);
  const { data: claimed, error: claimError } = await db.rpc("agent_claim", { p_conversation: c.conversation_id, p_wa_message_id: m.message_id });
  // If the claim itself fails (e.g. database not migrated yet) answer anyway rather than stay silent.
  if (claimError) await recordOps("agent", "error", `agent_claim: ${claimError.message}`, c.clinic_id);
  else if (!claimed) return Response.json({ reply: null, conversation_id: c.conversation_id, covered: true });
  let seen = claimError ? 0 : Number(claimed);

  const { data: site } = await db.from("clinic_sites").select("agent_mode").eq("clinic_id", c.clinic_id).maybeSingle();
  const shadow = site?.agent_mode === "shadow";
  const started = Date.now();
  const replies: string[] = [];
  let last: AgentResult | null = null;
  let mode: "ok" | "degraded" | "fallback" = "ok";

  try {
    for (;;) {
      // Circuit breaker: while the assistant keeps failing, patients get the self-service link
      // straight away; 1 in 5 messages still goes to the assistant to detect recovery.
      if (!shadow && (await agentDegraded()) && Math.random() > 0.2) {
        const reply = await fallbackReply(c.clinic_id);
        await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: reply });
        await recordOps("agent", "degraded", null, c.clinic_id);
        replies.push(reply);
        mode = "degraded";
      } else {
        try {
          last = await runAgent({ clinicId: c.clinic_id, conversationId: c.conversation_id, phone: c.phone, shadow });
        } catch (err) {
          console.error("[whatsapp] agent failed", errorText(err));
          await recordOps("agent", "error", errorText(err), c.clinic_id, Date.now() - started);
          if (shadow) {
            // Nothing goes out in shadow mode: the front desk answers this one.
            await db.rpc("agent_handoff", { p_conversation: c.conversation_id, p_reason: "Assistant error in shadow mode" });
            alert(c.clinic_id, c.conversation_id, "waiting");
          } else {
            // The patient can still book or change their visit themselves; the chat stays with the
            // assistant, which answers the next message once the error clears.
            const reply = await fallbackReply(c.clinic_id);
            await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: reply });
            replies.push(reply);
            mode = "fallback";
          }
          break;
        }
        await recordOps("agent", last.failed ? "fallback" : "ok", last.failed ?? null, c.clinic_id, Date.now() - started);
        if (last.emergency) {
          // Safety message goes out at once, also in shadow mode.
          if (last.reply) await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: last.reply });
          if (last.reply) replies.push(last.reply);
          alert(c.clinic_id, c.conversation_id, "emergency");
          break;
        }
        if (shadow) {
          if (last.reply) {
            await db.rpc("agent_draft", { p_conversation: c.conversation_id, p_body: last.reply, p_actions: last.proposals ?? [] });
            alert(c.clinic_id, c.conversation_id, last.handoff ? "handoff" : "draft", last.handoffReason);
          }
        } else if (last.reply) {
          await db.rpc("agent_reply", { p_conversation: c.conversation_id, p_body: last.reply });
          replies.push(last.reply);
          if (last.handoff) alert(c.clinic_id, c.conversation_id, "handoff", last.handoffReason ?? last.failed);
        }
        if (last.handoff) break;
      }
      // Messages that arrived during this pass are answered before the chat is released.
      if (!seen) break; // no claim (see above): single pass
      const outOfTime = Date.now() - started > RUN_BUDGET_MS;
      const { data: next } = await db.rpc("agent_release", { p_conversation: c.conversation_id, p_seen: seen, p_give_up: outOfTime });
      if (!next) {
        if (outOfTime) alert(c.clinic_id, c.conversation_id, "waiting");
        seen = 0;
        break;
      }
      seen = Number(next);
    }
  } finally {
    // Always release (no-op if already released); a waiting message is flagged for staff.
    if (seen) await db.rpc("agent_release", { p_conversation: c.conversation_id, p_seen: seen, p_give_up: true });
  }

  const reply = replies.join("\n\n") || null;
  return Response.json({
    reply, conversation_id: c.conversation_id, shadow,
    ...(mode !== "ok" && { [mode]: true }),
    ...(last && { handoff: last.handoff, emergency: last.emergency, actions: last.actions }),
  });
}
