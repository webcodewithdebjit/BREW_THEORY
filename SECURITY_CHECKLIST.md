# BREW THEORY security checklist

- [ ] `.env` is local and gitignored.
- [ ] `js/runtime-config.js` is generated locally and gitignored; only URL + anon/publishable key are inside.
- [ ] No `service_role`, secret key, DB password, WhatsApp token, verify token, or app secret appears in HTML/JS/Git.
- [ ] Supabase Auth public sign-up is disabled.
- [ ] The owner account is the only user with `profiles.role = 'owner'`.
- [ ] Original order/menu/review RLS remains enabled.
- [ ] CRM, customer visits, WhatsApp settings/logs/queue, and customer gallery RLS is enabled.
- [ ] `customers`, `customer_visits`, and message history are not readable by anon.
- [ ] The public order RPC validates customer fields and recalculates all prices from `products`.
- [ ] WhatsApp customer consent is optional and unchecked by default.
- [ ] Meta template is approved before automation is enabled.
- [ ] Edge Function secrets are configured in Supabase only.
- [ ] Database webhook and Meta webhook use the correct separate authentication/signature checks.
- [ ] Cron retry scheduler sends the shared secret only server-side.
