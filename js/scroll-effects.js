/* ===== unique design layer + scroll-scrubbed motion ===== */
(function(){
const RMq=matchMedia('(prefers-reduced-motion:reduce)').matches,fine=matchMedia('(hover:hover) and (pointer:fine)').matches,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
[['about','ABOUT','BREW'],['menu','MENU','SIP'],['experience','EXPERIENCE','VIBE'],['gallery','GALLERY','MOMENTS'],['contact','CONTACT','VISIT']].forEach((s,i)=>{const el=document.getElementById(s[0]);if(el)el.insertAdjacentHTML('afterbegin','<div class="wm" aria-hidden="true">'+s[2]+'</div>')});
const drip=(sec,fill,seed)=>{if(!sec)return;let r=seed;const rnd=()=>(r=(r*9301+49297)%233280)/233280;let d='<path d="M0 0H1200V16H0Z" class="'+fill+'"/>';for(let i=0;i<12;i++){const x=60+i*98+rnd()*40,w=12+rnd()*16,l=36+rnd()*52,a=x-w/2,b=x+w/2;d+='<path class="'+fill+'" d="M'+(a-12)+' 15C'+a+' 15 '+a+' 22 '+a+' 30V'+l+'a'+w/2+' '+w/2+' 0 0 0 '+w+' 0V30C'+b+' 22 '+b+' 15 '+(b+12)+' 15Z"/>'}sec.insertAdjacentHTML('afterbegin','<div class="drip" aria-hidden="true"><svg viewBox="0 0 1200 100" preserveAspectRatio="xMidYMin slice">'+d+'</svg></div>')};
const cream='dL',dark='dD';
drip(document.getElementById('menu'),cream,7);drip(document.querySelector('.ft').closest('section'),dark,11);drip(document.getElementById('experience'),cream,5);drip(document.getElementById('rf').closest('section'),cream,3);drip(document.getElementById('contact'),dark,9);drip(document.getElementById('process'),cream,13);drip(document.getElementById('faq'),cream,17);
const dio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');dio.unobserve(e.target)}}),{threshold:.2});document.querySelectorAll('.drip').forEach(d=>dio.observe(d));
const wp=[...document.querySelectorAll('#about p:not(.eye)')].map(p=>{p.innerHTML=p.textContent.trim().split(/\s+/).map(w=>'<span class="sw">'+w+'</span>').join(' ');return{p,w:[...p.children]}});
const st=document.querySelector('.stage');if(st)st.insertAdjacentHTML('beforeend','<div class="bdg" aria-hidden="true"><svg viewBox="0 0 120 120"><defs><path id="bdp" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0"/></defs><text><textPath href="#bdp" textLength="283" lengthAdjust="spacing">FRESHLY BREWED • DINE-IN CAFÉ • </textPath></text></svg><span>☕</span></div>');
if(RMq){wp.forEach(o=>o.w.forEach(s=>s.classList.add('on')));return}
const wms=[...document.querySelectorAll('.wm')],hero=document.querySelector('.hero'),hg=hero.querySelector('.hg>div'),hsEl=document.getElementById('hs');
const pr=el=>{const r=el.getBoundingClientRect();return{p:clamp((innerHeight-r.top)/(innerHeight+r.height)),r}};
function upd(){const vh=innerHeight,y=scrollY;
wms.forEach(w=>{const o=pr(w.parentElement);if(o.r.bottom>0&&o.r.top<vh)w.style.translate=((.5-o.p)*innerWidth*.5)+'px 0'});
const hp=clamp(y/vh);hg.style.translate='0 '+(hp*70)+'px';hg.style.opacity=1-hp*1.15;if(hsEl)hsEl.style.scale=1+hp*.15;
wp.forEach(o=>{const r=o.p.getBoundingClientRect(),t=clamp((vh*.88-r.top)/(vh*.42)),n=Math.round(t*o.w.length);o.w.forEach((s,i)=>s.classList.toggle('on',i<n))});
const ab=document.getElementById('ab');if(ab){const t=clamp(pr(ab).p*1.7);ab.style.clipPath='inset('+((1-t)*16)+'% round 26px)';const im=ab.querySelector('img');if(im)im.style.scale=1}
const ex=document.getElementById('ex');if(ex&&ex.firstElementChild)ex.firstElementChild.style.scale=1.06+(pr(ex).p-.5)*.1;
const g=document.getElementById('gl');if(g){const o=pr(g);if(o.r.bottom>0&&o.r.top<vh)[...g.children].forEach((c,i)=>{c.style.translate='0 '+((o.p-.5)*(i%2?-60:60))+'px'})}
document.querySelectorAll('.mc').forEach(m=>{const r=m.getBoundingClientRect();if(r.bottom<0||r.top>vh)return;const ic=m.querySelector('.mh svg,.mh .em');if(ic)ic.style.rotate=(((vh-r.top)/(vh+r.height)-.5)*50)+'deg'});
}
let tk=false;const sch=()=>{if(!tk){tk=true;requestAnimationFrame(()=>{tk=false;upd()})}};addEventListener('scroll',sch,{passive:true});addEventListener('resize',sch);upd();
})();
