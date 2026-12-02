/* =====================================================
   BREW THEORY - DATABASE LAYER
   Supabase Production + Browser DEMO Mode
===================================================== */

const DB = (() => {

  /* ---------- SUPABASE CONFIG ---------- */

  const C = window.BT_SUPABASE || { url: '', anonKey: '' };

  const live = !!(
    window.supabase &&
    C.url &&
    C.anonKey &&
    !/CHANGE_ME/.test(C.url + C.anonKey)
  );

  /* ---------- HELPERS ---------- */

  const fd = t => new Date(t).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const EM = a =>
    String(a).trim().toLowerCase()
      .replace(/[^a-z0-9._-]/g, '') +
    '@admin.brewtheory.example';

  const lbl = (m, i) => {
    const t = i[1];

    if (t.length < 2) return t.map(() => '');

    for (const s of [i[2], m[2]]) {
      if (s) {
        const L = String(s).split('/').map(x => x.trim());
        if (L.length === t.length) return L;
      }
    }

    return t.map(() => '');
  };

  const mapO = o => ({
    id: o.id,
    code: o.code,
    name: o.customer_name,
    phone: o.customer_phone,
    table: o.table_no,
    note: o.note,
    total: +o.total,
    status: o.status,
    at: Date.parse(o.created_at),
    items: (o.order_items || []).map(i => ({
      n: i.name,
      l: i.variant || '',
      p: +i.unit_price,
      q: i.qty
    }))
  });

  const mapR = r => ({
    id: r.id,
    name: r.name,
    rating: r.rating,
    text: r.comment,
    status: r.status,
    date: fd(r.created_at),
    at: Date.parse(r.created_at)
  });

  /* =====================================================
     PRODUCTION MODE - SUPABASE
  ===================================================== */

  if (live) {

    const sb = window.BT_SUPABASE_CLIENT || window.supabase.createClient(
      C.url,
      C.anonKey,
      { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'bt-owner-session' } }
    );

    const ok = r => {
      if (r.error) throw new Error(r.error.message);
      return r.data;
    };

    return {
      live,

      getSettings: async () =>
        ok(await sb.from('shop_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle()),

      getMenu: async () => ({
        categories: ok(await sb.from('categories')
          .select('*')
          .order('sort')),

        products: ok(await sb.from('products')
          .select('*')
          .order('sort'))
      }),

      placeOrder: async o => {
        const r = ok(await sb.rpc('place_order', {
          p_name: o.name,
          p_phone: o.phone,
          p_table: o.table,
          p_note: o.note,
          p_items: o.items.map(i => ({
            product_id: i.id,
            variant: i.l,
            qty: i.q
          })),
          p_whatsapp_opt_in: !!o.whatsappOptIn
        }))[0];

        return {
          code: r.o_code,
          token: r.o_token,
          total: +r.o_total
        };
      },

      trackOrder: async (code, token) => {
        const r = ok(await sb.rpc('track_order', {
          p_code: code,
          p_token: token
        }))[0];

        return r ? {
          code,
          status: r.o_status,
          table: r.o_table,
          total: +r.o_total
        } : null;
      },

      getReviews: async () =>
        ok(await sb.from('reviews')
          .select('id,name,rating,comment,created_at')
          .eq('status', 'published')
          .order('created_at', { ascending: false })
          .limit(100))
          .map(mapR),

      submitReview: async r =>
        ok(await sb.rpc('submit_review', {
          p_name: r.name,
          p_rating: r.rating,
          p_comment: r.text
        })),

      on: (t, cb) => {
        const ch = sb.channel(
          'bt-' + t + Math.random().toString(36).slice(2)
        )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: t
            },
            () => cb()
          )
          .subscribe();

        return () => sb.removeChannel(ch);
      },

      adminLogin: async (id, key, pw) => {
        const r = await sb.auth.signInWithPassword({
          email: EM(id),
          password: key + '::' + pw
        });

        if (r.error) throw new Error('Invalid credentials');

        if (ok(await sb.rpc('is_owner')) !== true) {
          await sb.auth.signOut();
          throw new Error('Invalid credentials');
        }
      },

      adminLogout: () => sb.auth.signOut(),

      adminOrders: async () =>
        ok(await sb.from('orders')
          .select('*,order_items(*)')
          .order('created_at', { ascending: false })
          .limit(500))
          .map(mapO),

      setStatus: async (id, s) =>
        ok(await sb.from('orders')
          .update({ status: s })
          .eq('id', id)),

      saveCategory: async c => {
        const { id, ...r } = c;

        return ok(
          id
            ? await sb.from('categories').update(r).eq('id', id)
            : await sb.from('categories').insert({
                sort: Math.floor(Date.now() / 1000),
                ...r
              })
        );
      },

      deleteCategory: async id =>
        ok(await sb.from('categories').delete().eq('id', id)),

      saveProduct: async p => {
        const { id, ...r } = p;

        return ok(
          id
            ? await sb.from('products').update(r).eq('id', id)
            : await sb.from('products').insert({
                sort: Math.floor(Date.now() / 1000),
                ...r
              })
        );
      },

      deleteProduct: async id =>
        ok(await sb.from('products').delete().eq('id', id)),

      uploadImage: async f => {
        const n = Date.now() + '-' +
          f.name.replace(/[^\w.\-]/g, '_');

        ok(await sb.storage.from('product-images')
          .upload(n, f, { contentType: f.type }));

        return sb.storage.from('product-images')
          .getPublicUrl(n).data.publicUrl;
      },

      adminReviews: async () =>
        ok(await sb.from('reviews')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(300))
          .map(mapR),

      setReview: async (id, s) =>
        ok(await sb.from('reviews')
          .update({ status: s })
          .eq('id', id)),

      deleteReview: async id =>
        ok(await sb.from('reviews').delete().eq('id', id)),

      adminCustomers: async () =>
        ok(await sb.from('customers')
          .select('id,name,phone_normalized,whatsapp_opt_in,first_visit,last_visit,total_visits,total_orders,created_at,customer_visits(visited_at,order_id)')
          .order('last_visit', { ascending: false })
          .limit(1000)),

      getGalleryPhotos: async () => {
        const rows = ok(await sb.from('customer_gallery').select('id,name,caption,object_path,created_at').eq('status','approved').order('created_at',{ascending:false}).limit(60));
        return await Promise.all(rows.map(async p => {
          const signed = ok(await sb.storage.from('customer-gallery').createSignedUrl(p.object_path, 3600));
          return {...p,src:signed.signedUrl};
        }));
      },

      uploadGalleryPhoto: async (blob) => {
        const path = 'incoming/' + crypto.randomUUID() + '.jpg';
        ok(await sb.storage.from('customer-gallery').upload(path, blob, { contentType:'image/jpeg', upsert:false }));
        return path;
      },

      submitGalleryPhoto: async (name,caption,path) =>
        ok(await sb.rpc('submit_gallery_photo',{p_name:name,p_caption:caption,p_object_path:path})),

      adminGalleryPhotos: async () => {
        const rows = ok(await sb.from('customer_gallery').select('*').order('created_at',{ascending:false}).limit(300));
        return await Promise.all(rows.map(async p => {
          const signed = ok(await sb.storage.from('customer-gallery').createSignedUrl(p.object_path, 3600));
          return {...p,src:signed.signedUrl};
        }));
      },

      setGalleryStatus: async (id,status) =>
        ok(await sb.from('customer_gallery').update({status}).eq('id',id)),

      deleteGalleryPhoto: async (id,path) => {
        if(path) ok(await sb.storage.from('customer-gallery').remove([path]));
        return ok(await sb.from('customer_gallery').delete().eq('id',id));
      },

      adminWhatsAppSettings: async () =>
        ok(await sb.from('whatsapp_settings').select('*').eq('id', 1).maybeSingle()),

      adminSetCustomerConsent: async (id, enabled) =>
        ok(await sb.from('customers').update({ whatsapp_opt_in: !!enabled, consent_at: enabled ? new Date().toISOString() : null }).eq('id', id)),

      saveWhatsAppSettings: async s =>
        ok(await sb.from('whatsapp_settings').update(s).eq('id', 1)),

      adminWhatsAppLogs: async () =>
        ok(await sb.from('whatsapp_message_log')
          .select('id,customer_id,order_id,phone_normalized,status,template_name,whatsapp_message_id,error_message,created_at,sent_at')
          .order('created_at', { ascending: false }).limit(200)),

      saveSettings: async s =>
        ok(await sb.from('shop_settings')
          .update(s)
          .eq('id', 1))
    };
  }

  /* =====================================================
     DEMO MODE - BROWSER ONLY
     Demo login: owner / demo-key / demo-pass
  ===================================================== */

  const K = 'BT_demo_v2';
  const E = new EventTarget();

  const emit = t => E.dispatchEvent(new Event(t));

  let admin = false;

  const st = d => {
    try {
      localStorage.setItem(K, JSON.stringify(d));
    } catch (e) {}
  };

  function dd() {
    let d = null;

    try {
      d = JSON.parse(localStorage.getItem(K));
    } catch (e) {}

    if (!d) {
      d = {
        seq: 1000,
        cats: [],
        prods: [],
        orders: [],
        reviews: [],

        set: {
          shop_name: 'BREW THEORY',
          phone: CFG.phone,
          phone_display: CFG.phoneText,
          whatsapp: CFG.phone.replace(/\D/g, ''),
          address: 'Tantigeria Towncolony, Midnapore, West Bengal, 721102',
          maps_url: 'https://maps.app.goo.gl/gBGQ23kCGuXWJhdN6',
          latitude: null,
          longitude: null,
          table_count: 10,
          moderate_reviews: false
        }
      };

      MENU.forEach((m, ci) => {
        const c = {
          id: 'c' + ci,
          name: m[0],
          icon: m[1],
          note: m[2],
          sort: ci
        };

        d.cats.push(c);

        m[3].forEach((i, pi) => {
          const L = lbl(m, i);

          d.prods.push({
            id: 'p' + ci + '_' + pi,
            category_id: c.id,
            name: i[0],
            description: '',
            image_url: '',
            prices: i[1].map((p, k) => ({
              label: L[k],
              price: p
            })),
            is_available: true,
            sort: pi
          });
        });
      });

      st(d);
    }
    // Additive defaults for older browser-only demo records.
    d.customers = d.customers || [];
    d.gallery = d.gallery || [];
    d.whatsapp = d.whatsapp || { enabled:false, cooldown_hours:24, template_name:'brew_theory_returning_customer', language_code:'bn' };
    d.whatsappLogs = d.whatsappLogs || [];

    return d;
  }

  const need = () => {
    if (!admin) throw new Error('Not signed in');
  };

  const mut = (f, t) => {
    const d = dd();
    const r = f(d);

    st(d);
    t.forEach(emit);

    return r;
  };

  const uid = () =>
    'x' + Date.now().toString(36) +
    Math.random().toString(36).slice(2, 6);

  const up = (a, o) => {
    const i = a.findIndex(x => x.id === o.id);

    if (o.id && i > -1) {
      a[i] = { ...a[i], ...o };
    } else {
      o.id = o.id || uid();
      a.push(o);
    }
  };

  window.addEventListener('storage', e => {
    if (e.key === K) {
      ['orders', 'products', 'categories', 'shop_settings', 'reviews',
       'customers', 'customer_gallery', 'whatsapp_settings', 'whatsapp_message_log'].forEach(emit);
    }
  });

  /* =====================================================
     DEMO DATABASE API
  ===================================================== */

  return {
    live,

    getSettings: async () => dd().set,

    getMenu: async () => {
      const d = dd();

      return {
        categories: [...d.cats].sort((a, b) => a.sort - b.sort),
        products: [...d.prods].sort((a, b) => a.sort - b.sort)
      };
    },

    placeOrder: async o => {
      const ph = String(o.phone)
        .replace(/\D/g, '')
        .slice(-10);

      if (!/^[6-9]\d{9}$/.test(ph)) {
        throw new Error('Enter a valid 10-digit mobile number');
      }

      return mut(d => {
        if (!o.name || o.name.trim().length < 2) {
          throw new Error('Please enter your name');
        }

        if (!(o.table >= 1 && o.table <= d.set.table_count)) {
          throw new Error('Invalid table number');
        }

        const items = o.items.map(i => {
          const p = d.prods.find(
            x => x.id === i.id && x.is_available
          );

          const pr = p && p.prices.find(
            x => (x.label || '') === (i.l || '')
          );

          if (!pr) {
            throw new Error('An item is no longer available');
          }

          return {
            n: p.name,
            l: i.l || '',
            p: pr.price,
            q: Math.min(20, Math.max(1, i.q | 0))
          };
        });

        const code = 'BT-' + (++d.seq);
        const token = uid();

        d.orders.unshift({
          id: uid(),
          code,
          token,
          customer_name: o.name.trim(),
          customer_phone: ph,
          table_no: o.table,
          note: (o.note || '').slice(0, 200),
          status: 'pending',
          created_at: new Date().toISOString(),

          order_items: items.map(i => ({
            name: i.n,
            variant: i.l,
            unit_price: i.p,
            qty: i.q
          })),

          total: items.reduce(
            (a, i) => a + i.p * i.q,
            0
          )
        });
        const ord=d.orders[0], existing=d.customers.find(c=>c.phone_normalized===ph);
        if(existing){existing.name=ord.customer_name;existing.last_visit=ord.created_at;existing.total_visits++;existing.total_orders++;existing.whatsapp_opt_in=existing.whatsapp_opt_in||!!o.whatsappOptIn;existing.customer_visits.unshift({visited_at:ord.created_at,order_id:ord.id})}
        else d.customers.push({id:uid(),name:ord.customer_name,phone_normalized:ph,whatsapp_opt_in:!!o.whatsappOptIn,first_visit:ord.created_at,last_visit:ord.created_at,total_visits:1,total_orders:1,customer_visits:[{visited_at:ord.created_at,order_id:ord.id}]});

        return {
          code,
          token,
          total: d.orders[0].total
        };

      }, ['orders']);
    },

    trackOrder: async (code, token) => {
      const o = dd().orders.find(
        x => x.code === code && x.token === token
      );

      return o ? {
        code,
        status: o.status,
        table: o.table_no,
        total: o.total
      } : null;
    },

    getReviews: async () =>
      dd().reviews
        .filter(r => r.status === 'published')
        .map(mapR),

    submitReview: async r =>
      mut(d => {
        if (
          !r.name ||
          r.name.trim().length < 2 ||
          (r.text || '').trim().length < 10
        ) {
          throw new Error('Please complete the review');
        }

        d.reviews.unshift({
          id: uid(),
          name: r.name.trim().slice(0, 40),
          rating: Math.min(5, Math.max(1, r.rating | 0)),
          comment: r.text.trim().slice(0, 400),
          status: d.set.moderate_reviews
            ? 'pending'
            : 'published',
          created_at: new Date().toISOString()
        });

      }, ['reviews']),

    on: (t, cb) => {
      const f = () => cb();

      E.addEventListener(t, f);

      return () => E.removeEventListener(t, f);
    },

    adminLogin: async (id, key, pw) => {
      if (
        id.trim().toLowerCase() === 'owner' &&
        key === 'demo-key' &&
        pw === 'demo-pass'
      ) {
        admin = true;
        return;
      }

      throw new Error('Invalid credentials');
    },

    adminLogout: async () => {
      admin = false;
    },

    adminOrders: async () => {
      need();
      return dd().orders.map(mapO);
    },

    setStatus: async (id, s) => {
      need();

      mut(d => {
        const o = d.orders.find(x => x.id === id);

        if (!o) throw new Error('Order not found');

        o.status = s;
      }, ['orders']);
    },

    saveCategory: async c => {
      need();

      mut(d => {
        if (!c.id) c.sort = d.cats.length;
        up(d.cats, c);
      }, ['categories']);
    },

    deleteCategory: async id => {
      need();

      mut(d => {
        d.cats = d.cats.filter(c => c.id !== id);
        d.prods = d.prods.filter(p => p.category_id !== id);
      }, ['categories', 'products']);
    },

    saveProduct: async p => {
      need();

      mut(d => {
        if (!p.id) p.sort = d.prods.length;
        up(d.prods, p);
      }, ['products']);
    },

    deleteProduct: async id => {
      need();

      mut(d => {
        d.prods = d.prods.filter(p => p.id !== id);
      }, ['products']);
    },

    uploadImage: async f => {
      if (f.size > 400000) {
        throw new Error(
          'Demo mode: image must be under 400 KB'
        );
      }

      return new Promise((res, rej) => {
        const r = new FileReader();

        r.onload = () => res(r.result);
        r.onerror = rej;

        r.readAsDataURL(f);
      });
    },

    adminReviews: async () => {
      need();
      return dd().reviews.map(mapR);
    },

    setReview: async (id, s) => {
      need();

      mut(d => {
        const r = d.reviews.find(x => x.id === id);

        if (!r) throw new Error('Review not found');

        r.status = s;
      }, ['reviews']);
    },

    deleteReview: async id => {
      need();

      mut(d => {
        d.reviews = d.reviews.filter(r => r.id !== id);
      }, ['reviews']);
    },

    adminCustomers: async () => { need(); return dd().customers; },
    adminSetCustomerConsent: async (id,enabled) => { need(); mut(d=>{const c=d.customers.find(x=>x.id===id);if(c)c.whatsapp_opt_in=!!enabled},['customers']); },
    adminWhatsAppSettings: async () => { need(); return dd().whatsapp; },
    saveWhatsAppSettings: async s => { need(); mut(d=>{Object.assign(d.whatsapp,s)},['whatsapp_settings']); },
    adminWhatsAppLogs: async () => { need(); return dd().whatsappLogs; },
    getGalleryPhotos: async () => dd().gallery.filter(p=>p.status==='approved'),
    uploadGalleryPhoto: async blob => new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)}),
    submitGalleryPhoto: async (name,caption,path) => mut(d=>{const id=uid();d.gallery.unshift({id,name,caption,object_path:path,src:path,status:'pending',created_at:new Date().toISOString()});return id},['customer_gallery']),
    adminGalleryPhotos: async () => { need(); return dd().gallery; },
    setGalleryStatus: async (id,status) => { need(); mut(d=>{const p=d.gallery.find(x=>x.id===id);if(p)p.status=status},['customer_gallery']); },
    deleteGalleryPhoto: async (id,path) => { need(); mut(d=>{d.gallery=d.gallery.filter(p=>p.id!==id)},['customer_gallery']); },

    saveSettings: async s => {
      need();

      mut(d => {
        Object.assign(d.set, s);
      }, ['shop_settings']);
    }
  };

})();