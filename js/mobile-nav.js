/* ===== Mobile navigation accessibility and reliable close behavior ===== */
(function(){
  const toggle=document.getElementById('bg');
  const drawer=document.getElementById('dr');
  if(!toggle||!drawer)return;
  const setOpen=(open)=>{
    drawer.classList.toggle('o',open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-controls','dr');
    toggle.setAttribute('aria-label',open?'Close menu':'Open menu');
    toggle.textContent=open?'×':'☰';
  };
  setOpen(drawer.classList.contains('o'));
  toggle.addEventListener('click',()=>{const open=!drawer.classList.contains('o');setOpen(open);if(open&&window.nav)nav.classList.add('s')});
  drawer.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>setOpen(false)));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&drawer.classList.contains('o')){
      setOpen(false);toggle.focus();
    }
  });
  window.addEventListener('resize',()=>{
    if(window.innerWidth>760)setOpen(false);
  },{passive:true});
})();
