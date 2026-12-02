/* Customer gallery uses Supabase Storage + database moderation.
   Legacy browser-only photos are migrated once from the previous localStorage format. */
let gp=[];
const msg=(t,ok)=>{ue.textContent=t;ue.classList.toggle('ok',!!ok)};
const escg=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function grend(){cgr.innerHTML=gp.length?gp.map(p=>`<figure class="cgi"><img src="${p.src}" alt="${escg(p.caption||'Photo shared by '+p.name)}" loading="lazy"><figcaption><b>${escg(p.name)}</b>${p.caption?' · '+escg(p.caption):''}</figcaption></figure>`).join(''):'<p class="ctr mut" style="column-span:all">No approved customer photos yet – add the first one!</p>'}
function shrink(f){return new Promise((ok,no)=>{const r=new FileReader();r.onerror=no;r.onload=()=>{const im=new Image();im.onerror=no;im.onload=()=>{const s=Math.min(1,800/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);c.toBlob(b=>b?ok(b):no(new Error('Image conversion failed')),'image/jpeg',.72)};im.src=r.result};r.readAsDataURL(f)})}
async function loadGallery(){try{gp=await DB.getGalleryPhotos();if(!DB.live){const legacy=JSON.parse(localStorage.getItem('BREWTHEORY_gallery_v1')||'[]');if(Array.isArray(legacy))gp=[...gp,...legacy.filter(x=>x&&x.src).map(x=>({id:x.id,name:x.name,caption:x.cap,src:x.src}))]}grend()}catch(e){gp=[];grend();msg('Gallery could not be loaded right now.')}}
async function migrateLegacyGallery(){
 if(!DB.live)return;
 const flag='BREWTHEORY_gallery_migrated_v2',oldKey='BREWTHEORY_gallery_v1',progressKey='BREWTHEORY_gallery_migration_progress_v2';
 try{
  if(localStorage.getItem(flag))return;
  const old=JSON.parse(localStorage.getItem(oldKey)||'[]');
  if(!Array.isArray(old)||!old.length){localStorage.setItem(flag,'1');localStorage.removeItem(oldKey);return}
  let done=[];try{done=JSON.parse(localStorage.getItem(progressKey)||'[]')}catch(e){}
  let count=0,failed=false;
  for(const p of old.slice(0,12)){
   const id=String(p&&p.id||'');
   if(done.includes(id))continue;
   if(!p||typeof p.src!=='string'||!p.src.startsWith('data:image/')){done.push(id);continue}
   try{
    const source=await (await fetch(p.src)).blob(),blob=await shrink(new File([source],'legacy.jpg',{type:'image/jpeg'}));
    const path=await DB.uploadGalleryPhoto(blob);
    await DB.submitGalleryPhoto(String(p.name||'Guest').slice(0,60),String(p.cap||'').slice(0,160),path);
    done.push(id);count++;
    localStorage.setItem(progressKey,JSON.stringify(done));
   }catch(e){failed=true}
  }
  if(!failed){localStorage.setItem(flag,'1');localStorage.removeItem(oldKey);localStorage.removeItem(progressKey)}
  if(count)msg(count+' previous photo(s) migrated for owner approval.',1)
 }catch(e){}
}
uf.onchange=()=>{dz.firstElementChild.textContent='📷 '+(uf.files[0]?uf.files[0].name:'Choose a photo')};
up.onsubmit=async e=>{e.preventDefault();const f=uf.files[0],name=un.value.trim(),caption=uc.value.trim();
 if(!f)return msg('Please choose a photo.');if(!f.type.startsWith('image/'))return msg('Only image files are allowed.');if(f.size>10e6)return msg('Photo is too large (max 10 MB).');if(name.length<2)return msg('Please enter your name.');
 const submit=up.querySelector('[type=submit]');submit.disabled=true;
 try{const blob=await shrink(f),path=await DB.uploadGalleryPhoto(blob);await DB.submitGalleryPhoto(name,caption,path);up.reset();dz.firstElementChild.textContent='📷 Choose a photo';msg('Thank you! Your photo was submitted for approval.',1);await loadGallery()}
 catch(x){msg(String(x.message||'Could not upload photo. Please try again.').slice(0,180))}
 finally{submit.disabled=false}};
cgr.onclick=e=>{const i=e.target.closest('.cgi img');if(i){li.src=i.src;li.alt=i.alt;lb.classList.add('o')}};
lb.onclick=e=>{if(e.target!==li)lb.classList.remove('o')};addEventListener('keydown',e=>{if(e.key==='Escape')lb.classList.remove('o')});
(async()=>{await migrateLegacyGallery();await loadGallery()})();
