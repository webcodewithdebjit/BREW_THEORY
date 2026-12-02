/* Public reviews are stored in Supabase; localStorage is not used as the source of truth. */
let rs=[],rt=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n);
function picker(){sp.innerHTML=[1,2,3,4,5].map(i=>`<button type="button" data-v="${i}" class="${i<=rt?'on':''}" aria-label="${i} star${i>1?'s':''}" aria-pressed="${i==rt}">★</button>`).join('')}
function rend(){const n=rs.length,avg=n?rs.reduce((a,r)=>a+r.rating,0)/n:0;
 sm.innerHTML=n?`<div><div class="big">${avg.toFixed(1)}</div><div class="st" style="color:var(--g)">${stars(Math.round(avg))}</div><small class="mut">${n} review${n>1?'s':''}</small></div><div class="bars">${[5,4,3,2,1].map(k=>{const c=rs.filter(r=>r.rating==k).length;return`<div>${k}★<i><u style="width:${c/n*100}%"></u></i>${c}</div>`}).join('')}</div>`:'<p class="mut">No customer reviews yet – be the first to share yours.</p>';
 rl.innerHTML=rs.map(r=>`<figure class="rv"><div class="st">${stars(r.rating)}</div><q>${esc(r.text)}</q><span class="av">${esc(r.name[0].toUpperCase())}</span>${esc(r.name)} <small>· ${esc(r.date)}</small></figure>`).join('')}
async function loadReviews(){try{rs=await DB.getReviews();rend()}catch(e){sm.innerHTML='<p class="mut">Reviews could not be loaded. Please try again later.</p>';rl.innerHTML=''}}
async function migrateLegacyReviews(){
 if(!DB.live)return;
 const key='BREWTHEORY_reviews_v1',flag='BREWTHEORY_reviews_migrated_v2',progressKey='BREWTHEORY_reviews_migration_progress_v2';
 try{
  if(localStorage.getItem(flag))return;
  const old=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(old)||!old.length){localStorage.setItem(flag,'1');localStorage.removeItem(key);return}
  let done=[];try{done=JSON.parse(localStorage.getItem(progressKey)||'[]')}catch(e){}
  const existing=await DB.getReviews();let added=0,failed=false;
  for(const item of old){
   const id=String(item&&item.id||'');
   if(done.includes(id))continue;
   const name=String(item&&item.name||'').trim(),text=String(item&&(item.text||item.comment)||'').trim(),rating=+(item&&item.rating);
   if(name.length<2||text.length<10||text.length>400||rating<1||rating>5){done.push(id);continue}
   if(existing.some(x=>x.name===name&&x.text===text&&x.rating===rating)){done.push(id);continue}
   if(added>=5)break;
   try{await DB.submitReview({name,rating,text});done.push(id);added++;localStorage.setItem(progressKey,JSON.stringify(done))}
   catch(e){failed=true;break}
  }
  if(done.length>=old.length&&!failed){localStorage.setItem(flag,'1');localStorage.removeItem(key);localStorage.removeItem(progressKey)}
 }catch(e){}
}
sp.onclick=e=>{const b=e.target.closest('button');if(b){rt=+b.dataset.v;picker()}};
rf.onsubmit=async e=>{e.preventDefault();const name=rn.value.trim(),text=rx.value.trim();
 if(name.length<2)return er.textContent='Please enter your name.';if(!rt)return er.textContent='Please choose a star rating.';if(text.length<10)return er.textContent='Please write at least 10 characters.';
 const submit=rf.querySelector('[type=submit]');submit.disabled=true;er.textContent='';
 try{await DB.submitReview({name,rating:rt,text});await loadReviews();rf.reset();rt=0;er.textContent='Thank you! Your review has been submitted.';picker()}
 catch(e){er.textContent=String(e.message||'Could not submit your review').slice(0,160)}
 finally{submit.disabled=false}};
picker();(async()=>{await migrateLegacyReviews();await loadReviews()})();
