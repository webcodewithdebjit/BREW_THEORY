/* ===== Legal pages + cookie consent ===== */
(function(){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const CK='BREWTHEORY_consent_v1',RMq=matchMedia('(prefers-reduced-motion:reduce)').matches;
const get=()=>{try{return localStorage.getItem(CK)}catch(e){return null}};
const put=v=>{try{localStorage.setItem(CK,v)}catch(e){}};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200)};
/* map gate */
const loadMap=()=>{const f=$('#mapf'),g=$('#mapg');if(!f)return;if(!f.getAttribute('src'))f.src=f.dataset.src;f.hidden=false;if(g)g.hidden=true};
const gateMap=()=>{const f=$('#mapf'),g=$('#mapg');if(!f)return;f.hidden=true;f.removeAttribute('src');if(g)g.hidden=false};
$('#mapb').onclick=loadMap;
/* banner */
const bn=$('#cks');
const showB=()=>{bn.classList.add('on')},hideB=()=>bn.classList.remove('on');
const choose=v=>{put(v);hideB();loadMap();toast(v==='all'?'Preferences saved: all storage accepted':'Preferences saved: essential only')};
$('#cka').onclick=()=>choose('all');$('#cke').onclick=()=>choose('essential');
$('#ckset').onclick=showB;
loadMap();const saved=get();
if(saved==='all')loadMap();else if(!saved)setTimeout(showB,RMq?0:1800);
/* legal dialog */
const dlg=$('#lgl'),box=$('#lgbox'),docs=$$('#lgbd article'),tabs=$$('.lgtabs button');
const ID={privacy:'privacy-policy',terms:'terms-and-conditions',cookies:'cookie-policy'};
const KEY=Object.fromEntries(Object.entries(ID).map(([k,v])=>[v,k]));
let last=null,cur=null;
function show(k){cur=k;docs.forEach(a=>a.hidden=a.dataset.doc!==k);tabs.forEach(b=>{const on=b.dataset.p===k;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});$('#lgbd').scrollTop=0;
 const t={privacy:'Privacy Policy',terms:'Terms & Conditions',cookies:'Cookie Policy'}[k];dlg.setAttribute('aria-label',t+' \u2013 BREW THEORY');document.title=t+' | BREW THEORY'}
const title0=document.title;
function open(k,push){if(dlg.hidden){last=document.activeElement;dlg.hidden=false;document.documentElement.style.overflow='hidden'}show(k);
 if(push!==false)try{history.replaceState(null,'','#'+ID[k])}catch(e){}
 box.focus({preventScroll:true})}
function close(){if(dlg.hidden)return;dlg.hidden=true;document.documentElement.style.overflow='';document.title=title0;
 try{if(KEY[location.hash.slice(1)])history.replaceState(null,'',location.pathname+location.search)}catch(e){}
 if(last&&last.focus)try{last.focus({preventScroll:true})}catch(e){};last=null}
document.addEventListener('click',e=>{const a=e.target.closest('[data-legal]');if(!a)return;e.preventDefault();open(a.dataset.legal)});
tabs.forEach(b=>b.onclick=()=>{show(b.dataset.p);try{history.replaceState(null,'','#'+ID[b.dataset.p])}catch(e){}});
$('#lgx').onclick=close;dlg.addEventListener('click',e=>{if(e.target===dlg)close()});
addEventListener('keydown',e=>{if(dlg.hidden)return;if(e.key==='Escape'){e.stopImmediatePropagation();close()}
 if(e.key==='Tab'){const f=[...dlg.querySelectorAll('button,a[href]')].filter(x=>x.offsetParent!==null&&!x.closest('[hidden]'));if(!f.length)return;const a=f[0],z=f[f.length-1];
  if(e.shiftKey&&(document.activeElement===a||document.activeElement===box)){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}},true);
const route=()=>{const k=KEY[location.hash.slice(1)];if(k)open(k,false);else close()};
addEventListener('hashchange',route);if(KEY[location.hash.slice(1)])route();
})();
