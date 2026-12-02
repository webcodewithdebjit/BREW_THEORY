/* ===== Call us · Share links · Map helpers ===== */
(function(){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],enc=encodeURIComponent;
const tt=m=>{const t=document.getElementById('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt.t);tt.t=setTimeout(()=>t.classList.remove('on'),2600)};
const tel='tel:'+CFG.phone.replace(/[^\d+]/g,'');
$$('[data-call]').forEach(a=>a.href=tel);
$$('[data-phone-text]').forEach(a=>a.textContent=CFG.phoneText);
const url=()=>CFG.siteUrl||(/^https?:$/.test(location.protocol)?location.origin+location.pathname:'');
const img=u=>{try{return new URL('images/og-share.jpg',u).href}catch(e){return u}};
const N={
 whatsapp:u=>'https://wa.me/?text='+enc(CFG.shareText+'\n'+u),
 facebook:u=>'https://www.facebook.com/sharer/sharer.php?u='+enc(u),
 x:u=>'https://twitter.com/intent/tweet?text='+enc(CFG.shareText)+'&url='+enc(u),
 telegram:u=>'https://t.me/share/url?url='+enc(u)+'&text='+enc(CFG.shareText),
 linkedin:u=>'https://www.linkedin.com/sharing/share-offsite/?url='+enc(u),
 pinterest:u=>'https://pinterest.com/pin/create/button/?url='+enc(u)+'&media='+enc(img(u))+'&description='+enc(CFG.name+' \u2013 '+CFG.tagline),
 reddit:u=>'https://www.reddit.com/submit?url='+enc(u)+'&title='+enc(CFG.name+' \u2013 '+CFG.tagline),
 email:u=>'mailto:?subject='+enc(CFG.name+' \u2013 '+CFG.tagline)+'&body='+enc(CFG.shareText+'\n\n'+u),
 sms:u=>'sms:?&body='+enc(CFG.shareText+' '+u),
 instagram:u=>'https://www.instagram.com/'
};
const NOURL='Share links work once the site is published online';
function refresh(){const u=url();$$('[data-net]').forEach(a=>{a.href=(u&&N[a.dataset.net])?N[a.dataset.net](u):'#'});const i=$('#surl');if(i)i.value=u||NOURL}
refresh();
function copy(t){return(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).catch(()=>{const x=document.createElement('textarea');x.value=t;x.setAttribute('readonly','');x.style.cssText='position:fixed;opacity:0';document.body.appendChild(x);x.select();const ok=document.execCommand('copy');x.remove();if(!ok)throw 0})}
function nativeShare(){const u=url();if(!u)return tt(NOURL);if(navigator.share)navigator.share({title:CFG.name,text:CFG.shareText,url:u}).catch(()=>{});else copy(u).then(()=>tt('Link copied'),()=>tt('Copy is not available'))}
const sec=$('#share');
sec.addEventListener('click',e=>{const a=e.target.closest('[data-net],[data-copy],[data-native]');if(!a)return;
 if(a.hasAttribute('data-net')){
  if(!url()){e.preventDefault();tt(NOURL);return}
  if(a.dataset.net==='instagram'){
    /* let the link open Instagram natively (popup-safe); copy the site link at the same time */
    copy(url()).then(()=>tt('Link copied. Paste it into Instagram.'),()=>tt('Open Instagram and paste the site link'));
    return;
  }
  return;
}
 if(a.hasAttribute('data-copy')){const u=url();if(!u)return tt(NOURL);copy(u).then(()=>tt('Link copied'),()=>{$('#surl').select();tt('Press Ctrl/Cmd + C to copy')});return}
 nativeShare()});
$('#sh').onclick=()=>{if(navigator.share&&url())nativeShare();else sec.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
})();
