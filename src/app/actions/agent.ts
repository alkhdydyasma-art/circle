"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasLocale } from "@/i18n";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { sendWhatsApp } from "@/lib/whatsapp";
import type { FormState } from "./clinic";

// WhatsApp assistant settings, knowledge base and the conversations inbox. Reads and
// status changes run as the signed-in user (RLS: managers configure, front desk answers).

const uuid = z.string().uuid();
/** 05XXXXXXXX / 9665… / +9665… → +9665XXXXXXXX; empty → null; anything else stays and fails validation. */
const normalizeMobile = (v: string) => {
  const d = v.replace(/[\s-]/g, "");
  if (!d) return null;
  const m = /^(?:\+?966|0)?(5\d{8})$/.exec(d);
  return m ? `+966${m[1]}` : d;
};
const refresh = (fd: FormData, clinicId: string, page: string) => {
  const l = String(fd.get("lang") ?? "");
  revalidatePath(`/${hasLocale(l) ? l : "ar"}/portal/clinic/${clinicId}/${page}`);
};
const fail = (err: { code?: string } | null): FormState =>
  err?.code === "42501" ? { error: "denied" } : err?.code === "23514" || err?.code === "22023" ? { error: "invalid" } : err?.code === "23505" ? { error: "slug_taken" } : { error: "error" };

export async function saveAgentSettings(_: FormState, fd: FormData): Promise<FormState> {
  // The WhatsApp number field is only rendered for Circle staff (the database enforces it too).
  const withNumber = fd.has("whatsapp_phone_number_id");
  const p = z.object({
    clinicId: uuid,
    ai_agent_enabled: z.boolean(),
    whatsapp_phone_number_id: z.string().regex(/^\d{5,30}$/).nullable(),
    ai_agent_instructions: z.string().trim().max(2000),
    agent_mode: z.enum(["auto", "shadow"]),
    alert_phone: z.string().regex(/^\+9665\d{8}$/).nullable(),
  }).safeParse({
    clinicId: fd.get("clinicId"), ai_agent_enabled: fd.get("ai_agent_enabled") === "on",
    agent_mode: fd.get("agent_mode") === "auto" ? "auto" : "shadow",
    alert_phone: normalizeMobile(String(fd.get("alert_phone") ?? "")),
    whatsapp_phone_number_id: String(fd.get("whatsapp_phone_number_id") ?? "").trim() || null,
    ai_agent_instructions: fd.get("ai_agent_instructions") ?? "",
  });
  if (!p.success) return { error: "invalid" };
  const { clinicId, whatsapp_phone_number_id, ...rest } = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("clinic_sites")
    .update(withNumber ? { ...rest, whatsapp_phone_number_id } : rest)
    .eq("clinic_id", clinicId).select("clinic_id");
  if (error) return fail(error);
  if (!data?.length) return { error: "denied" };
  refresh(fd, clinicId, "automation");
  return { ok: true };
}

export async function saveKnowledge(_: FormState, fd: FormData): Promise<FormState> {
  const p = z.object({
    clinicId: uuid, id: uuid.optional(),
    title: z.string().trim().min(2).max(120), content: z.string().trim().min(2).max(3000),
  }).safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id") || undefined, title: fd.get("title"), content: fd.get("content") });
  if (!p.success) return { error: "invalid" };
  const { clinicId, id, ...row } = p.data;
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("clinic_knowledge").update(row).eq("id", id).eq("clinic_id", clinicId).select("id")
    : await supabase.from("clinic_knowledge").insert({ ...row, clinic_id: clinicId }).select("id");
  if (error) return fail(error);
  if (!data?.length) return { error: "denied" };
  refresh(fd, clinicId, "automation");
  return { ok: true };
}

export async function deleteKnowledge(fd: FormData) {
  const p = z.object({ clinicId: uuid, id: uuid }).safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id") });
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("clinic_knowledge").delete().eq("id", p.data.id).eq("clinic_id", p.data.clinicId);
  refresh(fd, p.data.clinicId, "automation");
}

// Clears the red emergency alert once a staff member has handled it.
export async function acknowledgeEmergency(fd: FormData) {
  const p = z.object({ clinicId: uuid, id: uuid }).safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id") });
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("conversations").update({ emergency_ack_at: new Date().toISOString(), needs_attention: false })
    .eq("id", p.data.id).eq("clinic_id", p.data.clinicId);
  const l = String(fd.get("lang") ?? "");
  revalidatePath(`/${hasLocale(l) ? l : "ar"}/portal/clinic/${p.data.clinicId}`, "layout");
}

// Take over (staff answers), hand back to the assistant, or close.
export async function setConversationStatus(fd: FormData) {
  const p = z.object({ clinicId: uuid, id: uuid, status: z.enum(["ai", "human", "closed"]) })
    .safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id"), status: fd.get("status") });
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("conversations")
    .update({ status: p.data.status, needs_attention: p.data.status === "human" ? true : false })
    .eq("id", p.data.id).eq("clinic_id", p.data.clinicId);
  refresh(fd, p.data.clinicId, "conversations");
}

// Staff reply: sent on WhatsApp through n8n, then recorded. Replying takes the chat over
// from the assistant so the two never answer at the same time.
export async function sendStaffReply(_: FormState, fd: FormData): Promise<FormState> {
  const p = z.object({ clinicId: uuid, id: uuid, body: z.string().trim().min(1).max(4000) })
    .safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id"), body: fd.get("body") });
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  // RLS: only the clinic's front desk can read this conversation.
  const { data: conv } = await supabase.from("conversations").select("id, patient_phone").eq("id", p.data.id).eq("clinic_id", p.data.clinicId).maybeSingle();
  if (!conv) return { error: "denied" };
  const { data: site } = await supabase.from("clinic_sites").select("whatsapp_phone_number_id").eq("clinic_id", p.data.clinicId).single();
  if (!site?.whatsapp_phone_number_id) return { error: "invalid" };
  try {
    await sendWhatsApp(site.whatsapp_phone_number_id, conv.patient_phone, p.data.body, p.data.clinicId);
  } catch (err) {
    console.error("[inbox] send failed", err instanceof Error ? err.message : err);
    return { error: "error" };
  }
  await createServiceClient().rpc("staff_reply", { p_conversation: conv.id, p_body: p.data.body });
  // A staff reply replaces any pending assistant draft.
  await supabase.from("conversations").update({ status: "human", needs_attention: false, draft: null }).eq("id", conv.id);
  refresh(fd, p.data.clinicId, "conversations");
  return { ok: true };
}

// ─── Shadow mode: approve or discard the assistant's draft ──────────────────
type Draft = { body: string; actions: { name: string; input: Record<string, unknown>; summary?: string }[] };

// Runs the proposed booking changes (each removed from the draft once done, so a retry never
// repeats one), then sends the — possibly edited — reply. If a change fails (the time was taken
// meanwhile…) nothing is sent and the front desk sees why.
export async function approveDraft(_: FormState, fd: FormData): Promise<FormState> {
  const p = z.object({ clinicId: uuid, id: uuid, body: z.string().trim().min(1).max(4000) })
    .safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id"), body: fd.get("body") });
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("id, patient_phone, draft")
    .eq("id", p.data.id).eq("clinic_id", p.data.clinicId).maybeSingle<{ id: string; patient_phone: string; draft: Draft | null }>();
  if (!conv) return { error: "denied" };
  if (!conv.draft) return { error: "invalid" };
  const { data: site } = await supabase.from("clinic_sites").select("whatsapp_phone_number_id").eq("clinic_id", p.data.clinicId).single();
  if (!site?.whatsapp_phone_number_id) return { error: "invalid" };

  const db = createServiceClient();
  const base = { p_clinic: p.data.clinicId, p_phone: conv.patient_phone };
  const pending = [...(conv.draft.actions ?? [])];
  while (pending.length) {
    const { name, input: a } = pending[0];
    const call =
      name === "book_appointment" ? db.rpc("agent_book", { ...base, p_full_name: a.patient_name, p_service: a.service_id, p_doctor: a.doctor_id, p_branch: a.branch_id, p_starts_at: a.starts_at, p_notes: a.notes ?? null })
      : name === "reschedule_appointment" ? db.rpc("agent_reschedule", { ...base, p_appt: a.appointment_id, p_starts_at: a.starts_at, p_doctor: a.doctor_id ?? null, p_branch: a.branch_id ?? null })
      : name === "cancel_appointment" ? db.rpc("agent_cancel", { ...base, p_appt: a.appointment_id })
      : name === "confirm_appointment" ? db.rpc("agent_confirm", { ...base, p_appt: a.appointment_id })
      : null;
    if (!call) { pending.shift(); continue; }
    const { error } = await call;
    if (error) {
      console.error("[inbox] draft action failed", name, error.message);
      return { error: /slot_unavailable|too_late|not_found/.test(error.message) ? "overlap" : "error" };
    }
    pending.shift();
    await db.from("conversations").update({ draft: { ...conv.draft, actions: pending } }).eq("id", conv.id);
  }

  try {
    await sendWhatsApp(site.whatsapp_phone_number_id, conv.patient_phone, p.data.body, p.data.clinicId);
  } catch (err) {
    console.error("[inbox] send failed", err instanceof Error ? err.message : err);
    return { error: "error" };
  }
  await db.rpc("agent_reply", { p_conversation: conv.id, p_body: p.data.body });
  await db.from("conversations").update({ draft: null, needs_attention: false }).eq("id", conv.id);
  refresh(fd, p.data.clinicId, "conversations");
  return { ok: true };
}

export async function discardDraft(fd: FormData) {
  const p = z.object({ clinicId: uuid, id: uuid }).safeParse({ clinicId: fd.get("clinicId"), id: fd.get("id") });
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("conversations").update({ draft: null }).eq("id", p.data.id).eq("clinic_id", p.data.clinicId);
  refresh(fd, p.data.clinicId, "conversations");
}
