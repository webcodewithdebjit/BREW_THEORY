(function(){const hsx=document.getElementById('hs'),img=hsx&&hsx.querySelector('img'),st=document.querySelector('.stage');if(!img||!st)return;
const rf=img.cloneNode();rf.className='hrf';rf.alt='';rf.setAttribute('aria-hidden','true');rf.removeAttribute('fetchpriority');hsx.appendChild(rf);
st.insertAdjacentHTML('beforeend','<div class="hfl" aria-hidden="true"></div>');
if(matchMedia('(prefers-reduced-motion:reduce)').matches||!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
const hero=document.querySelector('.hero');
hero.addEventListener('pointermove',e=>{const x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;img.style.translate=(x*18)+'px '+(y*10)+'px';img.style.rotate=(x*2.4)+'deg';rf.style.translate=(x*18)+'px 0'},{passive:true});
hero.addEventListener('pointerleave',()=>{img.style.translate='';img.style.rotate='';rf.style.translate=''})})();
document.getElementById('gl').addEventListener('click',e=>{const t=e.target.closest('.gi');if(!t)return;const im=t.querySelector('img');if(!im)return;li.src=im.src;li.alt=im.alt;lb.classList.add('o')});
