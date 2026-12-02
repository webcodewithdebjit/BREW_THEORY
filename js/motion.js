/* ===== whole-page motion ===== */
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
document.querySelectorAll('h2:not(.shim)').forEach(h=>{if(h.children.length)return;h.innerHTML=h.textContent.trim().split(/\s+/).map((w,i)=>`<span class="w" style="--w:${i}">${w}</span>`).join(' ')});
if(!RM)document.querySelectorAll('.stats b').forEach(b=>{b.textContent=b.textContent.replace(/^\d+/,'0')});
const cio2=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;cio2.unobserve(e.target);[...e.target.querySelectorAll('b')].forEach((b,k)=>{const m=b.dataset.f.match(/^(\d+)(.*)$/),to=+m[1],t0=performance.now();(function f(t){const p=Math.min(1,(t-t0)/1700);b.textContent=Math.round(to*(1-Math.pow(1-p,3)))+m[2];if(p<1)requestAnimationFrame(f)})(t0)})}),{threshold:.6});
document.querySelectorAll('.stats b').forEach(b=>{b.dataset.f=({'0+':'50+','0%':'100%','0 days':'7 days'})[b.textContent]||b.textContent});
if(!RM)document.querySelectorAll('.stats').forEach(s=>cio2.observe(s));else document.querySelectorAll('.stats b').forEach(b=>{b.textContent=b.dataset.f});
const gl2=[...document.querySelectorAll('.glow')];let tk=false;
function onS(){tk=false;const y=scrollY,h=document.documentElement.scrollHeight-innerHeight;pg.style.width=(h>0?y/h*100:0)+'%';bt.classList.toggle('show',y>700);if(RM)return;if(y<1000)hs.style.transform=`translateY(${y*.1}px)`;gl2.forEach(g=>{const r=g.parentElement.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)g.style.transform=`translateY(${-r.top*.1}px)`})}
addEventListener('scroll',()=>{if(!tk){tk=true;requestAnimationFrame(onS)}},{passive:true});onS();
bt.onclick=()=>scrollTo({top:0,behavior:RM?'auto':'smooth'});
if(!RM){
document.querySelectorAll('.rv,.gi').forEach(el=>{el.addEventListener('pointermove',e=>{if(e.pointerType!='mouse')return;const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.style.transform=`perspective(800px) rotateY(${x*10}deg) rotateX(${-y*10}deg) translateY(-4px)`});el.addEventListener('pointerleave',()=>{el.style.transform=''})})}
