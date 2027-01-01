import "server-only";
import { allow } from "@/lib/rate-limit";
import { errorText, recordOps } from "@/lib/ops";
import { createServiceClient } from "@/lib/supabase/server";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";

// WhatsApp alert to the clinic's alert phone (set in the dashboard) when a chat needs a person:
// an emergency, a hand-off, a draft waiting for approval (shadow mode) or an unanswered message.
// Uses the clinic's own WhatsApp number and the approved template `staff_alert`:
//   «تنبيه من سيركل لعيادة {{1}}: {{2}} — افتح المحادثات: {{3}}»
// Emergencies always alert; other kinds at most once per conversation per 30 minutes.
// Never throws: a failed alert is recorded for the operator and the patient flow continues.

export type AlertKind = "emergency" | "handoff" | "draft" | "waiting";

const TEXT: Record<AlertKind, string> = {
  emergency: "🚨 حالة طارئة محتملة من مريض",
  handoff: "محادثة تحتاج رد موظف",
  draft: "رد مقترح من المساعد ينتظر موافقتكم",
  waiting: "رسالة مريض تنتظر الرد",
};

export async function alertClinic(clinicId: string, conversationId: string, kind: AlertKind, detail?: string | null) {
  try {
    const db = createServiceClient();
    const { data: site } = await db.from("clinic_sites")
      .select("alert_phone, whatsapp_phone_number_id, clinics(name)").eq("clinic_id", clinicId).maybeSingle<{
        alert_phone: string | null; whatsapp_phone_number_id: string | null; clinics: { name: string } | null }>();
    if (!site?.alert_phone || !site.whatsapp_phone_number_id) return;
    if (kind !== "emergency" && !(await allow("staffAlert", `${conversationId}:${kind}`))) return;
    const base = (process.env.SITE_URL ?? "https://www.circlelabs.app").replace(/\/$/, "");
    // Patient details stay out of the alert (it leaves the Kingdom through WhatsApp): only the reason.
    const text = detail ? `${TEXT[kind]} (${detail.slice(0, 80)})` : TEXT[kind];
    await sendWhatsAppTemplate(site.whatsapp_phone_number_id, site.alert_phone, "staff_alert",
      [site.clinics?.name ?? "", text, `${base}/ar/portal/clinic/${clinicId}/conversations?c=${conversationId}`], clinicId);
  } catch (err) {
    await recordOps("whatsapp", "error", `staff alert (${kind}) failed: ${errorText(err)}`, clinicId);
  }
}
