# BREW THEORY — Existing website + secure Supabase CRM upgrade

This package keeps the existing BREW THEORY HTML/CSS/JavaScript website, design, images, ordering flow, menu, reviews, and hidden owner dashboard. It adds database-backed customer history, opt-in WhatsApp automation, gallery moderation, and owner-only CRM views.

## What changed

- Removed the hardcoded Supabase URL/anon key from `js/db.js` and removed the old `js/supabase-config.js`.
- Added `js/supabaseClient.js`, `.env.example`, `.gitignore`, `package.json`, and `scripts/build-config.js`.
- Added a SQL migration in `supabase/migrations/` for customer profiles, visits, returning-customer tracking, WhatsApp queue/log/settings, customer gallery storage, RLS, and the order RPC consent parameter.
- Added the `whatsapp-returning-customer` Supabase Edge Function. It sends approved WhatsApp template messages, handles cooldown/idempotency/retries, processes Meta delivery callbacks, and recognizes STOP/UNSUBSCRIBE to revoke consent.
- Connected the existing owner dashboard to Customers, visit history, Gallery moderation, WhatsApp settings, and message history.
- Reviews now load from Supabase rather than treating browser localStorage as the source of truth; legacy browser-only reviews are migrated gradually on the browser that has them. Customer gallery photos are uploaded to private Supabase Storage and remain pending until approved by the owner. Existing local gallery photos are offered a one-time browser-side migration when the upgraded site is first opened in that browser.

## 1. Configure the existing Supabase project

If you already ran the original `admin.sql`, do not run it again. If you have not set up Supabase yet, follow the existing `admin.sql` and the original owner setup instructions first.

1. Open Supabase → SQL Editor.
2. Run `supabase/migrations/202612010001_brew_theory_crm_whatsapp.sql` after the original `admin.sql`.
3. Confirm the migration completes. It backfills customer and visit history from existing orders.
4. Keep Auth sign-up disabled. The existing owner login is through Supabase Auth; RLS checks the owner role.
5. Check that `customers`, `customer_visits`, `whatsapp_settings`, `whatsapp_message_queue`, `whatsapp_message_log`, and `customer_gallery` have RLS enabled.

The migration does not create a new website or replace your menu/order tables. It extends the existing schema. Customer phone numbers, visit history, and message logs are only readable by the owner through RLS. Public customers continue to use the order/track/review RPCs, not direct order-table access.

## 2. Configure browser Supabase settings safely

A static HTML website cannot read a server `.env` file directly. The included build script creates `js/runtime-config.js` from local `.env` values.

1. Copy `.env.example` to `.env` in the project root.
2. Set only:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (or your Supabase publishable key, if your project uses the newer key format)
3. Run `npm run build:config`.
4. Deploy the website folder with the generated `js/runtime-config.js`.

The URL and anon/publishable key are public browser configuration. They are not private secrets. RLS and database function permissions are the security boundary. **Never** put `service_role`, Supabase secret keys, database passwords, or WhatsApp credentials in `.env`, `js/`, HTML, or any frontend file. `.env` and generated `js/runtime-config.js` are gitignored; do not commit them. If a public key was exposed, rotate it only if you believe it was a secret/service key; a normal anon/publishable key is expected to be public.

The project is plain static HTML and still works in demo mode when no runtime config is generated. Demo mode is for preview only; it stores demo data in that browser and is not production database mode.

## 3. Configure official WhatsApp Cloud API

You need a Meta Business account, a WhatsApp Business phone number/Cloud API setup, an approved template, and a customer opt-in. This project prepares the integration but cannot approve your Meta account or template on your behalf.

### Create and approve the template

In WhatsApp Manager, create a **utility** template in Bengali (language code `bn`) with the name you will configure in the owner dashboard. Suggested body with one parameter:

`নমস্কার {{1}}! ☕ BREW THEORY-তে আবার আসার জন্য আপনাকে ধন্যবাদ। আপনার পরবর্তী কফি ও আড্ডার জন্য আমরা অপেক্ষা করছি। আবার দেখা হবে!`

Submit it for approval. The template name and language must exactly match the approved template. The Edge Function sends the customer's name as `{{1}}`. If Meta approves a template with different variables, update the Edge Function's template parameter mapping accordingly. The sender currently targets Graph API v27.0; check Meta's [version changelog](https://developers.facebook.com/docs/graph-api/changelog/versions/) before future upgrades.

### Set server-only secrets

Install/configure the Supabase CLI, link it to your existing project, and deploy from the project root:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy whatsapp-returning-customer
```

Set secrets in Supabase Edge Functions (not in the website):

```sh
supabase secrets set WHATSAPP_ACCESS_TOKEN="YOUR_META_ACCESS_TOKEN"
supabase secrets set WHATSAPP_PHONE_NUMBER_ID="YOUR_PHONE_NUMBER_ID"
supabase secrets set WHATSAPP_VERIFY_TOKEN="A_RANDOM_WEBHOOK_VERIFY_TOKEN"
supabase secrets set WHATSAPP_APP_SECRET="YOUR_META_APP_SECRET"
supabase secrets set WHATSAPP_WEBHOOK_SECRET="A_LONG_RANDOM_SHARED_SECRET"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SUPABASE_SERVICE_ROLE_KEY"
```

Keep the service-role key and all WhatsApp secrets server-side only. Supabase's function runtime provides the project URL; set the service-role key as a function secret if it is not already available in your runtime.

### Connect the database queue webhook

In Supabase Dashboard → Database → Webhooks, create a webhook:

- Table: `public.whatsapp_message_queue`
- Event: `INSERT`
- URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/whatsapp-returning-customer`
- Header: `x-webhook-secret: YOUR_WHATSAPP_WEBHOOK_SECRET`

This webhook wakes the Edge Function when a returning customer is queued. The queue is idempotent by order ID and message log queue ID.

### Connect Meta's webhook

In Meta Developer Dashboard → WhatsApp → Configuration:

- Callback URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/whatsapp-returning-customer`
- Verify token: the exact `WHATSAPP_VERIFY_TOKEN` secret
- Subscribe to `messages`

Meta's signature is checked using `WHATSAPP_APP_SECRET`. Incoming STOP/UNSUBSCRIBE messages disable WhatsApp consent for that normalized customer number. Delivery/read statuses update the message log when Meta sends them.

### Schedule retries

The function backs off failed sends and stores `next_attempt_at`. The initial database webhook fires on queue insert; to retry failed/pending queue rows, schedule the function every 5 minutes using Supabase Cron or an equivalent secure scheduler. Send this JSON body with the same `x-webhook-secret` header:

```json
{"mode":"retry"}
```

Use the function URL above. The runnable SQL pattern is in `supabase/whatsapp_retry_cron.sql.example`; store the secret in Supabase Vault before scheduling. Do not put the shared secret in a public page or GitHub. The function retries known transient HTTP failures (such as rate limiting/timeouts) with exponential backoff, up to 8 attempts. A network failure with an uncertain send outcome is marked failed for review instead of automatically sending a possible duplicate.

### Enable automation

Owner dashboard → hidden owner login → WhatsApp:

- Set the exact approved template name and language code (`bn`).
- Set the cooldown (1–720 hours).
- Enable automatic messages only after the Meta template and webhook are ready.

The customer order form has an optional, unchecked WhatsApp consent checkbox. A repeat order queues a message only when the customer previously or currently opted in. Messages outside WhatsApp's customer service window use the approved template. Admin can disable automation or revoke consent in Customers. Customers can reply STOP/UNSUBSCRIBE after Meta webhook setup.

## 4. Owner dashboard

Keep using the existing hidden entrance: press and hold an empty area of the page for 3 seconds, then sign in with the existing owner Admin ID, Admin key, and password.

New owner-only sections:

- **Customers** — normalized phone, first/last visit, total visits/orders, repeat status, opt-in, and visit/order history.
- **Gallery** — approve, hide, or permanently delete customer-submitted photos.
- **WhatsApp** — enable/disable, cooldown, approved template/language, and recent message log.

The dashboard is only a UI convenience. Database RLS policies and owner checks enforce access; hidden buttons are not the security control.

## 5. Deployment and test checklist

1. Run the original `admin.sql` (only if not already set up).
2. Apply the new migration.
3. Create `.env` and run `npm run build:config`.
4. Deploy the site and Edge Function.
5. Configure Meta template, secrets, and both webhook integrations.
6. Test a first order with WhatsApp consent unchecked: customer/visit/order data should be stored, no message should be queued.
7. Test a first order with consent checked, then a second eligible order: one queue row should be created for the returning order.
8. Confirm the message log shows queued/sent and Meta delivery updates.
9. Test STOP/UNSUBSCRIBE and verify the customer's consent becomes false.
10. Sign in as owner and verify Customers/visits/messages/gallery are visible. Sign out and confirm those tables are inaccessible to anon users.

## Important limitations

- WhatsApp sends require a real, active Meta Cloud API account and an approved template; credentials and approvals must be supplied by the owner.
- Static frontend configuration values are visible in the browser by design. Security depends on RLS, safe RPCs, and server-only secrets.
- Existing local gallery photos can only be migrated from the browser that has those local files, when that browser opens the upgraded website. They are submitted as pending for approval.
- The package cannot run your live Supabase migration, deploy your site, or send a real WhatsApp message without your project/account credentials and your explicit deployment.
