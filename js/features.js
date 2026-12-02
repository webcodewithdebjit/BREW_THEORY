/* ===== v13 features: right-now pick, scroll cup, bean burst, magnetic buttons, photo tilt, Brew Lab ===== */
(function(){
const $=s=>document.querySelector(s),RM=matchMedia('(prefers-reduced-motion:reduce)').matches,fine=matchMedia('(hover:hover) and (pointer:fine)').matches;
const all=MENU.flatMap(c=>c[3].map(i=>({n:i[0],p:i[1],c:c[0]})));
const toast=m=>{const t=$('#toast');if(!t)return;t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200)};

/* 1. "Right now" suggestion, based on café time (IST), using real menu items and prices */
const dc=$('.dclk');
if(dc){
  const h=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Kolkata'})).getHours();
  const T=h>=5&&h<11?['Morning','Adrak Elaichi Chai','Warm up with']:h<16?['Afternoon','Special Cold Coffee','Cool down with']:h<20?['Evening','Chicken Pakoda','Snack time:']:['Night','Oreo Shake','Treat yourself to'];
  const it=all.find(x=>x.n===T[1]);
  if(it)dc.insertAdjacentHTML('afterend','<a class="nowp" href="#menu"><span>'+T[0]+' in Midnapore</span><b>'+T[2]+' '+it.n+'</b><em>from ₹'+Math.min(...it.p)+'</em></a>');
}

/* 2. Coffee cup that fills as you scroll */
document.body.insertAdjacentHTML('beforeend','<div class="cm" aria-hidden="true"><svg viewBox="0 0 40 64"><defs><clipPath id="cmc"><path d="M6 8h28l-3 46a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z"/></clipPath></defs><g clip-path="url(#cmc)"><rect width="40" height="64" fill="#ffffff1f"/><rect id="cmf" x="0" y="58" width="40" height="64" fill="#C58B52"/></g><path d="M6 8h28l-3 46a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="none" stroke="#f3e3c9" stroke-width="2"/></svg><b id="cmp">0%</b></div>');
const cm=$('.cm'),cmf=$('#cmf'),cmp=$('#cmp');let done=false,q=false;
const burst=(x,y)=>{if(RM)return;for(let i=0;i<9;i++){const b=document.createElement('i'),a=Math.PI*2*i/9+Math.random()*.5,d=50+Math.random()*60;b.className='bb';b.style.cssText='left:'+x+'px;top:'+y+'px;--dx:'+Math.cos(a)*d+'px;--dy:'+(Math.sin(a)*d-30)+'px;--r:'+Math.random()*360+'deg';document.body.appendChild(b);setTimeout(()=>b.remove(),1000)}};
const fill=()=>{q=false;const h=document.documentElement.scrollHeight-innerHeight,p=h>0?Math.min(1,scrollY/h):0;cmf.setAttribute('y',58-50*p);cmp.textContent=Math.round(p*100)+'%';
  if(p>.985&&!done){done=true;cm.classList.add('full');burst(innerWidth-50,innerHeight/2)}else if(p<.9&&done){done=false;cm.classList.remove('full')}};
addEventListener('scroll',()=>{if(!q){q=true;requestAnimationFrame(fill)}},{passive:true});fill();

/* 3. Bean burst on button clicks */
addEventListener('click',e=>{if(e.target.closest('.btn,.chip,.sbtn,.mood button,.lchips button'))burst(e.clientX,e.clientY)});

/* 4. Magnetic buttons and tilting experience photos */
if(!RM&&fine){
  document.addEventListener('pointermove',e=>{
    const b=e.target.closest('.btn');
    if(b){const r=b.getBoundingClientRect();b.style.translate=((e.clientX-r.left-r.width/2)*.14)+'px '+((e.clientY-r.top-r.height/2)*.22)+'px'}
    const f=e.target.closest('.exf');
    if(f){const r=f.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;f.style.setProperty('--ry',((x-.5)*14)+'deg');f.style.setProperty('--rx',((.5-y)*14)+'deg');f.style.setProperty('--gx',x*100+'%');f.style.setProperty('--gy',y*100+'%')}
  });
  document.addEventListener('pointerout',e=>{
    const b=e.target.closest&&e.target.closest('.btn');if(b)b.style.translate='';
    const f=e.target.closest&&e.target.closest('.exf');if(f){f.style.setProperty('--rx','0deg');f.style.setProperty('--ry','0deg')}
  });
}

/* 5. Brew Lab: build a cup from real menu items and prices */
const lab=$('#lab');
if(lab){
  const TY={'Cold Coffee':1,'Shakes':1,'Hot Beverages':0},st={c:'Cold Coffee',i:0,s:2,ice:true,x:false};
  const items=()=>all.filter(x=>x.c===st.c),cur=()=>items()[st.i]||items()[0],SN=['Mild','Medium','Bold'];
  const colour=()=>{const n=cur().n.toLowerCase();
    if(/mango/.test(n))return'#f0b43a';if(/green/.test(n))return'#b7b35c';if(/chai/.test(n))return'#c9955c';if(/lassi|vanilla/.test(n))return'#f1e3c8';
    if(st.c==='Shakes')return/oreo|chocolate/.test(n)?'#4a3a34':'#7a4e33';
    return['#b98a5e','#7a4e33','#2a170f'][st.s-1]};
  $('#labc').innerHTML='<h3>Pick your drink</h3><div class="lchips" id="lt">'+Object.keys(TY).map(c=>'<button type="button" data-c="'+c+'">'+c+'</button>').join('')+'</div>'+
    '<label for="ld">Drink</label><select id="ld"></select>'+
    '<label for="ls">Strength: <span id="lsn"></span></label><input type="range" id="ls" min="1" max="3" value="2"><div class="lsc"><span>Mild</span><span>Medium</span><span>Bold</span></div>'+
    '<div class="lopt"><label id="lil"><input type="checkbox" id="li2" checked>Ice</label><label><input type="checkbox" id="lx">Extra cream (+₹5)</label></div>'+
    '<div class="labo"><div><b id="lo1"></b><span id="lo2"></span></div><button class="btn gold" type="button" id="lcp2">COPY ORDER</button></div>';
  const up=()=>{
    const d=cur(),cold=TY[st.c];
    $('#lt').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.c===st.c));
    $('#lsn').textContent=SN[st.s-1];$('#lil').classList.toggle('dis',!cold);
    const ice=cold&&st.ice;
    $('#lcol').style.fill=colour();$('#lliq').style.setProperty('--ly',(ice?92:76)+'px');
    $('#lcr').setAttribute('height',st.x?30:12);$('#lcr').setAttribute('fill',st.c==='Shakes'?'#fff3df':'#F5EFE6');
    $('#lice').classList.toggle('off',!ice);$('#lst').classList.toggle('on',!cold);
    const price=d.p.length>1?'₹'+d.p.join(' / ₹')+' by size':'₹'+d.p[0];
    $('#lo1').textContent=d.n;
    $('#lo2').textContent=SN[st.s-1]+' · '+(cold?(ice?'with ice':'no ice'):'served hot')+(st.x?' · extra cream':'')+' — '+price+(st.x?' + ₹5':'');
  };
  const fillSel=()=>{$('#ld').innerHTML=items().map((x,i)=>'<option value="'+i+'">'+x.n+'</option>').join('');$('#ld').value=st.i};
  $('#lt').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.c=b.dataset.c;st.i=0;fillSel();up()};
  $('#ld').onchange=e=>{st.i=+e.target.value;up()};
  $('#ls').oninput=e=>{st.s=+e.target.value;up()};
  $('#li2').onchange=e=>{st.ice=e.target.checked;up()};
  $('#lx').onchange=e=>{st.x=e.target.checked;up()};
  $('#lcp2').onclick=()=>{
    const t='BREW THEORY — '+$('#lo1').textContent+' · '+$('#lo2').textContent+'\nShow this to the barista at the counter.';
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Order copied. Show it at the counter.'),()=>toast('Copy is not available here'))};
  fillSel();up();
}
})();
