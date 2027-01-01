# n8n workflows for Circle

Importable workflows (n8n → Workflows → Import from file). They send WhatsApp messages through
the **WhatsApp Cloud API**. WhatsApp only allows free-form text inside the 24-hour window after
the person's last message, so reminders, confirmations and the weekly report use **approved
message templates**; replies of the AI assistant and the front desk are free text (they always
answer a patient who just wrote).

| File | What it does |
| --- | --- |
| `booking-confirmation.workflow.json` | Receives Circle's `appointment.booked` webhook and sends the patient a confirmation with their self-service link. |
| `reminders.workflow.json` | Every 30 minutes asks Circle for due reminders (`GET /api/v1/reminders`), sends each one, then marks it sent. |
| `whatsapp-agent.workflow.json` | Meta webhook for the clinic numbers: verifies Meta's signature, hands each patient message to Circle's AI assistant and sends its reply. |
| `whatsapp-send.workflow.json` | Internal webhook Circle uses to send a free-text message (front-desk replies from the **المحادثات** inbox). |
| `ops-monitor.workflow.json` | Every hour calls `POST /api/ops/tick`: recurring errors go to the auto-fix pipeline; fix results are read back. No AI calls. |
| `ops-summary.workflow.json` | Sundays 8:00 sends the founder the operations summary (`GET /api/ops/summary?days=7`) on WhatsApp. |
| `billing-reminders.workflow.json` | Daily 9:00: e-mails clinic owners before their trial or subscription ends (and during the 7-day grace), plus a daily digest to Circle (`GET /api/billing/due?days=3`). |
| `error-reporter.workflow.json` | n8n *Error Workflow*: any failed execution is reported to Circle (`POST /api/ops/report`). Set it as the error workflow of every Circle workflow. |
| `weekly-report.workflow.json` | Every Sunday 7:00 sends the clinic owner a summary of the past week (`GET /api/v1/reports?days=7`) — numbers only. |

## Setup

1. **Settings node**: every workflow starts with a node called **Settings** — set `circle_url`
   (Vercel: `https://www.circlelabs.app`; self-hosted: `http://app:3000`) and, where
   present, `phone_number_id` / `founder_whatsapp`. The workflows don't use `$env`, so they run on
   n8n Cloud and self-hosted n8n alike.
2. **Credentials** (all *Header Auth*):
   - *Circle clinic key*: `Authorization` = `Bearer ck_…` — create the key in Circle → **الأتمتة**. One key = one clinic.
   - *WhatsApp Cloud API*: `Authorization` = `Bearer <permanent access token>`.
   - *Circle webhook secret*: `x-circle-secret` = the value of `N8N_WEBHOOK_SECRET` in Circle (Vercel env, or `/opt/circle/supabase/.env`).
3. In Circle set `N8N_BOOKING_WEBHOOK_URL` and `N8N_SEND_WEBHOOK_URL` to the **production** URLs of
   the “Booking from Circle” and “Message from Circle” webhook nodes (self-hosted: `http://n8n:5678/webhook/<path>`).
4. In Circle → **الأتمتة**, tick “إرسال تذكير واتساب قبل الموعد” and choose how many hours before.
5. Submit the templates below in Meta Business Manager (category **Utility**, language **ar**)
   and wait for approval before activating the workflows.

## Templates to submit

Both templates carry **no treatment or doctor name** — WhatsApp is processed by Meta outside the
Kingdom, so messages include only what the patient needs to attend (data minimisation under PDPL).

`booking_confirmation` — 5 parameters:

```
مرحباً {{1}} 👋
تم تأكيد موعدك في {{2}} ✅
📅 {{3}}
📍 {{4}}

لتأكيد الحضور أو تغيير الموعد:
{{5}}
```

`weekly_report` — 8 parameters (to the owner; numbers only, no patient data):

```
📊 ملخص الأسبوع — {{1}}
المواعيد: {{2}} | تمت: {{3}}
نسبة عدم الحضور: {{4}}
الإيراد التقديري: {{5}}
مرضى جدد: {{6}}
مواعيد الأسبوع القادم: {{7}} (غير مؤكدة: {{8}})
```

`ops_summary` — 8 parameters (to the founder, `FOUNDER_WHATSAPP`; operations numbers only):

```
📡 تقرير تشغيل سيركل — آخر {{1}} أيام
رسائل ردّ عليها المساعد: {{2}} (95% خلال {{3}})
نسبة الأخطاء: {{4}}
حجوزات تأكدت تلقائياً: {{5}}
أخطاء عالجها النظام بنفسه: {{6}}
إصلاحات دُمجت: {{7}} | تنتظر موافقتك: {{8}}
```

`appointment_reminder` — 5 parameters, plus two **quick-reply buttons**: «أؤكد حضوري» and «أبغى أغيّر الموعد»
(a tap reaches the AI assistant as text, with the reminder in the chat history, so it confirms or starts a reschedule):

```
مرحباً {{1}} 👋
نذكّرك بموعدك في {{2}}
📅 {{3}}
📍 {{4}}

لتأكيد الحضور أو تغيير الموعد:
{{5}}
```

`appointment_reschedule` — 4 parameters (sent when a doctor's leave or a clinic closure covers a booked visit):

```
مرحباً {{1}}
نعتذر منك، موعدك في {{2}} بتاريخ {{3}} تأثر بتغيير في جدول العيادة.
اختر وقتاً جديداً يناسبك من هنا (أو ردّ على هذه الرسالة ونساعدك):
{{4}}
```

`staff_alert` — 3 parameters (to the clinic's alert mobile, set in Circle → الأتمتة; no patient details):

```
تنبيه من سيركل لعيادة {{1}}:
{{2}}
افتح المحادثات: {{3}}
```

## Several clinics

Each clinic has its own Circle key. Duplicate `reminders.workflow.json` per clinic and give each
copy that clinic's credential (the WhatsApp credential can be shared if you send from one number).

## WhatsApp AI assistant (built in)

Circle has its own assistant (Claude, by Anthropic) that answers patients on the clinic's WhatsApp
number: it books, reschedules, cancels and confirms from real open times, answers from the clinic
data and its **knowledge base**, and hands complaints, medical questions and anything unclear to
the front desk, who continue the chat from **المحادثات** in the dashboard.

How a message flows:

```
Patient ─WhatsApp─▶ Meta ─webhook─▶ n8n "WhatsApp agent" ─ answers Meta 200
   ─▶ POST {circle_url}/api/whatsapp/meta    Circle checks X-Hub-Signature-256, returns messages
   ─▶ POST {circle_url}/api/whatsapp/inbound (x-circle-secret)
        Circle: route by phone_number_id → store message → assistant (tools scoped to this
        clinic + this phone) → reply stored
   ◀─ { reply } ─ n8n sends it with the Graph API ─▶ Patient
Front desk reply (dashboard) ─▶ Circle ─▶ n8n "circle-send" webhook ─▶ Meta ─▶ Patient
```

Setup:

1. **Anthropic key**: set `ANTHROPIC_API_KEY` in Circle (default model `claude-haiku-4-5`, low cost).
2. **Meta app** (developers.facebook.com → WhatsApp): note the **App secret** and the number's
   *phone number id*. In Circle set `WHATSAPP_APP_SECRET` and `WHATSAPP_VERIFY_TOKEN` (any long
   random text). Meta's secrets stay in Circle; n8n only forwards the signed message.
3. Import `whatsapp-agent.workflow.json` and `whatsapp-send.workflow.json`, set `circle_url` in their
   Settings node, pick the *WhatsApp Cloud API* and *Circle webhook secret* credentials, and activate both.
4. In Meta → WhatsApp → Configuration → Webhook: callback URL = the **production** URL of the
   “Meta verification (GET)” node (`https://<your n8n>/webhook/whatsapp`), verify token = the same
   `WHATSAPP_VERIFY_TOKEN`; subscribe to **messages**.
5. In Circle (as Circle staff) → the clinic → **الأتمتة** → *المساعد الذكي على واتساب*: enter the
   phone number id, add knowledge entries (insurance, parking, offers…), and turn the assistant on.
   Only Circle staff can link a number, so no clinic can receive another clinic's messages.

Autonomy and safety:

- **Bookings confirm themselves** (clinic setting *تأكيد الحجوزات تلقائياً*, on by default): the
  database validates hours and prevents double-booking, so website, WhatsApp and dashboard
  bookings are `confirmed` immediately.
- **Medical emergencies**: a keyword check runs before any AI call (Arabic + English). On a
  match — or when the model calls `report_emergency` — the assistant stops for that chat, the
  patient gets a fixed message (997 + clinic phone), and a red alert appears on every dashboard
  page for owners, managers and reception until someone marks it handled.
- **Cost caps**: Haiku by default; ≤ 5 model calls and 1,024 output tokens per message; last 12
  messages of history; 20 AI replies per patient per hour; 500 per clinic per day (past that,
  patients get the booking link). Emergencies and outages cost no tokens.
- **Self-healing**: WhatsApp sends and n8n calls retry with backoff; the Anthropic SDK retries
  transient API errors; if the assistant keeps failing, a circuit breaker sends patients the
  self-service booking link and closes by itself once the assistant recovers.

Privacy: patient messages are sent to Anthropic to generate replies (disclose this in the clinic's
privacy notice); conversations are deleted after 90 days. The assistant never gives medical advice
and sends emergencies to 997.

## Operations: monitoring, auto-fix, summary

Every outcome (assistant replies and their speed, bookings, WhatsApp sends, n8n errors) is logged
in `ops_events` with personal data scrubbed (phones, e-mails, ids, quoted values). Errors are
grouped into `ops_incidents`.

Auto-fix pipeline (`.github/workflows/autofix.yml`):

1. The hourly ops monitor opens a GitHub issue labelled `auto-fix` for an incident that recurs
   (3+ times) or any booking failure — at most 3 per day and 5 in progress.
2. The workflow runs Claude Code on it (`--max-turns 30`), then types, lint, unit tests, all SQL
   security tests and the production build. If anything fails, nothing is proposed.
3. A verified fix becomes a pull request labelled `low-risk` or `sensitive` (security, database,
   patient data, money, AI, messaging, deployment). **It never merges by itself — you review and
   merge with one tap.** Vercel (demo) deploys the merge; on the server run `deploy/deploy.sh`.
4. The result is written back to the issue and appears in your Sunday summary.

Setup: in GitHub → repo → Settings → Secrets and variables → Actions, add `ANTHROPIC_API_KEY`;
create a fine-grained token (this repo only, *Issues: read & write*) and set `GITHUB_TOKEN` +
`GITHUB_REPO=owner/circle` for the app; import `ops-monitor`, `ops-summary` and
`error-reporter`, set `FOUNDER_WHATSAPP`, and submit the `ops_summary` template. Keep the
repository **private**: issues contain error text (scrubbed) and code locations.

## Reports

`GET /api/v1/reports?days=7` (1–92 days) returns the clinic's summary: visits by status, doctor,
service, source and day, no-show and cancellation rates, estimated revenue, new patients and
WhatsApp activity — counts only — plus a ready Arabic `message` and the `template_params` for
`weekly_report`. In `weekly-report.workflow.json` set the owner's number in the **Settings** node.
Managers see the same numbers live in **التقارير** and can download the period as CSV.

## Your own AI agent (API)

The same key lets an AI agent (n8n AI Agent node, or any tool-calling LLM) work for the clinic:

| Tool | Call |
| --- | --- |
| Clinic facts (RAG context) | `GET /api/v1/clinic` |
| Open times | `GET /api/v1/slots?service=…&day=YYYY-MM-DD[&doctor=…]` |
| Book | `POST /api/v1/appointments` `{ service_id, doctor_id, branch_id, starts_at, full_name, phone, source: "whatsapp" }` |
| Patient's bookings | `GET /api/v1/appointments?phone=05…` |
| Reschedule | `POST /api/v1/appointments/{id}/reschedule` `{ phone, starts_at }` |
| Cancel | `POST /api/v1/appointments/{id}/cancel` `{ phone }` |

Reschedule/cancel require the patient's phone to match the appointment, so the agent can only act
for the person it is chatting with. Changes respect the clinic's cutoff (“too_late_to_change”).
