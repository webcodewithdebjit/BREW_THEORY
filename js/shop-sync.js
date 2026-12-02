/* Keeps the public site in sync with the database: shop details, menu and reviews (live) */
(function(){
const $$=s=>[...document.querySelectorAll(s)],dg=x=>String(x||'').replace(/\D/g,'');
window.BT=window.BT||{cats:[],tables:10};
function settings(s){if(!s)return;BT.tables=s.table_count||10;
 const tel='tel:'+String(s.phone||'').replace(/[^\d+]/g,'');CFG.phone=s.phone||CFG.phone;
 $$('a[href^="tel:"]').forEach(a=>a.href=tel);$$('[data-phone-text]').forEach(e=>e.textContent=s.phone_display||s.phone);
 if(s.whatsapp)$$('a[href^="https://wa.me/"]').forEach(a=>a.href='https://wa.me/'+dg(s.whatsapp));
 const ll=s.latitude!=null&&s.longitude!=null?s.latitude+','+s.longitude:'',q=ll||encodeURIComponent(s.address||'');
 const dir='https://www.google.com/maps/dir/?api=1&destination='+q,view=s.maps_url||'https://www.google.com/maps/search/?api=1&query='+q;
 $$('#contact a.btn.dk[href*="maps"]').forEach(a=>a.href=dir);$$('#contact .mapcap a.btn').forEach(a=>a.href=view);
 const ad=$$('#contact .inf li a')[0];if(ad){ad.textContent=s.address;ad.href=view}
 const cap=document.querySelector('.mapcap span');if(cap)cap.textContent=s.address;
 const f=document.getElementById('mapf');if(f){const u='https://www.google.com/maps?q='+q+'&output=embed';f.dataset.src=u;if(f.getAttribute('src'))f.src=u}
 if(window.BTOrder)BTOrder.refresh()}
async function menu(){const m=await DB.getMenu();if(!m.categories.length)return;
 BT.cats=m.categories.map(c=>({id:c.id,name:c.name,icon:c.icon,note:c.note,items:m.products.filter(p=>p.category_id===c.id).map(p=>({id:p.id,name:p.name,desc:p.description,img:p.image_url,prices:p.prices,ok:p.is_available}))}));
 MENU.length=0;BT.cats.forEach(c=>MENU.push([c.name,c.icon||'☕',c.note||'',c.items.filter(i=>i.ok).map(i=>[i.name,i.prices.map(x=>+x.price),i.prices.map(x=>x.label).filter(Boolean).join(' / ')])]));
 if(typeof drawMenu==='function'){drawMenu();if(typeof mobs==='function')mobs()}
 if(window.BTOrder)BTOrder.refresh()}
const rev=()=>DB.getReviews().then(x=>{rs=x;rend()}).catch(()=>{});
const run=()=>{DB.getSettings().then(settings).catch(()=>{});menu().catch(()=>{})};
run();rev();DB.on('shop_settings',()=>DB.getSettings().then(settings));DB.on('products',()=>menu());DB.on('categories',()=>menu());DB.on('reviews',rev);
})();
