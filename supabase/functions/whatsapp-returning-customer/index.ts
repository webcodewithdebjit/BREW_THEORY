// Supabase Edge Function: WhatsApp returning-customer sender + Meta webhook.
// Secrets are configured with `supabase secrets set`; none belong in frontend files.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ACCESS_TOKEN = Deno.env.get("WHATSAPP_ACCESS_TOKEN")!;
const PHONE_NUMBER_ID = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")!;
const VERIFY_TOKEN = Deno.env.get("WHATSAPP_VERIFY_TOKEN")!;
const APP_SECRET = Deno.env.get("WHATSAPP_APP_SECRET")!;
const WEBHOOK_SECRET = Deno.env.get("WHATSAPP_WEBHOOK_SECRET")!;
const sb = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function validMetaSignature(req: Request, body: string) {
  const received = req.headers.get("x-hub-signature-256") || "";
  if (!APP_SECRET || !received.startsWith("sha256=")) return false;
  const expected = "sha256=" + await hmacHex(APP_SECRET, body);
  return received.length === expected.length && received === expected;
}
async function updateIncoming(payload: any) {
  const entries = payload?.entry || [];
  for (const entry of entries) for (const change of entry?.changes || []) {
    const value = change?.value || {};
    for (const msg of value.messages || []) {
      const text = String(msg?.text?.body || "").trim().toUpperCase();
      if (["STOP", "UNSUBSCRIBE", "CANCEL", "QUIT", "ব বন্ধ", "বন্ধ"].includes(text)) {
        const phone = String(msg.from || "").replace(/\D/g, "").slice(-10);
        if (phone) {
          await sb.from("customers").update({ whatsapp_opt_in: false, consent_at: null }).eq("phone_normalized", phone);
        }
      }
    }
    for (const status of value.statuses || []) {
      if (!status.id) continue;
      const state = ["sent", "delivered", "read", "failed"].includes(status.status) ? status.status : null;
      if (!state) continue;
      await sb.from("whatsapp_message_log").update({
        status: state,
        error_message: status.errors?.[0]?.title || status.errors?.[0]?.message || null,
        updated_at: new Date().toISOString()
      }).eq("whatsapp_message_id", status.id);
    }
  }
}
async function processOne(queueId: string) {
  const { data: found, error: qe } = await sb.from("whatsapp_message_queue").select("*").eq("id", queueId).maybeSingle();
  if (qe || !found) return;
  if (["sent", "skipped", "processing", "failed"].includes(found.status)) return;
  if (found.status === "pending" && found.next_attempt_at && Date.parse(found.next_attempt_at) > Date.now()) return;
  // Atomic claim prevents simultaneous DB webhook + cron invocations from sending twice.
  const { data: q } = await sb.from("whatsapp_message_queue")
    .update({ status: "processing", attempts: found.attempts + 1, updated_at: new Date().toISOString() })
    .eq("id", queueId).eq("status", "pending").select("*").maybeSingle();
  if (!q) return;
  const { data: settings } = await sb.from("whatsapp_settings").select("*").eq("id", 1).maybeSingle();
  const { data: customer } = await sb.from("customers").select("*").eq("id", q.customer_id).maybeSingle();
  if (!settings?.enabled || !customer?.whatsapp_opt_in) {
    await sb.from("whatsapp_message_queue").update({ status: "skipped", updated_at: new Date().toISOString() }).eq("id", queueId);
    await sb.from("whatsapp_message_log").upsert({
      queue_id: queueId, customer_id: q.customer_id, order_id: q.order_id,
      phone_normalized: customer?.phone_normalized || "", status: "skipped",
      template_name: settings?.template_name || null, updated_at: new Date().toISOString()
    }, { onConflict: "queue_id" });
    return;
  }
  const cooldownStart = new Date(Date.now() - Number(settings.cooldown_hours || 24) * 3600_000).toISOString();
  const { data: recent } = await sb.from("whatsapp_message_log").select("id")
    .eq("customer_id", q.customer_id).in("status", ["sent", "delivered", "read"])
    .gte("sent_at", cooldownStart).limit(1);
  if (recent?.length) {
    await sb.from("whatsapp_message_queue").update({ status: "skipped", updated_at: new Date().toISOString() }).eq("id", queueId);
    await sb.from("whatsapp_message_log").upsert({
      queue_id: queueId, customer_id: q.customer_id, order_id: q.order_id,
      phone_normalized: customer.phone_normalized, status: "skipped",
      template_name: settings.template_name, error_message: "Cooldown active",
      updated_at: new Date().toISOString()
    }, { onConflict: "queue_id" });
    return;
  }
  const to = "91" + customer.phone_normalized;
  let retryableFailure = false;
  try {
    if (!ACCESS_TOKEN || !PHONE_NUMBER_ID) { retryableFailure = true; throw new Error("WhatsApp Cloud API secrets are not configured"); }
    const response = await fetch(`https://graph.facebook.com/v27.0/${PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", recipient_type: "individual", to,
        type: "template",
        template: {
          name: settings.template_name,
          language: { code: settings.language_code || "bn" },
          components: [{ type: "body", parameters: [{ type: "text", text: String(customer.name || "বন্ধু").slice(0, 60) }] }]
        }
      })
    });
    let result: any;
    try { result = await response.json(); } catch { throw new Error("WhatsApp API response could not be read; manual review required to avoid duplicate sends"); }
    if (!response.ok) {
      retryableFailure = response.status === 429 || response.status === 408;
      throw new Error(result?.error?.message || `WhatsApp API returned ${response.status}`);
    }
    const wamid = result?.messages?.[0]?.id || null;
    await sb.from("whatsapp_message_log").upsert({
      queue_id: queueId, customer_id: q.customer_id, order_id: q.order_id,
      phone_normalized: customer.phone_normalized, status: "sent",
      template_name: settings.template_name, whatsapp_message_id: wamid,
      sent_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }, { onConflict: "queue_id" });
    await sb.from("whatsapp_message_queue").update({ status: "sent", last_error: null, updated_at: new Date().toISOString() }).eq("id", queueId);
  } catch (err) {
    const message = String((err as Error)?.message || err).slice(0, 1000);
    const attempts = q.attempts;
    const shouldRetry = retryableFailure && attempts < 8;
    const delayMinutes = Math.min(60 * 24, 5 * Math.pow(2, Math.min(attempts, 8)));
    await sb.from("whatsapp_message_log").upsert({
      queue_id: queueId, customer_id: q.customer_id, order_id: q.order_id,
      phone_normalized: customer.phone_normalized, status: "failed",
      template_name: settings.template_name, error_message: message,
      updated_at: new Date().toISOString()
    }, { onConflict: "queue_id" });
    await sb.from("whatsapp_message_queue").update({
      status: shouldRetry ? "pending" : "failed", last_error: message,
      next_attempt_at: shouldRetry ? new Date(Date.now() + delayMinutes * 60_000).toISOString() : q.next_attempt_at,
      updated_at: new Date().toISOString()
    }).eq("id", queueId);
  }
}
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === VERIFY_TOKEN && challenge) return new Response(challenge, { status: 200 });
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await req.text();
  // Meta sends signed webhook events; Supabase DB webhooks/cron use the private
  // shared webhook secret. No unauthenticated sender endpoint is exposed.
  if (req.headers.get("x-webhook-secret") === WEBHOOK_SECRET && WEBHOOK_SECRET) {
    let payload: any = {};
    try { payload = JSON.parse(body); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (payload?.type === "INSERT" && payload?.table === "whatsapp_message_queue" && payload?.record?.id) {
      await processOne(payload.record.id);
      return json({ ok: true });
    }
    if (payload?.mode === "retry") {
      // A stale processing row has an uncertain external send result. Mark it
      // failed for owner review rather than automatically sending a duplicate.
      await sb.from("whatsapp_message_queue").update({
        status: "failed", last_error: "Send outcome uncertain after worker timeout; review before retrying.",
        updated_at: new Date().toISOString()
      }).eq("status", "processing").lt("updated_at", new Date(Date.now()-10*60_000).toISOString());
      const { data: stale } = await sb.from("whatsapp_message_queue").select("id,last_error")
        .eq("status","failed").like("last_error","Send outcome uncertain after worker timeout%");
      for (const item of stale || []) await sb.from("whatsapp_message_log").update({
        status: "failed", error_message: item.last_error, updated_at: new Date().toISOString()
      }).eq("queue_id", item.id);
      const { data: due } = await sb.from("whatsapp_message_queue").select("id")
        .eq("status", "pending").lte("next_attempt_at", new Date().toISOString()).limit(100);
      for (const item of due || []) await processOne(item.id);
      return json({ processed: due?.length || 0 });
    }
    return json({ ok: true });
  }
  if (!(await validMetaSignature(req, body))) return json({ error: "Invalid webhook signature" }, 401);
  try { await updateIncoming(JSON.parse(body)); } catch { return json({ error: "Webhook processing failed" }, 500); }
  return json({ ok: true });
});
