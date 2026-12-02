(function(){
const toast=m=>{const t=document.getElementById('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200)};
document.getElementById('vg').onchange=function(){VG=this.checked;document.getElementById('sq').oninput()};
document.getElementById('pm').onclick=()=>{const s0=[sel,SQ,VG];sel='All';SQ='';VG=false;drawMenu();document.querySelectorAll('.mc').forEach(x=>{x.classList.remove('pre');x.classList.add('in')});
setTimeout(()=>{try{window.print()}catch(e){toast('Printing is not available here')}sel=s0[0];SQ=s0[1];VG=s0[2];drawMenu();mobs()},60)};
document.getElementById('ca').onclick=()=>{const a='Tantigeria Towncolony, Midnapore, West Bengal, 721102';(navigator.clipboard?navigator.clipboard.writeText(a):Promise.reject()).then(()=>toast('Address copied'),()=>{try{const x=document.createElement('textarea');x.value=a;document.body.appendChild(x);x.select();document.execCommand('copy');x.remove();toast('Address copied')}catch(e){toast('Copy is not available')}})};
/* café music: an original lo-fi café-jazz track, generated live (opt-in). Set AUDIO_SRC to use your own licensed file instead. */
const am=document.getElementById('am'),AUDIO_SRC='';let ac=null,master=null,rl=null,nb=null,timer=null,au=null,stepN=0,nextT=0;
const mtof=m=>440*Math.pow(2,(m-69)/12),BPM=74,spb=60/BPM,STEP=spb/2;
const CH=[{c:[53,57,60,64],b:[38,45,41]},{c:[55,59,64,65],b:[43,50,47]},{c:[52,55,59,62],b:[48,55,52]},{c:[52,55,61,65],b:[45,52,49]}];
const env=(g,t,a,d,pk)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)};
const note=(f,t,d,type,pk,dest,a)=>{a=a||.01;const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;env(g,t,a,d,pk);o.connect(g);g.connect(dest);o.start(t);o.stop(t+a+d+.05)};
const burst=(t,d,f,q,pk,type)=>{const s=ac.createBufferSource();s.buffer=nb;const fl=ac.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=ac.createGain();env(g,t,.002,d,pk);s.connect(fl);fl.connect(g);g.connect(master);s.start(t,Math.random()*.5);s.stop(t+d+.05)};
const sched=()=>{while(nextT<ac.currentTime+.25){const s=stepN%32,ch=CH[(s>>3)&3],st=s%8,t=nextT+(st%2?spb*.08:0);
if(st===0||st===5)ch.c.forEach((m,i)=>{note(mtof(m),t+i*.014,st===0?1.8:.7,'sine',.07,rl);note(mtof(m)*2,t+i*.014,.5,'triangle',.018,rl)});
if(st===0)note(mtof(ch.b[0]),t,1.1,'sine',.16,master);if(st===4)note(mtof(ch.b[1]),t,.7,'sine',.12,master);if(st===7)note(mtof(ch.b[2]),t,.35,'sine',.1,master);
if(st===0||st===5)note(55,t,.2,'sine',.24,master,.003);
if(st===2||st===6)burst(t,.16,1800,.7,.07,'bandpass');
burst(t,.04,7000,.8,st%2?.012:.022,'highpass');
if([0,2,3,5,6].indexOf(st)>-1&&Math.random()<.4){const sc=[72,74,76,79,81,84,76,79],m=sc[Math.floor(Math.random()*sc.length)];note(mtof(m),t,.5,'sine',.045,master,.005);note(mtof(m)*2.01,t,.25,'sine',.012,master,.005)}
nextT+=STEP;stepN++}};
const startA=()=>{if(AUDIO_SRC){au=au||new Audio(AUDIO_SRC);au.loop=true;au.volume=.6;au.play();return}
const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw 0;ac=ac||new AC();if(ac.state==='suspended')ac.resume();
const cp=ac.createDynamicsCompressor();cp.connect(ac.destination);master=ac.createGain();master.gain.value=0;master.connect(cp);
rl=ac.createBiquadFilter();rl.type='lowpass';rl.frequency.value=2600;rl.connect(master);
if(!nb){nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
stepN=0;nextT=ac.currentTime+.15;sched();timer=setInterval(sched,60);master.gain.linearRampToValueAtTime(.8,ac.currentTime+1.5)};
const stopA=()=>{if(au){au.pause();return}if(!master)return;clearInterval(timer);const m=master;m.gain.cancelScheduledValues(ac.currentTime);m.gain.setValueAtTime(m.gain.value,ac.currentTime);m.gain.linearRampToValueAtTime(0,ac.currentTime+.8);setTimeout(()=>{try{m.disconnect()}catch(e){}},900)};
am.onclick=()=>{const on=am.getAttribute('aria-pressed')!=='true';try{on?startA():stopA()}catch(e){toast('Sound is not available on this device');return}am.setAttribute('aria-pressed',on);am.classList.toggle('on',on);toast(on?'Now playing: Lo-fi Café Jazz':'Café vibes off')};
})();
