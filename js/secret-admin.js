/* Hidden owner entrance: press and hold any empty area of the page for 3 seconds. */
(function(){
let t=null,sx=0,sy=0,fails=0,lock=0;
const SKIP='a,button,input,textarea,select,label,img,video,svg,iframe,h1,h2,h3,h4,h5,h6,p,li,span,b,i,em,strong,small,summary,details,figure,nav,header,#btlogin,#btadmin,#toast,.cm,.ordc,.ml,.card';
const clear=()=>{clearTimeout(t);t=null};
addEventListener('pointerdown',e=>{if(e.button>0||e.target.closest(SKIP))return;sx=e.clientX;sy=e.clientY;clear();t=setTimeout(()=>{t=null;askLogin()},3000)});
addEventListener('pointermove',e=>{if(t&&Math.hypot(e.clientX-sx,e.clientY-sy)>12)clear()},{passive:true});
['pointerup','pointercancel','scroll','dragstart'].forEach(n=>addEventListener(n,clear,{passive:true}));
addEventListener('contextmenu',e=>{if(t)e.preventDefault()});
function askLogin(){
 if(document.getElementById('btlogin'))return;
 const d=document.createElement('div');d.id='btlogin';
 d.innerHTML='<form autocomplete="off"><h2>Owner access</h2><input name="a" placeholder="Admin ID" autocomplete="off" required><input name="k" type="password" placeholder="Admin key" autocomplete="off" required><input name="p" type="password" placeholder="Password" autocomplete="off" required><p class="er" role="alert"></p><div><button type="button" class="x">Cancel</button><button class="go">Sign in</button></div></form>';
 document.body.appendChild(d);const f=d.querySelector('form'),er=d.querySelector('.er');f.a.focus();
 const close=()=>d.remove();d.querySelector('.x').onclick=close;d.onclick=e=>{if(e.target===d)close()};
 f.onsubmit=async e=>{e.preventDefault();if(Date.now()<lock){er.textContent='Too many attempts. Try again in a minute.';return}
  const b=f.querySelector('.go');b.disabled=true;er.textContent='';
  try{await DB.adminLogin(f.a.value,f.k.value,f.p.value);fails=0;await load();close();BTAdmin.open()}
  catch(x){fails++;if(fails>=5){lock=Date.now()+60000;fails=0}er.textContent=/Invalid/.test(x.message)?'Invalid credentials':'Could not sign in. Check your connection.';b.disabled=false;f.p.value=''}}}
function load(){if(window.BTAdmin)return Promise.resolve();
 return new Promise((res,rej)=>{const s=document.createElement('script');s.src='js/admin-panel.js';s.onload=res;s.onerror=rej;document.body.appendChild(s)})}
})();
