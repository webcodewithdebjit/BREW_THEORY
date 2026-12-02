/* Browser Supabase client bootstrap. Only public URL + anon/publishable key belong here.
   The key is visible in a static website; RLS and safe RPCs enforce authorization. */
(function () {
  const env = window.BT_ENV || {};
  const config = {
    url: String(env.SUPABASE_URL || '').trim(),
    anonKey: String(env.SUPABASE_ANON_KEY || '').trim()
  };
  window.BT_SUPABASE = config;
  if (window.supabase && config.url && config.anonKey) {
    window.BT_SUPABASE_CLIENT = window.supabase.createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'bt-owner-session' }
    });
  }
})();
