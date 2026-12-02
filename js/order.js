/* Dine-in ordering: browse → cart → table → place order → live tracking */
window.BT=window.BT||{cats:[],tables:10};
(function(){
const $=s=>document.querySelector(s),LK='BT_last_order',ST=['pending','accepted','preparing','ready','completed'],SL={pending:'Pending',accepted:'Accepted',preparing:'Preparing',ready:'Ready to serve',completed:'Completed',rejected:'Rejected'};
const MSG={pending:'Waiting for the café to accept your order.',accepted:'Accepted! We\u2019ll start preparing it shortly.',preparing:'Your order is being prepared.',ready:'Ready! We\u2019re bringing it to your table.',completed:'Enjoy! Thank you for visiting BREW THEORY.',rejected:'Sorry, the café could not accept this order. Please ask our staff.'};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2800)};
let cat=null,cart=[],poll=null;
const cats=()=>BT.cats.map(c=>({...c,items:c.items.filter(i=>!/parcel/i.test(i.name))})).filter(c=>c.items.length);
function items(){const cs=cats();if(!cs.length){$('#oil').innerHTML='<p class="mut">Loading the menu…</p>';$('#ofl').innerHTML='';return}
 if(!cs.find(c=>c.name===cat))cat=cs[0].name;const c=cs.find(x=>x.name===cat);
 $('#ofl').innerHTML=cs.map(x=>'<button class="chip'+(x.name===cat?' on':'')+'" data-c="'+esc(x.name)+'">'+esc(x.name)+'</button>').join('');
 $('#oil').innerHTML=c.items.map((i,k)=>'<div class="oi'+(i.ok?'':' off')+'">'+(i.img?'<img src="'+esc(i.img)+'" alt="'+esc(i.name)+'" loading="lazy">':'')+'<span><b>'+esc(i.name)+'</b>'+(i.desc?'<small>'+esc(i.desc)+'</small>':'')+'</span><div>'+(i.ok?i.prices.map((p,t)=>'<button type="button" data-k="'+k+'" data-t="'+t+'">'+(p.label?esc(p.label)+' · ':'')+'₹'+p.price+' <b>+</b></button>').join(''):'<em>Unavailable</em>')+'</div></div>').join('');
 const sel=$('#otb'),v=sel.value;sel.innerHTML='<option value="">Select table</option>'+Array.from({length:BT.tables},(_,i)=>'<option>'+(i+1)+'</option>').join('');sel.value=v;
 cart=cart.filter(l=>cs.some(c=>c.items.some(i=>i.id===l.id&&i.ok)));cartR()}
function cartR(){const tot=cart.reduce((a,c)=>a+c.p*c.q,0),n=cart.reduce((a,c)=>a+c.q,0);
 $('#oc').innerHTML=cart.length?cart.map((c,i)=>'<div class="oln"><span>'+esc(c.n)+(c.l?' <small>('+esc(c.l)+')</small>':'')+'</span><div class="qty"><button type="button" data-i="'+i+'" data-d="-1" aria-label="Remove one">−</button><b>'+c.q+'</b><button type="button" data-i="'+i+'" data-d="1" aria-label="Add one">+</button></div><em>₹'+c.p*c.q+'</em><button type="button" class="rm" data-rm="'+i+'" aria-label="Remove item">✕</button></div>').join(''):'<p class="mut">Your cart is empty. Add items from the menu.</p>';
 $('#ot').textContent='₹'+tot;$('#on').textContent=n?n+' item'+(n>1?'s':''):'';$('#obtn').disabled=!cart.length}
$('#ofl').onclick=e=>{const b=e.target.closest('[data-c]');if(b){cat=b.dataset.c;items()}};
$('#oil').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;const i=cats().find(c=>c.name===cat).items[+b.dataset.k],p=i.prices[+b.dataset.t],l=p.label||'',k=i.id+'|'+l,x=cart.find(c=>c.k===k);x?x.q=Math.min(20,x.q+1):cart.push({k,id:i.id,n:i.name,l,p:+p.price,q:1});cartR();b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit')};
$('#oc').onclick=e=>{const b=e.target.closest('[data-i],[data-rm]');if(!b)return;if(b.dataset.rm!=null)cart.splice(+b.dataset.rm,1);else{const c=cart[+b.dataset.i];c.q+=+b.dataset.d;if(c.q<1)cart.splice(+b.dataset.i,1)}cartR()};
function track(code,token){clearInterval(poll);const box=$('#otrack');
 const draw=o=>{const at=ST.indexOf(o.status),rj=o.status==='rejected';box.hidden=false;
  box.innerHTML='<b>Order '+esc(o.code)+' · Table '+o.table+'</b><div class="steps'+(rj?' x':'')+'">'+ST.map((s,i)=>'<i class="'+(!rj&&i<=at?'on':'')+'"><u></u>'+SL[s]+'</i>').join('')+'</div><span>'+MSG[o.status]+' Total ₹'+o.total+'</span>'+(DB.live?'':'<small>Demo mode: data stays in this browser.</small>');
  if(o.status==='completed'||rj){clearInterval(poll);try{localStorage.removeItem(LK)}catch(e){}}};
 const f=()=>DB.trackOrder(code,token).then(o=>o?draw(o):(clearInterval(poll),box.hidden=true)).catch(()=>{});f();poll=setInterval(f,4000)}
$('#oform').onsubmit=async e=>{e.preventDefault();if(!cart.length)return;
 const name=$('#onm').value.trim(),phone=$('#oph').value.trim(),table=+$('#otb').value;
 if(name.length<2)return toast('Please enter your name');if(!/^(\+?91)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g,'')))return toast('Enter a valid 10-digit mobile number');if(!table)return toast('Please select your table number');
 $('#obtn').disabled=true;
 try{const r=await DB.placeOrder({name,phone,table,note:$('#ont').value.trim(),items:cart,whatsappOptIn:$('#owa').checked});
  try{localStorage.setItem(LK,JSON.stringify({code:r.code,token:r.token}))}catch(x){}
  cart=[];$('#ont').value='';cartR();track(r.code,r.token);toast('Order placed! Your Order ID is '+r.code);$('#otrack').scrollIntoView({block:'center',behavior:'smooth'})}
 catch(x){toast(String(x.message||'Could not place the order').slice(0,120));$('#obtn').disabled=!cart.length}};
window.BTOrder={refresh:items};items();
let last=null;try{last=JSON.parse(localStorage.getItem(LK))}catch(e){}if(last&&last.code)track(last.code,last.token);
})();
