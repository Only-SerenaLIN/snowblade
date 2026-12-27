
// 给 Jimmy 的生日关卡。以下时间以秒为单位。动画里的名字和年龄已画在视频里。
window.SETTINGS = {
  musicVolume: 0.84,
  effectsVolume: 0.83,
  // 每波的出怪时间。前两波到达时限后，永恩会自动清场。
  waves: [[0, .85, 4.1, 4.75], [0, .48, 1.26, 4.3, 4.8, 5.5]],
  limits: [12, 12, 12],

  dodgeCooldown: 1.6,
  bossHP: 1228
}

;
'use strict';
const $=id=>document.getElementById(id), stage=$('stage'),canvas=$('game'),ctx=canvas.getContext('2d'),cfg=window.SETTINGS,movie=$('movie');
const W=1600,H=800,floor=650, art={},clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),rand=(a,b)=>a+Math.random()*(b-a);
let mode='home',time=0,round,t,spawn,hero,foes,boss,particles=[],cuts=[],held=false,shake=0,flash=0,transition=0,focus=0,elapsed=0,hitstop=0,sound=true,audio,noise,master,effectsBus,score,currentTrack,trackName,glintStart=0,filmCue=0,filmStart=0;
const viewport=window.visualViewport;
const safe=$('safe');
let previousLayout='',portraitMode=null;
function resize(){
 const edges=getComputedStyle(safe),inset=side=>parseFloat(edges['padding'+side])||0;
 const left=inset('Left'),right=inset('Right'),top=inset('Top'),bottom=inset('Bottom');
 const width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
 if(width<1||height<1)return;
 const portrait=height>width;
 // Keep the playing field in the visible area. HUD and input share one transform.
 const w=Math.max(1,width-left-right),h=Math.max(1,height-top-bottom);
 const wide=portrait?h:w,short=portrait?w:h;
 const size=2*Math.floor(Math.min(wide*.5,short));
 const x=(viewport?.pageLeft||0)+left+w/2,y=(viewport?.pageTop||0)+top+h/2;
 const layout=[size,x,y,portrait].join(':');
 if(layout===previousLayout)return;
 previousLayout=layout;
 if(portraitMode!==portrait){release();portraitMode=portrait}
 Object.assign(stage.style,{left:x+'px',top:y+'px',width:size+'px',height:size/2+'px',transform:'translate(-50%,-50%) rotate('+(portrait?90:0)+'deg)'});
 stage.style.setProperty('--u',size/100+'px');
 stage.classList.toggle('compact',size<680);
 stage.classList.toggle('vertical',portrait);
}
let resizing=0;
function fit(){if(!resizing)resizing=requestAnimationFrame(()=>{resizing=0;resize()})}
for(const type of ['resize','pageshow','orientationchange','fullscreenchange'])window.addEventListener(type,fit);
if(viewport){viewport.addEventListener('resize',fit);viewport.addEventListener('scroll',fit)}
window.addEventListener('orientationchange',()=>{release();setTimeout(fit,160);setTimeout(fit,520)});
document.addEventListener('visibilitychange',fit);
if(window.ResizeObserver)new ResizeObserver(fit).observe(safe);
resize();

function release(){held=false;$('sword').classList.remove('down')}
function scene(s){release();stopMove();mode=stage.dataset.mode=s}
// 由一次真实的点击解锁整个音频环境。暂停时保留乐句位置。
function ensureAudio(){
  if(!audio){
   audio=new(window.AudioContext||window.webkitAudioContext)();
   master=audio.createGain();master.gain.value=sound?1:0;
   const limiter=audio.createDynamicsCompressor();
   limiter.threshold.value=-8;limiter.ratio.value=6;limiter.knee.value=6;limiter.attack.value=.004;limiter.release.value=.14;
   master.connect(limiter);limiter.connect(audio.destination);
   effectsBus=audio.createGain();effectsBus.gain.value=cfg.effectsVolume;effectsBus.connect(master);
   noise=audio.createBuffer(1,audio.sampleRate*1.3,audio.sampleRate);
   let d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
}
function unlock(){
 try{
  ensureAudio();
  if(!document.hidden&&mode!=='paused'&&audio.state!=='running')audio.resume().catch(()=>{});
 }catch(e){console.warn('声音暂不可用')}
}
function music(name){
 trackName=name;
 if(!audio)return;
 const now=audio.currentTime;
 if(currentTrack){
  const {src,amp}=currentTrack;
  amp.gain.cancelScheduledValues(now);amp.gain.setTargetAtTime(0,now,.085);
  src.stop(now+.42);currentTrack=null
 }
 const musicBuffer=name==='birthday'?birthdayTrack:(name==='boss'||name==='cake')?endingTrack:score;
 if(!name||!musicBuffer)return;
 const [start,stop,level]=({title:[.02,23.96,.64],birthday:[0,0,.66],lake:[.02,23.96,.9],boss:[.46,8.46,1],cake:[12.43,0,1]})[name];
 const src=audio.createBufferSource(),amp=audio.createGain();
 src.buffer=musicBuffer;src.loop=!!stop;
 if(stop){src.loopStart=start;src.loopEnd=stop}
 src.connect(amp);amp.connect(master);amp.gain.value=0;
 amp.gain.setTargetAtTime(level*cfg.musicVolume,now,.028);
 src.start(now,start);currentTrack={src,amp}
}
function blade(big,hit,up){
 const pitch=rand(.94,1.06);
 fx((up?1500:2400)*pitch,320,big?.39:.23,big?.47:.26,0,true);
 fx(620,1850,.12,.18,.018,true);
 if(big){fx(220,51,.43,.2,.045);fx(990,170,.44,.42,.08,true)}
 if(hit){
  sample('crack',big?.54:.34,rand(1.11,1.38));if(big){sample('bass',.59,1.17,.017);sample('steel',.33,1.44)}
  fx(4700,1130,.11,.22,.044,true);
  fx(1760*pitch,1490*pitch,big?.29:.14,.035,.047);
  fx(2790*pitch,2680*pitch,.13,.014,.05);
  fx(170,62,.18,big?.18:.13,.045);
 }
}
function chime(){
 fx(1180,1177,1.15,.063,.2);fx(2365,2360,.83,.016,.215);
 fx(3510,3508,.42,.008,.238);fx(1184,1182,1.34,.018,.24);
}
function fx(f,f2,duration,vol,delay=0,air=false){
 if(!sound||!audio||!effectsBus)return;
 let n=audio.currentTime+delay,g=audio.createGain(),o=air?audio.createBufferSource():audio.createOscillator(),filter=audio.createBiquadFilter();
 if(air){o.buffer=noise;filter.type='bandpass';filter.Q.value=1.2;o.connect(filter);filter.connect(g)}
 else{o.type='sine';o.connect(g)}
 let param=air?filter.frequency:o.frequency;param.setValueAtTime(f,n);param.exponentialRampToValueAtTime(f2,n+duration);
 g.gain.setValueAtTime(0,n);g.gain.linearRampToValueAtTime(vol,n+.012);g.gain.exponentialRampToValueAtTime(.0001,n+duration);
 g.connect(effectsBus);o.start(n);o.stop(n+duration)
}
function ring(){fx(1060,1059,.52,.065);fx(2122,2120,.29,.026);fx(540,540,.59,.03,.06)}
function begin(){chain=null;bladeKey.setAttribute('aria-label','挥刀，按住连斩');stage.classList.remove('fallback','limit','cinema');scene('play');unlock();
 if(currentTrack&&trackName==='title'){
  trackName='lake';currentTrack.amp.gain.setTargetAtTime(.9*cfg.musicVolume,audio.currentTime,.18)
 }else music('lake');
 movie.preload='auto';sample('steel',.89,.88,.08);fx(800,6500,.29,.31,0,true);fx(3040,2780,.54,.033,.08);elapsed=0;shake=flash=transition=focus=hitstop=0;hero={hp:100,charge:0,guard:0,cd:0,cool:0,pose:'ready',anim:0,iframes:0,x:485};wave(0);ring()}
function wave(n){
 stage.classList.toggle('battle',n===2);
 stage.classList.remove('warn');
 hero.dash=hero.dashCD=hero.safe=0;$('dashCd').textContent='';
 round=n;t=spawn=0;foes=[];cuts=[];particles=[];transition=0;hero.base=hero.to=hero.x=485;hero.steps=0;hero.moving=false;hero.iframes=0;hero.pose='ready';hero.anim=0;hero.cd=0;hero.cool=0;hero.charge=0;hero.guard=0;hero.hp=Math.min(100,hero.hp+22);
 boss=n===2?{hp:cfg.bossHP,x:990,y:410,hit:0,timer:2.25,recovery:2,pattern:0,max:cfg.bossHP}:null;
 resetSkills();if(n===2){music("boss");fx(490,92,1.12,.36,0,true);fx(190,42,.58,.25);flash=.32}}
function burst(x,y,n,color,speed=530){for(let i=0;i<n;i++){let a=rand(-3.14,3.14),v=rand(.3,1.2)*speed,l=rand(.18,.6);particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-90,l,max:l,color})}}
function slash(x,y,endX,endY,color,w,life=.32){cuts.push({x,y,endX,endY,color,w,l:life,max:life})}
// One-dimensional melee. Hit testing is in world coordinates, before the camera offset.
let floaters=[], trails=[], viewX=0;
const limits={q:.88,w:3.25,e:4,r:7.5};
function resetSkills(){
 Object.assign(hero,{q:0,w:0,e:0,r:0,shield:0,alternate:false,face:1,lock:0,spirit:null,ult:null,travel:null,windTime:0,queue:null});
 floaters=[];trails=[];viewX=0;syncKeys()
}
function alive(){return (boss?[boss]:foes).filter(o=>o.hp>0)}
function direction(){
 if(Math.abs(axis)>.18)return Math.sign(axis);
 const target=alive().sort((a,b)=>Math.abs(a.x-hero.base)-Math.abs(b.x-hero.base))[0];
 return target?(Math.sign(target.x-hero.base)||hero.face):1
}
function within(x,dir,len){return alive().filter(o=>(o.x-x)*dir>=-36&&(o.x-x)*dir<=len).sort((a,b)=>(a.x-b.x)*dir)}
function pop(x,y,value,col,size=40){
 const row=y;
 // Reserve a legible lane for each recent popup, including red/blue pairs.
 const width=String(value).length*size*.52+10;
 for(let k=0;k<12;k++){
  const xx=clamp(x+([0,108,-108,206][Math.floor(k/3)]||0),viewX+72,viewX+1500);
  const yy=clamp(row-(k%3)*54,184,475);
  if(k===11||!floaters.some(p=>p.life>.18&&Math.abs(p.x-xx)<(width+p.width)*.5&&Math.abs(p.y-(.79-p.life)*93-yy)<46)){
   floaters.push({x:xx,y:yy,value,col,size,width,life:.79});break
  }
 }
}
function lift(o,seconds){o.air=o.span=seconds;o.timer=Math.max(o.timer,.54)}
function altitude(o){return o?.air>0?Math.sin(Math.PI*o.air/o.span)*(o===boss?89:158):0}
function strike(o,amount,mix,big=false,echo=false){
 if(o.hp<=0)return;
 const available=Math.max(0,o.hp-(o===boss?1:0));
 const physical=Math.min(available,echo?0:mix?Math.ceil(Math.min(amount,available)/2):amount);
 const magic=mix&&!echo?Math.min(available-physical,Math.floor(amount/2)):0;
 const lost=echo?Math.min(amount,available):physical+magic;
 if(lost<=0)return;
 o.hp-=lost;o.hit=.13;
 if(hero.spirit&&!echo)o.mark=(o.mark||0)+lost;
 const x=o.x,y=o.y-160-altitude(o);
 if(echo)pop(x,y,'◆ '+lost,'#fff1be',48);
 else if(magic){
  pop(x-51,y,physical,'#ff7164');
  pop(x+51,y-12,magic,'#67d9ff')
 }else pop(x,y,lost,'#ff7361',big?51:43);
 burst(x,o.y,9,mix?'#aafaff':'#ffce85');
 if(!o.hp){o.dead=o.air ? .55 : .34;burst(x,o.y,16,'#ffebbb');ring()}
 shake=Math.max(shake,big?9:4);hitstop=big?.046:.022
}
function cutList(list,value,big=false,mixed=false){
 if(!list.length)return;
 for(const o of list)strike(o,typeof value==='function'?value(o):value,mixed||hero.alternate,big);
 if(!mixed)hero.alternate=!hero.alternate
}
function showTrail(type,x,dir,len,life){
 trails.push({type,x,dir,len,life,total:life})
}
function motion(to,seconds,kind){
 const h=hero;
 h.travel={start:h.base,to:clamp(to,245,1350),left:seconds,d:seconds,kind};
 h.safe=Math.max(h.safe,seconds+.08);
 h.lock=seconds;h.anim=seconds;h.pose=kind==='recall'?'run':'stab'
}
function attack(){
 const h=hero;
 if(mode!=='play'||chain||transition||h.lock||h.dash||h.ult||h.travel||h.cool)return;
 const d=h.face=direction(), x=h.base, o=within(x,d,560)[0];
 const mix=h.alternate;
 h.pose=mix?'slash':'stab';h.anim=.27;h.cool=.38;
 h.to=x+d*(o?clamp(Math.abs(o.x-x)-166,0,158):46);
 blade(false,!!o,mix);
 slash(x+d*50,561,(o?o.x:x+d*335)+d*85,(o?o.y:498)-(mix?96:0),mix?'#ff4d57':'#ffe9c5',mix?31:16,.23);
 if(o)cutList([o],40)
}
function sweepWave(){
 const h=hero;
 release();slash(h.x,620,1680,280,'#ffe2b5',52,.45);
 for(const o of alive())strike(o,o.hp,false,true);
 next()
}
function recall(){
 const h=hero,s=h.spirit;
 if(!s)return;
 if(h.ult||h.travel||h.dash){s.returning=true;return}
 h.spirit=null;h.e=limits.e;
 const d=Math.sign(s.home-h.base)||-h.face;
 showTrail('echo',h.base,d,Math.abs(s.home-h.base),.35);
 h.face=d;h.queue=null;motion(s.home,.21,'recall');sample('slice',.6,.75);
 for(const o of alive()){
  if(!o.mark)continue;
  const debt=Math.ceil(o.mark*.35);o.mark=0;
  strike(o,debt,false,true,true);burst(o.x,o.y,21,'#fb829a',450);
  slash(o.x-77,o.y+118,o.x+87,o.y-140,'#e84268',35,.38);
  slash(o.x-70,o.y-125,o.x+70,o.y+107,'#ffd5bf',24,.35);
  sample('crack',.45,.93)
 }
}
function cast(key){
 const h=hero;
 if(mode!=='play'||chain||transition||!limits[key])return;
 if(key==='e'&&h.spirit){recall();syncKeys();return}
 if((boss&&(boss.hp<=boss.max/3||t>=cfg.limits[2]||elapsed>40))||(!boss&&t>=cfg.limits[round]))return;
 if(h[key]>0||h.ult||h.dash)return;
 if(h.lock||h.travel){h.queue={key,ttl:.28};return}
 const d=h.face=direction(),x=h.base;
 h[key]=limits[key];h.to=x;h.anim=.29;h.lock=.15;h.cool=.27;
 if(key==='q'){
  const gust=h.charge===2,len=gust?990:690,targets=within(x,d,len);
  h.pose='stab';h.to=clamp(x+95*d,220,1410);
  blade(gust,!!targets.length,false);
  if(gust){
   h.charge=h.windTime=0;
   showTrail('gust',x,d,len,.49);
   motion(x+420*d,.23,'gust');
   fx(3200,240,.48,.39,0,true);
   targets.forEach(o=>lift(o,.89))
  }else if(targets.length){
   h.charge++;h.windTime=6;
   if(h.charge===2)ring()
  }
  slash(x+d*67,521,x+d*len,471,gust?'#85efff':'#bbdfff',gust?52:23,.31);
  cutList(targets,gust?102:64,gust)
 }else if(key==='w'){
  const targets=within(x,d,735);
  h.pose='slash';h.anim=.38;
  showTrail('arc',x,d,735,.39);
  sample('slice',.66,.9);blade(true,!!targets.length,true);
  if(targets.length){
   h.shield=18+12*(targets.length-1);h.guard=2.35;
   pop(x,338,'+'+h.shield,'#91ffef',43);ring();
   cutList(targets,o=>34+Math.ceil(o.max*.045),true)
  }
 }else if(key==='e'){
  h.e=0;h.spirit={home:x,left:5,returning:false,face:d};
  showTrail('echo',x,d,289,.37);motion(x+d*288,.18,'out');
  sample('slice',.66,1.32);fx(230,1270,.46,.13,0,true)
 }else{
  h.ult={x,d,len:1030,left:.96};h.pose='ready';h.anim=.96;
  sample('swell',.6,1.8);fx(80,380,.94,.12);fx(300,1800,.86,.13,0,true)
 }
 syncKeys()
}
function releaseUlt(){
 const h=hero,{x,d,len}=h.ult;h.ult=null;
 const targets=within(x,d,len),lastHit=targets[targets.length-1];
 // Leave a landing zone beyond the last hit, even for an edge-of-stage target.
 for(const o of targets)if(o!==boss)o.x=clamp(o.x,325,1270);
 const dest=lastHit?lastHit.x+155*d:x+len*d;
 h.face=d;motion(dest,.17,'ult');
 showTrail('fate',x,d,len,.51);
 slash(x,590,x+d*len,391,'#ff263b',87,.45);slash(x,425,x+d*len,556,'#ffc09b',27,.43);
 for(const o of targets)lift(o,1.06);
 cutList(targets,182,true,true);
 flash=.23;shake=15;sample('strike',.79,1.03);sample('bass',.61,.86)
}
function updateSkills(dt){
 const h=hero;
 for(const k of ['q','w','e','r','windTime','lock'])h[k]=Math.max(0,h[k]-dt);
 if(!h.guard)h.shield=0;
 if(!h.windTime)h.charge=0;
 if(h.ult&&(h.ult.left-=dt)<=0)releaseUlt();
 if(h.spirit&&(h.spirit.left<=0||h.spirit.returning))recall();
 if(h.queue){
  h.queue.ttl-=dt;
  if(h.queue.ttl<=0)h.queue=null;
  else if(!h.lock&&!h.travel){let k=h.queue.key;h.queue=null;cast(k)}
 }
 for(const arr of [floaters,trails])for(const item of arr)item.life-=dt;
 floaters=floaters.filter(p=>p.life>0);trails=trails.filter(p=>p.life>0);
 for(const o of (boss?[boss]:foes))o.air=Math.max(0,(o.air||0)-dt);
 syncKeys()
}
function moveHero(dt){
 const h=hero,prev=h.base;
 if(h.travel){
  const m=h.travel;
  m.left=Math.max(0,m.left-dt);
  h.to=h.base=h.x=m.to+(m.start-m.to)*(m.left/m.d)**2;
  if(!m.left){h.travel=null;h.face=direction();h.anim=0}
 }else if(h.dash>0){
  const k=1-Math.pow(h.dash/.32,3);
  h.x=h.base=h.to=h.startX+(h.dest-h.startX)*k;h.moving=true
 }else if(!h.ult){
  h.base=clamp(prev+axis*dt*(h.spirit?630:495),245,1350);
  h.moving=Math.abs(prev-h.base)>.01;
  h.steps+=Math.abs(h.base-prev)*.035;
  if(!h.anim)h.face=direction();
  if(h.moving&&h.anim)h.to=clamp(h.to+h.base-prev,220,1420);
  h.x+=((h.anim?h.to:h.base)-h.x)*Math.min(1,dt*(h.anim?21:16))
 }
 viewX=Math.min(480,Math.max(0,h.x-850))
}
function advanceEnemy(o,dt){
 o.hit-=dt;
 if(!o.hp){o.dead=Math.max(0,o.dead-dt);return}
 if(o.air>0)return;
 const dx=o.x-hero.base,sign=Math.sign(dx)||1;
 const rank=foes.filter(p=>p.hp>0&&p.flying===o.flying&&p.seed<o.seed&&(p.x-hero.base)*sign>0).length;
 const dist=179+rank*206+(o.flying?111:0);
 if(Math.abs(dx)>dist)o.x-=sign*Math.min(Math.abs(dx)-dist,dt*(o.flying?360:322));
 else if(Math.abs(dx)<dist-24)o.x=clamp(o.x+sign*dt*205,165,1530);
 else if(!rank&&(o.timer-=dt)<0){hurt(o.x);o.timer=1.55;o.x=clamp(o.x+sign*95,145,1650)}
}
function hurt(){
 const h=hero;
 if(h.safe>0||h.iframes>0||transition)return;
 const amount=boss?23:15,absorb=Math.min(h.shield,amount);
 if(absorb){h.shield-=absorb;burst(h.x+75,525,17,'#79f5ff');ring();if(!h.shield)h.guard=0}
 h.hp-=amount-absorb;h.iframes=.66;
 if(amount>absorb){shake=9;burst(h.x,535,13,'#ff8c75');fx(125,32,.32,.23)}
 if(h.hp<=0){h.hp=50;h.iframes=2;flash=.22}
}
function syncKeys(){
 const h=hero;
 for(const key of ['q','w','e','r']){
  const btn=$(key),label=$(key+'Cd'),active=(key==='e'&&h.spirit)||(key==='r'&&h.ult);
  let value=active?(key==='e'?Math.max(0,h.spirit.left).toFixed(1):'斩'):h[key]>0?(h[key]>=1?Math.ceil(h[key]):Math.max(.1,h[key]).toFixed(1)):'';
  if(label.textContent!==value)label.textContent=value;
  btn.classList.toggle('on',!!active);
  btn.classList.toggle('spent',!active&&!!h[key]);
  btn.classList.toggle('full',key==='q'&&h.charge===2);
  const p=active?(key==='e'?h.spirit.left/5:h.ult.left/.96):1-h[key]/limits[key];
  btn.style.setProperty('--sweep',Math.round(clamp(p)*360)+'deg')
 }
 $('e').setAttribute('aria-label',h.spirit?'E 回到本体':'E 破障之锋');
 $('q').setAttribute('aria-label',h.charge===2?'Q 旋风击飞':'Q 错玉切');
 $('q').dataset.stack=String(h.charge)
}

function dodge(){
 if(mode!=='play'||hero.travel||hero.ult||chain||hero.dashCD>0||transition)return;
 const h=hero;
 h.dashCD=cfg.dodgeCooldown;h.dash=.32;h.safe=.68;
 h.anim=0;h.cool=.26;h.startX=h.x;
 h.dest=clamp(h.base+(axis?Math.sign(axis):-h.face)*195,245,1350);
 if(Math.abs(h.dest-h.startX)<70)h.dest=h.base<535?h.base+163:h.base-163;
 h.to=h.dest;
 sample('slice',.51,1.5);fx(1700,240,.28,.2,0,true);
 burst(h.startX,648,11,'#c6ecff',285);
 stage.classList.remove('warn')
}
function dashTrail(h,y){
 const p=clamp(1-h.dash/.32);
 for(let i=3;i>0;i--){
  const u=clamp(p-i*.061);
  pic('run',h.startX+(h.dest-h.startX)*(1-(1-u)**3)-18,y-45*Math.sin(u*Math.PI),263,.34/i)
 }
 C.save();C.globalAlpha=.8*(1-p);
 for(let i=0;i<4;i++){
  const v=y-19-i*33;
  const tail=h.startX+(i%2)*50;
  poly(i%2?'#92c5ff':'#fff1c5',tail,v,h.x+37,v-9,h.x+9,v-2)
 }
 C.restore()
}
function dashUI(){
 const label=hero.dashCD>0?String(Math.ceil(hero.dashCD)):'';
 if($('dashCd').textContent!==label)$('dashCd').textContent=label;
 stage.classList.toggle('warn',!!boss&&!boss.air&&boss.timer<.71&&!label&&!chain)
}
const dashKey=$('dash');
if('PointerEvent' in window){
 dashKey.onpointerdown=e=>{if(e.button===0){e.preventDefault();dodge()}}
}else{
 dashKey.addEventListener('touchstart',e=>{e.preventDefault();dodge()},{passive:false});
 dashKey.onmousedown=dodge
}
dashKey.onclick=e=>{if(e.detail===0)dodge()}

function next(){hero.queue=null;if(hero.spirit)recall();transition=.85;fx(240,500,.45,.1);hero.guard=0}
function tick(dt){
 if(mode!=='play')return;
 elapsed+=dt;
 if(chain){comboTick(dt);return}
 if(hero.spirit)hero.spirit.left=Math.max(0,hero.spirit.left-dt);
 if(boss&&(boss.hp<=boss.max/3||t>=cfg.limits[2]||elapsed>40)&&!hero.ult&&!hero.travel&&!hero.dash&&!boss.air){
  if(hero.spirit)recall();else if(hitstop<=0){armCombo();return}
 }
 if(!boss&&elapsed>28&&!transition&&!hero.ult&&!hero.travel&&!hero.dash){sweepWave();return}
 if(hitstop>0){hitstop-=dt;return}
 t+=dt;shake=Math.max(0,shake-50*dt);flash=Math.max(0,flash-dt*1.5);
 if(transition){transition-=dt;if(transition<=0){wave(round+1);return}}
 for(let k of ['iframes','guard','cd','cool','anim','dash','safe','dashCD'])hero[k]=Math.max(0,hero[k]-dt);
 updateSkills(dt);moveHero(dt);
 if(!boss){
 const list=cfg.waves[round];
 if(!transition&&spawn<list.length&&(t>=list[spawn]||(spawn&&hero.base>570&&!foes.length))){
  let flying=(spawn+round)%2===1,max=round?184:152;
  foes.push({x:spawn===0?1010:Math.min(1510,hero.base+810),y:flying?452:544,max,hp:max,flying,hit:0,timer:1.12,dead:0,seed:spawn++})
 }
 for(const o of foes)advanceEnemy(o,dt);
  foes=foes.filter(o=>o.hp>0||o.dead>0);
 if(spawn===list.length&&!foes.length&&!transition&&!hero.ult&&!hero.travel)next()
 }else{
 boss.hit-=dt;boss.recovery+=dt;
 if(!boss.air){
 if(boss.timer>1.06&&boss.timer-dt<=1.06){sample('swell',.36,1.85);fx(126,369,.95,.072);fx(320,1920,1,.25,.04,true)}
 boss.timer-=dt;
 if(boss.timer<=0){
  const swipe=boss.pattern===0;
  if(hero.safe>0){
   burst(hero.x,525,16,'#aef6ff',360);sample('steel',.24,1.65)
  }else if(hero.base>=(swipe?452:315)&&hero.base<=1250)hurt();
  burst(swipe?788:660,667,25,'#ff9d69');boss.recovery=0;boss.timer=2.65;
  fx(650,64,.42,.37,0,true);sample('bass',.61,swipe?.9:.72);shake=10
 }
 if(boss.recovery>=.55&&boss.recovery-dt<.55)boss.pattern=1-boss.pattern;
 }
 }
 if(!transition){
 if(!boss&&t>=cfg.limits[round]&&!hero.ult&&!hero.travel&&!hero.dash){sweepWave()}
 else if(held)attack()
 }
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=820*dt;p.l-=dt}
 particles=particles.filter(p=>p.l>0);for(let s of cuts)s.l-=dt;cuts=cuts.filter(s=>s.l>0);
 dashUI()
}
// 所有战斗坐标基于 1600 × 800 的横屏画布
const C=ctx;
function pic(n,x,y,h,alpha=1,wide=1){
 const a=art[n],w=h*a.width/a.height*wide;C.save();C.globalAlpha*=alpha;C.drawImage(a,x-w/2,y-h,w,h);C.restore()
}
function poly(color,...coords){C.beginPath();for(let i=0;i<coords.length;i+=2)C.lineTo(coords[i],coords[i+1]);C.closePath();C.fillStyle=color;C.fill()}
function oval(x,y,w,h,col){C.fillStyle=col;C.beginPath();C.ellipse(x,y,w,h,0,0,Math.PI*2);C.fill()}
function glow(x,y,r,color){let g=C.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');oval(x,y,r,r,g)}
const hudText={"闪避！":{"w":2371,"h":942,"d":"M108 0 100 7C136 43 178 104 192 157C294 219 371 25 108 0ZM150 145 0 130V942H19C63 942 108 918 108 906V176C139 173 148 161 150 145ZM718 87H334L343 115H728V797C728 812 723 819 705 819C682 819 568 812 568 812V826C621 835 645 847 663 864C679 880 685 907 688 942C819 929 836 885 836 810V133C856 129 871 120 878 112L768 28ZM486 229C510 226 519 216 521 203L357 190C353 356 349 566 117 748L127 760C297 681 384 583 430 484C496 557 566 645 600 720C718 789 780 570 447 443C474 368 481 294 486 229ZM1677 14 1667 19C1687 48 1705 96 1705 138C1783 208 1887 58 1677 14ZM1640 200 1628 204C1641 244 1653 305 1649 354C1709 424 1809 299 1640 200ZM1856 93 1810 159H1586L1594 188H1915C1929 188 1938 183 1941 172C1910 139 1856 93 1856 93ZM1059 35 1049 40C1085 92 1125 168 1136 232C1233 306 1322 113 1059 35ZM1865 489 1817 557H1802V415H1931C1945 415 1955 410 1957 399C1925 366 1869 320 1869 320L1820 386H1786C1821 340 1856 287 1878 248C1901 248 1912 240 1916 228L1792 193C1786 249 1773 327 1761 386H1565L1573 415H1699V557H1589L1597 586H1699V783H1717C1770 783 1802 762 1802 757V586H1926C1940 586 1950 581 1952 570C1921 536 1865 489 1865 489ZM1391 281 1392 208V108H1471V281ZM1425 762V710H1481V769H1496C1526 769 1573 750 1574 743V480C1590 477 1602 470 1607 464L1516 394L1472 441H1429L1379 420C1384 382 1388 344 1390 309H1471V342H1487C1518 342 1565 324 1566 318V122C1585 118 1598 111 1604 104L1507 31L1461 80H1408L1296 38V209C1296 362 1295 555 1238 715L1250 724C1289 680 1317 630 1338 577V790H1350C1388 790 1425 771 1425 762ZM1481 682H1425V469H1481ZM1121 751C1085 775 1039 807 1005 826L1080 933C1088 928 1091 920 1089 912C1114 862 1153 801 1171 769C1180 753 1191 751 1206 768C1291 876 1383 918 1588 918C1686 918 1797 918 1875 918C1881 875 1905 838 1948 829V816C1832 823 1737 823 1623 823C1416 823 1301 806 1219 736V417C1247 412 1262 405 1270 396L1158 305L1106 374H1012L1018 403H1121ZM2294 859C2338 859 2371 825 2371 784C2371 743 2338 708 2294 708C2250 708 2217 743 2217 784C2217 825 2250 859 2294 859ZM2279 614H2309L2329 455C2359 290 2367 213 2367 161C2367 105 2335 77 2294 77C2253 77 2221 105 2221 161C2221 213 2230 289 2260 455Z"},"左右移动  ·  按住挥刀":{"w":10522,"h":966,"d":"M442 265Q394 412 353 497Q362 499 386 499L711 499L761 441Q771 428 778 428Q788 428 839 468Q889 508 889 521Q889 534 868 534L605 534L605 840L785 840L835 779Q847 764 856 764Q864 764 915 804Q965 844 965 860Q965 875 939 875L182 875Q156 875 139 880L128 835Q149 840 178 840L508 840L508 534L396 534Q370 534 353 539L344 516Q299 606 233 685Q166 763 23 881L6 853Q243 628 348 265L109 265Q88 265 66 271L49 224Q70 229 99 229L358 229Q386 122 400 9Q435 18 477 34Q518 50 530 57Q542 64 542 70Q542 76 523 83Q504 90 499 99Q493 108 482 141L454 229L758 229L805 164Q814 152 823 152Q831 152 886 193Q941 234 941 250Q941 265 919 265ZM1415 261L1162 261Q1137 261 1119 266L1102 223Q1123 228 1152 228L1427 228Q1468 102 1481 19Q1575 54 1597 66Q1618 78 1618 84Q1618 90 1601 94Q1584 98 1580 104Q1575 110 1569 126L1529 228L1828 228L1873 167Q1881 156 1892 156Q1902 156 1950 197Q1997 237 1997 249Q1997 261 1968 261L1514 261Q1467 393 1412 485Q1424 489 1435 495L1756 495L1786 459Q1795 449 1801 449Q1807 449 1854 480Q1900 510 1900 521Q1900 533 1863 548L1863 811Q1863 844 1865 868Q1866 891 1866 897Q1866 903 1864 907Q1862 911 1843 921Q1824 931 1800 939Q1776 946 1772 946Q1767 946 1767 928L1767 834L1432 834L1432 893Q1432 903 1429 908Q1426 912 1410 922Q1393 932 1370 941Q1347 950 1341 950Q1335 950 1336 933Q1341 875 1341 806L1341 587Q1245 709 1065 834L1050 816Q1201 685 1284 562Q1366 438 1415 261ZM1767 802L1767 530L1432 530L1432 802ZM2315 177Q2204 193 2146 194L2146 171Q2220 158 2321 123Q2422 87 2494 49Q2563 127 2563 143Q2563 149 2556 149Q2549 149 2539 145Q2529 141 2515 141Q2500 141 2465 150Q2429 159 2397 164L2397 303L2421 303L2448 262Q2455 251 2462 251Q2475 251 2546 311Q2613 235 2650 174Q2687 113 2720 20Q2759 38 2788 53Q2817 68 2821 72Q2825 75 2825 78Q2825 86 2807 89Q2788 91 2777 108Q2754 145 2734 172L2905 172L2933 139Q2941 130 2950 130Q2959 130 3001 163Q3043 195 3043 204Q3043 212 3025 212Q3006 212 2987 235Q2886 363 2804 417Q2821 427 2848 445Q2875 462 2875 466Q2875 472 2858 474Q2841 476 2834 485Q2827 494 2783 539L2940 539L2964 508Q2970 500 2977 500Q2983 500 3011 519Q3038 537 3059 555Q3079 573 3079 579Q3079 591 3053 593Q3021 595 3005 621Q2901 781 2769 853Q2637 924 2420 948L2420 928Q2647 866 2750 793Q2853 719 2940 570L2750 570Q2734 585 2702 611Q2752 627 2778 646Q2804 664 2804 687Q2804 710 2788 731Q2771 752 2754 752Q2737 752 2731 726Q2719 676 2680 627Q2613 677 2481 738L2471 720Q2652 598 2766 442Q2683 490 2523 537Q2526 548 2526 567Q2526 586 2514 604Q2502 622 2487 622Q2472 622 2464 598Q2446 545 2397 489L2397 910Q2397 921 2389 927Q2381 932 2355 942Q2329 951 2320 951Q2311 951 2311 943L2313 896Q2315 848 2315 806L2315 538Q2265 650 2127 787L2114 776Q2262 562 2315 344L2315 335L2203 335Q2177 335 2160 340L2143 298Q2164 303 2193 303L2315 303ZM2525 335L2397 335L2397 455Q2493 488 2513 518Q2683 442 2759 379Q2835 315 2903 203L2710 203Q2695 221 2680 236Q2733 245 2762 264Q2791 283 2791 305Q2791 326 2773 344Q2755 362 2739 362Q2722 362 2715 337Q2704 299 2660 258Q2606 311 2513 376L2501 361Q2517 343 2525 335ZM3840 327Q3823 555 3757 689Q3691 822 3516 957L3503 938Q3656 780 3700 647Q3744 513 3755 327L3684 327Q3657 327 3642 334L3624 287Q3645 292 3674 292L3757 292Q3764 189 3764 37Q3897 71 3897 87Q3897 94 3875 106Q3852 118 3852 139L3843 292L3953 292L3983 251Q3990 242 3997 242Q4004 242 4035 262L4080 292Q4096 303 4096 311Q4096 319 4052 342Q4052 403 4045 547Q4038 691 4031 750Q4024 808 4001 843Q3978 878 3930 903Q3882 927 3870 927Q3858 927 3854 908Q3845 865 3816 842Q3786 819 3733 802L3738 779Q3835 799 3874 799Q3912 799 3926 771Q3939 742 3949 628Q3959 514 3961 327ZM3474 150L3513 93Q3520 83 3528 83Q3535 83 3559 104L3603 144Q3625 162 3625 172Q3625 181 3606 181L3311 181Q3284 181 3269 188L3251 145Q3272 150 3301 150ZM3532 723Q3388 753 3339 768Q3289 782 3270 796Q3263 801 3258 801Q3252 801 3241 781Q3230 760 3209 711Q3241 702 3259 682Q3277 662 3319 578Q3361 494 3387 413L3248 413Q3221 413 3206 420L3188 372Q3209 377 3238 377L3523 377L3560 323Q3569 311 3579 311Q3589 311 3601 320Q3612 328 3633 349Q3654 370 3665 383Q3675 396 3675 405Q3675 413 3657 413L3443 413Q3501 434 3501 446Q3501 459 3484 460Q3469 461 3462 474Q3386 594 3305 706L3519 688Q3498 636 3457 587L3469 569Q3562 628 3594 665Q3626 701 3626 734Q3626 766 3607 792Q3588 818 3567 818Q3546 818 3544 787Q3541 755 3532 723ZM5291 409Q5324 409 5348 433Q5372 457 5372 490Q5372 523 5348 547Q5324 571 5291 571Q5258 571 5234 547Q5210 523 5210 490Q5210 457 5234 433Q5258 409 5291 409ZM6634 292L6545 292Q6520 292 6502 297L6485 255Q6506 260 6535 260L6634 260L6634 156Q6634 98 6632 48Q6713 69 6734 79Q6754 88 6754 95Q6754 107 6715 125L6715 260L6743 260L6770 217Q6777 206 6784 206Q6790 206 6813 228Q6836 249 6849 270Q6886 225 6895 152L6920 150Q6922 165 6924 193L7067 193Q7063 188 7062 182Q7049 133 7033 105Q7016 77 6978 47L6985 29Q7051 47 7098 70Q7144 93 7144 128Q7144 170 7111 193L7253 193L7276 155Q7282 145 7291 145Q7300 145 7312 155Q7323 164 7351 189Q7379 213 7386 221Q7392 228 7392 235Q7392 250 7366 251Q7316 253 7237 350L7221 336Q7248 266 7256 223L6925 223Q6928 299 6901 328Q6874 357 6841 357Q6825 357 6812 350Q6798 342 6798 331Q6798 319 6812 308Q6825 296 6829 292L6715 292L6715 446L6845 398L6850 410L6715 497L6715 836Q6715 870 6705 886Q6695 901 6659 922Q6622 942 6611 942Q6600 942 6595 926Q6586 897 6566 880Q6546 862 6486 837L6492 820Q6569 835 6592 835Q6615 835 6625 829Q6634 823 6634 799L6634 546Q6579 582 6548 616Q6541 624 6533 624Q6525 624 6520 612Q6514 600 6475 528Q6548 507 6634 475ZM7158 738Q7281 775 7318 808Q7355 841 7355 886Q7355 907 7348 922Q7340 936 7330 936Q7320 936 7314 933Q7307 929 7295 918Q7209 838 7114 788Q6986 914 6757 946L6753 931Q6858 891 6924 853Q6990 814 7046 757Q6971 725 6866 701Q6918 589 6948 505L6827 505Q6800 505 6785 512L6768 469Q6777 472 6817 472L6959 472Q6988 385 7014 272Q7050 283 7082 296Q7114 308 7118 312Q7122 315 7122 319Q7122 328 7110 331Q7097 333 7092 340Q7086 347 7070 394Q7053 440 7040 472L7270 472L7310 419Q7318 409 7327 409Q7335 409 7352 424Q7369 438 7394 465Q7418 491 7418 498Q7418 505 7396 505L7251 505Q7223 645 7158 738ZM7027 505Q6996 585 6948 681Q7045 705 7082 716Q7136 646 7166 505ZM7992 6Q8073 42 8114 81Q8154 119 8154 151Q8154 183 8130 205Q8106 226 8085 226Q8077 226 8074 222Q8071 217 8066 200Q8049 136 8029 96Q8009 56 7983 20ZM7679 397Q7610 502 7521 606L7505 595Q7671 341 7750 18Q7839 55 7860 67Q7880 79 7880 86Q7880 93 7864 97Q7847 100 7837 115Q7826 130 7794 195Q7762 259 7731 311Q7785 329 7785 338Q7785 346 7764 359L7764 916Q7764 925 7760 930Q7755 935 7723 948Q7691 960 7680 960Q7675 960 7675 949L7678 855Q7679 811 7679 772ZM8041 274L7862 274Q7837 274 7824 280L7808 237Q7827 242 7853 242L8259 242L8305 175Q8312 164 8322 164Q8332 164 8360 188L8409 232Q8430 251 8430 263Q8430 274 8414 274L8139 274L8139 521L8236 521L8281 454Q8289 442 8296 442Q8306 442 8354 486Q8402 530 8402 540Q8402 550 8384 550L8139 550L8139 843L8285 843L8339 772Q8347 761 8355 761Q8362 761 8409 807Q8455 853 8455 862Q8455 870 8434 870L7849 870Q7824 870 7811 876L7795 838Q7814 843 7840 843L8041 843L8041 550L7876 550Q7851 550 7838 556L7822 516Q7841 521 7867 521L8041 521ZM8731 295L8651 295Q8626 295 8608 300L8591 261Q8612 266 8641 266L8731 266L8731 139Q8731 81 8729 31Q8855 66 8855 82Q8855 91 8812 111L8812 266L8828 266L8856 226Q8862 218 8869 218Q8875 218 8881 223Q8887 228 8906 247Q8925 266 8934 277Q8942 287 8942 291Q8942 295 8929 295L8812 295L8812 458L8935 414L8942 430L8812 506L8812 843Q8812 891 8765 921Q8717 951 8701 951Q8693 951 8691 935Q8687 903 8664 882Q8640 861 8573 838L8579 820Q8659 838 8685 838Q8711 838 8721 833Q8731 827 8731 806L8731 554Q8655 598 8639 611Q8622 623 8618 623Q8614 623 8612 621Q8610 618 8596 594Q8582 569 8568 538Q8656 514 8731 487ZM9056 122L9372 122L9396 82Q9405 66 9416 66Q9422 66 9442 79Q9461 92 9487 114Q9512 135 9519 144Q9526 153 9526 158Q9526 163 9522 166Q9517 168 9509 168L9493 167Q9462 167 9430 188Q9398 208 9335 269L9319 259Q9361 185 9375 150L9057 150Q9057 204 9035 239Q9012 274 8980 274Q8963 274 8945 264Q8927 254 8927 243Q8927 232 8943 218Q9019 151 9027 61L9044 61Q9053 90 9056 122ZM9060 352L8995 352Q8961 352 8945 358L8927 319Q8948 324 8977 324L9075 324Q9108 263 9141 178Q9174 190 9201 206Q9228 221 9233 226Q9238 231 9238 237Q9238 243 9223 246Q9207 248 9198 263L9161 324L9331 324L9362 276Q9368 266 9378 266Q9387 266 9432 302Q9476 337 9476 345Q9476 352 9459 352L9144 352L9036 522L9162 522L9162 469Q9162 425 9159 384Q9235 397 9256 404Q9277 410 9277 415Q9277 424 9242 440L9242 522L9330 522L9367 468Q9372 460 9379 460Q9389 460 9430 499Q9470 537 9470 543Q9470 549 9455 549L9242 549L9242 694L9365 694L9410 641Q9416 634 9422 634Q9432 634 9474 672Q9516 709 9516 716Q9516 723 9503 723L9242 723L9242 802L9244 917Q9244 928 9237 934Q9229 940 9203 950Q9177 959 9166 959Q9159 959 9159 941L9161 903Q9162 864 9162 815L9162 723L8923 723Q8896 723 8881 730L8865 690Q8888 694 8913 694L9162 694L9162 549L9031 549L9008 576Q8999 586 8991 586Q8976 586 8925 521Q8962 512 8990 475Q9017 437 9060 352ZM10105 171Q10081 542 9996 684Q9910 825 9663 921L9655 900Q9852 793 9923 646Q9993 498 10004 171L9779 171Q9753 171 9741 179L9725 127Q9746 134 9770 134L10357 134L10389 95Q10400 82 10407 82Q10414 82 10444 101Q10474 120 10495 135Q10516 149 10516 155Q10516 168 10466 191Q10456 443 10445 589Q10433 735 10423 790Q10412 845 10388 872Q10364 899 10322 915Q10280 931 10270 931Q10260 931 10254 911Q10244 876 10218 858Q10192 840 10108 812L10109 794Q10222 815 10259 815Q10296 815 10310 806Q10323 797 10331 771Q10339 744 10350 645Q10361 546 10368 412Q10375 278 10373 171Z"},"小心斩击":{"w":4127,"h":963,"d":"M451 20Q527 31 564 43Q600 55 600 62Q600 72 550 95L550 811Q550 865 537 888Q523 910 482 930Q441 950 427 950Q412 950 410 930Q405 887 371 862Q336 837 264 817L267 797Q385 815 414 815Q442 815 449 807Q455 799 455 778L455 130Q455 64 451 20ZM237 286Q258 291 308 312Q357 332 357 341Q357 349 345 354Q332 358 323 371Q313 383 291 427Q226 556 164 639Q102 722 19 800L6 784Q146 594 237 286ZM627 326Q768 418 845 493Q922 567 922 631Q922 664 906 696Q890 727 871 727Q852 727 841 711Q829 694 811 641Q792 588 745 516Q697 443 612 342ZM1496 18Q1690 138 1690 216Q1690 249 1672 278Q1654 307 1633 307Q1621 307 1609 295Q1596 282 1593 265Q1582 204 1554 152Q1526 99 1482 38ZM1789 582Q1792 661 1799 702Q1806 742 1819 760Q1831 777 1855 790Q1872 799 1872 806Q1872 813 1854 843Q1836 872 1814 884Q1791 895 1758 898Q1724 901 1606 901Q1487 901 1447 898Q1407 895 1382 886Q1357 877 1351 858Q1344 839 1344 791L1344 309Q1344 268 1341 227Q1389 238 1432 254Q1475 270 1475 281Q1475 291 1432 303L1432 759Q1432 788 1438 797Q1443 806 1451 808Q1459 810 1503 813Q1547 815 1596 815Q1709 815 1727 795Q1745 774 1764 582ZM1799 374Q2011 502 2011 594Q2011 625 1989 658Q1967 691 1948 691Q1919 691 1911 644Q1885 501 1784 393ZM1227 416Q1242 496 1242 553Q1242 645 1205 686Q1168 726 1131 726Q1110 726 1093 711Q1076 695 1076 679Q1076 663 1100 641Q1158 587 1177 537Q1196 486 1203 416ZM2247 242L2188 242Q2154 242 2138 248L2120 206Q2141 211 2170 211L2257 211Q2303 70 2312 13Q2378 35 2401 45Q2424 55 2424 61Q2424 66 2413 73Q2383 90 2378 105L2342 211L2448 211L2486 158Q2497 143 2507 143Q2516 143 2556 183Q2595 222 2595 232Q2595 242 2580 242L2331 242L2255 459L2347 459L2347 393Q2347 350 2344 309Q2394 319 2423 328Q2451 337 2458 340Q2464 343 2464 347Q2464 355 2427 373L2427 459L2467 459L2504 406Q2512 395 2520 395Q2527 395 2564 432Q2600 469 2600 479Q2600 488 2589 488L2427 488L2427 627L2596 600L2603 621L2427 673L2427 906Q2427 919 2420 925Q2412 930 2386 939Q2359 948 2352 948Q2344 948 2344 943Q2344 937 2346 906Q2347 874 2347 804L2347 697Q2203 739 2188 747Q2172 755 2168 755Q2164 755 2159 749Q2154 742 2113 669Q2201 661 2347 640L2347 488L2259 488L2242 509Q2236 516 2231 516Q2218 516 2140 457Q2179 438 2190 414Q2200 390 2247 242ZM2715 160Q2827 125 2943 49Q2986 90 3006 114Q3026 138 3026 142Q3026 146 3019 146L2996 143Q2978 143 2891 163Q2804 182 2714 189Q2715 307 2714 388L2916 388L2953 332Q2963 317 2972 317Q2981 317 3000 332Q3019 347 3040 365Q3060 383 3069 394Q3078 404 3078 410Q3078 421 3055 421L2902 421L2902 813Q2902 862 2903 881L2904 918Q2904 925 2894 932Q2884 938 2861 948Q2838 957 2830 957Q2821 957 2821 944L2821 421L2713 421Q2709 586 2702 645Q2694 704 2671 754Q2648 803 2603 850Q2557 896 2477 954L2463 937Q2537 859 2571 801Q2605 743 2618 671Q2630 599 2630 458Q2630 317 2621 119Q2669 136 2715 160ZM3892 827L3892 620Q3892 570 3890 531Q4007 557 4007 571Q4007 578 3982 590L3982 800L3983 900Q3983 913 3979 918Q3974 923 3946 934Q3918 944 3907 944Q3896 944 3894 941Q3892 937 3892 927L3892 859L3420 859Q3394 896 3384 896Q3372 896 3292 835Q3314 824 3324 812Q3334 800 3334 782L3334 620Q3334 570 3332 531Q3375 538 3411 551Q3447 563 3447 571Q3447 578 3418 586L3418 827L3616 827L3616 453L3271 453Q3244 453 3229 460L3211 419Q3232 424 3261 424L3616 424L3616 237L3367 237Q3340 237 3325 244L3307 203Q3328 208 3357 208L3616 208L3616 111Q3616 51 3612 6Q3658 14 3689 22Q3720 30 3731 35Q3742 39 3742 46Q3742 52 3704 71L3704 208L3878 208L3911 157Q3921 141 3932 141Q3942 141 3990 183Q4037 225 4037 231Q4037 237 4024 237L3704 237L3704 424L3952 424L4000 365Q4007 357 4012 357Q4023 357 4072 398Q4121 438 4121 446Q4121 453 4106 453L3704 453L3704 827Z"},"剑气护身":{"w":4137,"h":969,"d":"M180 369Q130 420 18 499L6 484Q123 378 193 274Q263 170 311 27Q411 71 411 84Q411 93 391 98Q380 101 361 130Q462 171 511 197Q560 223 577 244Q593 264 593 291Q593 317 586 333Q578 349 567 349Q555 349 546 341Q536 333 509 299Q482 265 452 236Q421 207 348 151Q259 289 191 358Q200 360 224 360L402 360L435 309Q441 301 447 301Q458 301 496 336Q533 370 533 381Q533 391 516 391L234 391Q207 391 192 398ZM823 31Q877 45 905 55Q933 64 939 68Q944 72 944 76Q944 87 911 111L911 832Q911 872 895 891Q878 909 841 925Q804 940 792 940Q780 940 779 925Q777 894 756 873Q735 852 671 824L675 806Q768 825 791 825Q814 825 820 819Q825 812 825 797L825 120Q825 70 823 31ZM652 168Q690 181 721 194Q752 206 760 211Q767 216 767 221Q767 233 734 246L734 569L736 650Q736 660 733 664Q729 667 711 678Q693 688 676 694Q659 700 655 700Q651 700 651 690L653 634Q654 609 654 569L654 248Q654 203 652 168ZM285 424Q385 561 385 622Q385 659 372 686Q358 713 338 713Q327 713 324 708Q320 702 320 687Q320 606 307 548Q294 490 270 432ZM358 788Q430 635 472 434Q583 457 583 473Q583 483 560 486Q556 486 540 524Q512 591 484 644Q455 697 403 783L614 761L618 780L352 843Q279 860 220 880Q160 899 147 907Q134 914 130 914Q125 914 122 911Q119 907 105 876Q91 844 80 811Q128 811 358 788ZM160 450Q224 539 245 585Q266 630 266 664Q266 697 247 726Q228 755 210 755Q197 755 192 748Q187 741 187 723Q187 631 180 583Q173 534 145 459ZM1354 187Q1234 405 1091 518L1079 506Q1149 426 1215 289Q1280 152 1317 6Q1358 24 1395 43Q1432 61 1437 66Q1442 71 1442 75Q1442 85 1422 88Q1401 91 1395 105Q1389 119 1365 167Q1373 168 1394 168L1818 168L1859 107Q1867 95 1875 95Q1883 95 1903 111Q1923 126 1946 146Q1968 165 1976 174Q1984 182 1984 188Q1984 199 1966 199L1404 199Q1377 199 1362 206ZM1374 333Q1347 333 1332 340L1314 299Q1335 304 1364 304L1750 304L1797 244Q1805 233 1814 233Q1822 233 1840 251Q1858 269 1884 292Q1909 315 1909 324Q1909 333 1888 333ZM1978 622Q1975 685 1975 739Q1975 792 1984 828Q1992 864 2014 909Q2021 922 2021 931Q2021 950 1990 950Q1941 950 1855 912Q1768 873 1721 785Q1673 696 1669 466L1272 466Q1247 466 1231 473L1213 432Q1234 437 1263 437L1660 437L1682 402Q1691 388 1701 388Q1710 388 1756 413Q1801 437 1801 449Q1801 464 1756 470Q1753 507 1753 540Q1753 646 1778 710Q1803 774 1841 801Q1879 827 1901 827Q1910 827 1915 819Q1920 811 1930 774Q1939 736 1958 622ZM2712 9Q2783 36 2819 63Q2855 89 2855 120Q2855 150 2831 174Q2807 197 2788 197Q2769 197 2763 160Q2756 116 2745 92Q2734 67 2700 25ZM2333 277L2238 277Q2213 277 2195 282L2178 244Q2199 249 2228 249L2333 249L2333 138Q2333 80 2331 30Q2410 50 2428 57Q2445 64 2445 71Q2445 78 2417 96L2417 249L2428 249L2463 200Q2472 188 2479 188Q2486 188 2501 203L2536 240Q2556 261 2556 269Q2556 277 2537 277L2417 277L2417 441L2546 393L2553 413L2417 494L2417 835Q2417 865 2406 882Q2395 899 2362 919Q2328 938 2319 938Q2309 938 2305 920Q2296 881 2270 865Q2244 849 2194 833L2198 812Q2276 827 2297 827Q2317 827 2325 823Q2333 818 2333 799L2333 546Q2280 581 2251 611Q2245 617 2239 617Q2233 617 2227 612Q2221 607 2171 524Q2262 499 2333 472ZM2669 202L2940 202L2960 168Q2969 153 2977 153Q2984 153 3030 179Q3075 204 3075 215Q3075 226 3039 247L3039 453Q3039 477 3040 496L3042 527Q3042 536 3034 543Q3026 550 3000 560Q2973 570 2959 570Q2950 570 2950 557L2950 484L2653 484Q2649 676 2602 773Q2555 869 2437 957L2424 942Q2524 824 2547 727Q2569 630 2569 393Q2569 283 2565 156Q2630 178 2669 202ZM2950 455L2950 234L2653 234Q2655 272 2655 330Q2655 388 2653 455ZM3419 595L3419 199Q3419 149 3417 110Q3474 128 3522 163L3591 163Q3618 72 3622 7Q3653 15 3693 29Q3733 42 3738 47Q3743 51 3743 55Q3743 63 3730 65Q3703 68 3679 93Q3654 118 3625 163L3827 163L3853 122Q3860 110 3867 110Q3873 110 3919 142Q3965 173 3965 181Q3965 190 3917 212L3917 491Q3993 416 4034 345Q4065 366 4091 388Q4117 409 4124 417Q4131 424 4131 431Q4131 437 4120 437L4105 436Q4092 436 4080 445Q4067 454 4047 474Q3986 535 3917 588L3917 814Q3917 861 3913 883Q3908 905 3893 920Q3878 934 3844 949Q3809 963 3802 963Q3794 963 3791 950Q3785 924 3776 911Q3766 897 3741 883Q3715 868 3658 843L3664 821Q3763 845 3788 845Q3812 845 3821 840Q3829 834 3829 812L3829 651Q3573 818 3225 908L3219 889Q3538 767 3746 627L3299 627Q3272 627 3257 634L3238 590Q3259 595 3288 595ZM3505 193L3505 304L3829 304L3829 193ZM3505 333L3505 452L3829 452L3829 333ZM3505 481L3505 595L3791 595L3829 567L3829 481Z"},"连点三次挥刀":{"w":6164,"h":961,"d":"M453 226L364 226Q330 226 314 232L296 193Q317 198 346 198L464 198Q498 112 523 15Q545 24 586 44Q626 64 632 70Q638 75 638 80Q638 92 619 94Q600 96 592 104Q584 111 576 132Q568 153 549 198L759 198L800 135Q810 119 820 119Q830 119 872 164Q913 208 913 219Q913 226 892 226L536 226Q488 332 432 429L563 429L563 355Q563 312 560 271Q682 301 682 316Q682 325 646 337L646 429L728 429L769 374Q778 363 783 363Q793 363 830 402Q867 440 867 448Q867 456 849 456L646 456L646 606L785 606L831 549Q842 535 851 535Q860 535 901 576Q941 616 941 626Q941 636 920 636L646 636L646 682L648 782Q648 799 644 804Q639 808 609 820Q578 831 566 831Q560 831 560 821L562 764Q563 729 563 687L563 636L350 636Q316 636 300 642L282 601Q303 606 332 606L563 606L563 456L432 456L412 483Q405 492 399 492Q390 492 322 434Q351 415 362 404Q373 393 403 335Q433 276 453 226ZM99 55Q174 84 218 112Q261 139 261 173Q261 207 246 237Q230 266 211 266Q201 266 195 260Q188 253 172 208Q156 162 138 133Q119 103 86 70ZM170 756L170 438L70 438Q43 438 28 445L10 406Q31 411 60 411L165 411L191 376Q197 368 203 368Q209 368 236 387L278 416Q294 427 294 436Q294 445 251 466L251 765Q292 800 339 817Q386 833 497 844Q608 855 691 855Q773 855 953 838L955 858Q915 867 893 883Q870 899 857 942Q853 955 843 955Q804 955 658 943Q511 930 449 919Q387 907 345 884Q302 860 253 811Q224 782 203 782Q192 782 181 789Q170 796 140 835Q109 873 81 915Q73 927 69 927Q64 927 61 924Q58 920 41 892Q23 864 6 835Q133 766 170 756ZM1476 363L1476 124Q1476 47 1474 30Q1516 39 1554 50Q1591 61 1598 65Q1605 69 1605 74Q1605 85 1568 104L1568 217L1799 217L1835 165Q1847 148 1855 148Q1863 148 1909 190Q1955 231 1955 242Q1955 248 1937 248L1568 248L1568 363L1723 363L1746 330Q1752 323 1761 323Q1770 323 1818 352Q1866 381 1866 390Q1866 399 1823 417L1823 579Q1823 600 1824 615L1826 640Q1826 646 1822 650Q1817 654 1783 664Q1749 674 1738 674Q1732 674 1732 664L1732 618L1338 618L1338 648Q1338 657 1336 660Q1334 663 1315 671Q1296 679 1275 684Q1254 689 1251 689Q1247 689 1247 681L1248 646Q1249 630 1249 612L1249 404Q1249 362 1246 319Q1309 338 1351 363ZM1732 584L1732 394L1338 394L1338 584ZM1571 672Q1702 754 1702 823Q1702 849 1685 880Q1668 911 1635 911Q1620 911 1614 863Q1603 778 1555 685ZM1382 682Q1437 734 1464 769Q1491 804 1491 832Q1491 860 1471 889Q1451 917 1416 917Q1407 917 1404 908Q1401 899 1400 851Q1398 802 1390 768Q1381 733 1363 694ZM1764 687Q1874 747 1912 782Q1950 816 1950 851Q1950 885 1935 912Q1920 939 1895 939Q1882 939 1875 931Q1867 922 1851 871Q1835 819 1811 780Q1787 741 1752 707ZM1246 695Q1252 847 1213 889Q1173 930 1135 930Q1112 930 1098 917Q1083 904 1083 888Q1083 873 1121 845Q1200 786 1223 687ZM2820 155L2862 89Q2869 77 2880 77Q2891 77 2926 104Q2961 131 2982 147Q3002 163 3002 176Q3002 188 2984 188L2263 188Q2236 188 2221 195L2201 150Q2222 155 2251 155ZM2757 469L2799 406Q2807 394 2815 394Q2823 394 2844 409Q2864 424 2894 448Q2923 471 2930 478Q2936 484 2936 491Q2936 505 2918 505L2323 505Q2296 505 2281 512L2260 464Q2281 469 2310 469ZM2867 814L2909 747Q2919 731 2928 731Q2937 731 2958 746Q2979 761 3006 784Q3033 807 3043 817Q3052 827 3052 835Q3052 848 3034 848L2192 848Q2165 848 2150 855L2129 809Q2150 814 2179 814ZM3639 280Q3568 423 3468 544L3449 534Q3605 306 3632 6Q3664 16 3707 35Q3749 53 3755 59Q3761 65 3761 72Q3761 79 3746 81Q3730 83 3723 91Q3716 99 3701 142Q3685 184 3655 247L3918 247L3956 200Q3967 187 3973 187Q3983 187 4030 237Q4076 287 4076 303Q4076 310 4070 312Q4064 313 4035 313Q4006 313 3976 332Q3945 351 3874 420L3854 408Q3900 336 3923 280ZM3236 74Q3350 135 3383 170Q3415 205 3415 236Q3415 266 3393 293Q3370 320 3347 320Q3335 320 3329 313Q3322 305 3318 285Q3302 210 3282 172Q3261 133 3223 90ZM3491 240L3382 506Q3362 555 3355 589Q3348 622 3348 662Q3348 702 3353 751Q3358 800 3358 817Q3358 887 3326 887Q3294 887 3264 865Q3234 843 3234 814Q3234 808 3236 802Q3264 704 3264 665Q3264 626 3239 609Q3213 592 3163 578L3165 559Q3207 566 3234 566Q3261 566 3280 556Q3299 546 3322 505L3475 232ZM3776 386Q3771 401 3771 421Q3760 662 3665 779Q3569 895 3380 954L3371 939Q3534 862 3611 738Q3687 613 3696 296Q3745 307 3779 320Q3812 332 3818 338Q3824 343 3824 349Q3824 357 3812 359Q3799 361 3792 365Q3824 580 3893 696Q3962 811 4103 887L4099 905Q4073 902 4053 902Q4010 902 3972 925Q3965 929 3960 929Q3939 929 3863 796Q3787 663 3776 386ZM4373 288L4293 288Q4268 288 4250 293L4233 254Q4254 259 4283 259L4373 259L4373 132Q4373 74 4371 24Q4497 59 4497 75Q4497 84 4454 104L4454 259L4470 259L4498 219Q4504 211 4511 211Q4517 211 4523 216Q4529 221 4548 240Q4567 259 4576 270Q4584 280 4584 284Q4584 288 4571 288L4454 288L4454 451L4577 407L4584 423L4454 499L4454 836Q4454 884 4407 914Q4359 944 4343 944Q4335 944 4333 928Q4329 896 4306 875Q4282 854 4215 831L4221 813Q4301 831 4327 831Q4353 831 4363 826Q4373 820 4373 799L4373 547Q4297 591 4281 604Q4264 616 4260 616Q4256 616 4254 614Q4252 611 4238 587Q4224 562 4210 531Q4298 507 4373 480ZM4698 115L5014 115L5038 75Q5047 59 5058 59Q5064 59 5084 72Q5103 85 5129 107Q5154 128 5161 137Q5168 146 5168 151Q5168 156 5164 159Q5159 161 5151 161L5135 160Q5104 160 5072 181Q5040 201 4977 262L4961 252Q5003 178 5017 143L4699 143Q4699 197 4677 232Q4654 267 4622 267Q4605 267 4587 257Q4569 247 4569 236Q4569 225 4585 211Q4661 144 4669 54L4686 54Q4695 83 4698 115ZM4702 345L4637 345Q4603 345 4587 351L4569 312Q4590 317 4619 317L4717 317Q4750 256 4783 171Q4816 183 4843 199Q4870 214 4875 219Q4880 224 4880 230Q4880 236 4865 239Q4849 241 4840 256L4803 317L4973 317L5004 269Q5010 259 5020 259Q5029 259 5074 295Q5118 330 5118 338Q5118 345 5101 345L4786 345L4678 515L4804 515L4804 462Q4804 418 4801 377Q4877 390 4898 397Q4919 403 4919 408Q4919 417 4884 433L4884 515L4972 515L5009 461Q5014 453 5021 453Q5031 453 5072 492Q5112 530 5112 536Q5112 542 5097 542L4884 542L4884 687L5007 687L5052 634Q5058 627 5064 627Q5074 627 5116 665Q5158 702 5158 709Q5158 716 5145 716L4884 716L4884 795L4886 910Q4886 921 4879 927Q4871 933 4845 943Q4819 952 4808 952Q4801 952 4801 934L4803 896Q4804 857 4804 808L4804 716L4565 716Q4538 716 4523 723L4507 683Q4530 687 4555 687L4804 687L4804 542L4673 542L4650 569Q4641 579 4633 579Q4618 579 4567 514Q4604 505 4632 468Q4659 430 4702 345ZM5747 164Q5723 535 5638 677Q5552 818 5305 914L5297 893Q5494 786 5565 639Q5635 491 5646 164L5421 164Q5395 164 5383 172L5367 120Q5388 127 5412 127L5999 127L6031 88Q6042 75 6049 75Q6056 75 6086 94Q6116 113 6137 128Q6158 142 6158 148Q6158 161 6108 184Q6098 436 6087 582Q6075 728 6065 783Q6054 838 6030 865Q6006 892 5964 908Q5922 924 5912 924Q5902 924 5896 904Q5886 869 5860 851Q5834 833 5750 805L5751 787Q5864 808 5901 808Q5938 808 5952 799Q5965 790 5973 764Q5981 737 5992 638Q6003 539 6010 405Q6017 271 6015 164Z"}};
function txt(s,x,y,size,col='#fff1d1',italic=false){
 C.save();C.fillStyle=col;C.textAlign='center';C.font=(italic?'italic ':'')+'bold '+size+'px Georgia, "Songti SC", serif';C.shadowColor='#21142b';C.shadowBlur=12;C.shadowOffsetY=3;const glyph=hudText[s];
 if(glyph&&window.Path2D){
  const scale=size/1000;C.translate(x-glyph.w*scale/2,y-size*.83);C.scale(scale,scale);
  C.fill(glyph.path||(glyph.path=new Path2D(glyph.d)))
 }else C.fillText(s,x,y);
 C.restore()
}
function bar(left,y,w,h,value,a,b){
 function band(pad,c){let u=left+pad,v=y+pad,r=left+w-pad,z=y+h-pad,k=(z-v)*.61;poly(c,u,v+k*.82,u+k,v,r-k,v,r,v+k*.82,r-k,z,u+k,z)}
 band(0,'#281d32');band(3,'#efca91');band(7,'#362239');
 C.save();C.beginPath();C.rect(left,y,w*clamp(value),h);C.clip();
 let g=C.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(.69,b);g.addColorStop(1,a);band(10,g);C.restore()
}
function hud(){
 C.save();C.shadowColor='#130c30aa';C.shadowBlur=12;C.shadowOffsetY=4;
 bar(117,62,390,43,hero.hp/100,'#066362','#35d5ac');
 C.save();C.beginPath();C.moveTo(62,27);for(let [x,y] of [[89,37],[106,40],[132,25],[153,40],[163,71],[156,95],[110,142],[60,92],[56,54]])C.lineTo(x,y);C.closePath();C.clip();C.drawImage(art.crest,55,16,109,124);C.restore();
 for(let i=0;i<2;i++){let x=163+36*i;poly('#b68a62',x-15,133,x,118,x+15,133,x,148);poly(i<hero.charge?'#fff2bb':'#30253c',x-12,133,x,121,x+12,133,x,145);if(i<hero.charge)glow(x,133,32,'#ffcb6c99')}
 if(!boss){txt('0'+(round+1)+' / 03',800,87,48,'#fff1d1',true);for(let s of [-1,1]){let x=800+123*s;poly('#ffecc9',x,71,x+s*15,66,x+s*88,71,x+s*15,76)}}
 else{bar(544,44,610,41,boss.hp/boss.max,'#7d1729','#eb4f43');txt(boss.hp+' / '+boss.max,849,74,29,'#fff6d7',true)}
 C.restore();
 battleUI();
 if(boss&&!chain&&!transition&&!boss.air&&boss.timer<.68&&hero.guard<=0&&hero.safe<=0){
  const hint=hero.dashCD>0?(hero.w?'小心斩击':'W  ·  凛神斩'):'闪避！';
  txt(hint,795,197,44,'#ffedba')
 }
 if(transition&&transition<.47){C.fillStyle='rgba(19,15,38,'+(.47-transition)*1.75+')';C.fillRect(0,0,W,H)}
}
const flakes=Array.from({length:50},()=>[Math.random()*1660,Math.random()*830,rand(.5,1.4)]);
function weather(){
 for(let [x,y,s] of flakes)oval((x+time*36*s)%1660-30,(y+time*55*s)%830-15,2*s,2*s,'#fff7e788');
 for(let i=0;i<7;i++){
 let a=time*.85+i*12.47,x=((i*307+85*time)%1900)-130,y=((i*113+time*52)%923)-61+Math.sin(a)*32;
 C.save();C.translate(x,y);C.rotate(a*2);C.scale(1,Math.sin(a)*.6+.35);poly('#982942',-22,0,-6,-6,-9,-14,3,-9,16,-14,11,-2,22,6,2,7,0,14,-7,6);C.restore()
 }
}
function heroDraw(){
 let h=hero,x=h.x,bob=Math.sin(time*4)*3,n=h.anim?h.pose:(h.moving?'run':'ready'),y=floor+(boss?38:0);
 if(h.dash>0){
  dashTrail(h,y);y-=45*Math.sin(Math.PI*h.dash/.32)
 }
 if(n==='run')y-=Math.abs(Math.sin(h.steps))*15;
 if(n==='jump')y-=116*Math.sin(h.anim/.49*Math.PI);
 oval(x,floor+(boss?38:0),169,15,'#1e123f59');
 if(h.guard>0){glow(x,509,240,'#4fe0fc9e');C.lineWidth=5;C.strokeStyle='#8ce6f7bc';C.beginPath();C.arc(x,509,193,-1.35,1.09);C.stroke()}
 let height=n==='ready'?301+bob:n==='stab'?252:n==='run'?264:312;
 if(h.anim&&n==='slash'&&h.cool>.18){pic('slash',x-119,y,310,.17);pic('slash',x-59,y,310,.27)}
 pic(n,x-18,y,height,h.safe>0?.78:h.iframes>0&&Math.sin(time*34)<0?.42:1);
}
function bossDraw(recoil=0,defeat=0){
 const b=boss, wind=chain||b.air?0:clamp((1.06-b.timer)/.86), age=chain?2:b.recovery;
 const launch=clamp((.17-b.timer)/.17),snap=launch*launch*(3-2*launch)+clamp((.52-age)/.52)**2,pull=wind*wind*(1-launch), swipe=b.pattern===0;
 const breath=Math.sin(time*3.4), push=swipe?82:186;
 const kick=Math.max(recoil,clamp(b.hit/.13));
 const shift=31+defeat*122;
 C.save();
 // The shore and its reflection stay in world coordinates.
 C.drawImage(art.night,(chain?0:viewX)-12,-6,1624,812);
 glow(660,279,244,'#eb493951');
 let moon=C.createLinearGradient(657,179,659,364);
 moon.addColorStop(0,'#e56852bf');moon.addColorStop(.67,'#d8474077');moon.addColorStop(1,'#c9473600');
 oval(660,279,96,96,moon);
 C.globalAlpha=1-defeat;
 oval(1290,687,419,17,'#160e2c77');
 C.translate(0,shift-altitude(b));
 const dx=27*pull-push*snap+kick*35;
 // Turn about the planted rear paw. The head and striking wrist have independent pivots.
 C.save();C.translate(945,645);C.transform(1,0,-dx/535,1+breath*.008+pull*.019-snap*.046,0,0);
 const extra=chain?0:viewX;
 C.drawImage(art.boss,0,0,art.boss.width*.67,art.boss.height,-75,-525,506,548);
 C.drawImage(art.boss,art.boss.width*.67,0,art.boss.width*.33,art.boss.height,430,-525,249+extra,548);C.restore();
 C.save();C.translate(1080+dx*1.23,367+breath*8-35*pull+(swipe?37:95)*snap-26*kick);
 C.rotate(-.035+breath*.03+.19*pull-(swipe?.13:.36)*snap+.11*kick);
 C.drawImage(art.mask,-310,-317);
 glow(-91,61,36+54*wind+kick*52,'#ff8c2399');
 if(wind>0){C.save();C.globalAlpha=wind;star(-91,61,10+15*wind,'#fff2ac');sweep(-96,60,-.38,0,159*wind,'#ff6933',5);C.restore()}
 C.restore();
 const lift=swipe?114:34,reach=swipe?335:97;
 const wx=1350+(chain?0:viewX*.56)+pull*40-reach*snap,wy=581-lift*pull-23*snap+4*breath;
 if(pull+snap>.02){
  C.save();C.lineCap='round';
  for(const [width,col] of [[116,'#201731'],[82,'#36254b'],[19,'#97233c']]){
   C.lineWidth=width;C.strokeStyle=col;C.beginPath();C.moveTo(1427+(chain?0:viewX*.56),462);C.quadraticCurveTo(1390,wy-50,wx,wy);C.stroke()
  }
  C.restore()
 }
 C.save();C.translate(wx,wy);C.rotate(.38*pull-.21*snap);C.drawImage(art.talon,-182,-125);C.restore();
 C.restore();
 if(!chain&&wind>0){
  C.save();C.globalAlpha=wind;
  const left=swipe?452:315;
  const g=C.createLinearGradient(0,611,0,701);g.addColorStop(0,'#ec3f4200');g.addColorStop(1,'#ff553f80');C.fillStyle=g;C.fillRect(left,611,1250-left,90);
  poly('#ffd39a',left,698,1180,693,1360,698,1180,701);
  for(let i=0;i<4;i++){let x=left+(i+1)*128-80*wind;poly('#ff9c7e',x,679,x+25,665,x+12,679,x+25,690)}
  C.restore()
 }
 if(!chain&&age<.44){
  C.save();C.globalAlpha=clamp(1-age/.44);
  for(let i=-1;i<=1;i++)sweep(807+i*33,485+i*47,swipe?-.44:.26,swipe?-97:84,495+age*360,i?'#dd3749':'#ff8752',i?19:36);
  C.restore()
 }
}

function enemies(){
 if(boss){bossDraw();
 }else for(let o of foes){
 let bob=Math.sin(time*6+o.seed),x=o.x-(!o.dead&&!o.air&&o.timer<.28?Math.sign(o.x-hero.base)*72:0),y=o.flying?o.y+102+22*bob:floor+6*bob;
 oval(x,floor,121,10,'#23152c40');C.save();
 y-=altitude(o);if(o.hit>0){C.globalAlpha=.68;y-=18}if(o.dead){C.globalAlpha=clamp(o.dead/.34);y-=120*(1-C.globalAlpha)}
 C.save();C.translate(x,y);C.scale(o.x<hero.x?-1:1,1);pic(o.flying?'ghost':'wolf',0,0,(o.flying?229:216)*(o.dead?.6+o.dead:1));C.restore();
 if(o.hp>0)bar(x-70,y-233,140,23,o.hp/o.max,'#a83b47','#ff785f');
 if(o.timer<.57&&!o.air&&!o.dead){glow(x-61,o.y-29,62,'#ff683a');txt('!',x,y-250,44,'#ffdf8e')}
 C.restore()
 }
}
function skillLayer(){
 const h=hero,y=boss?688:650;
 if(h.spirit){
  const s=h.spirit;
  C.save();C.translate(s.home,y);C.scale(s.face,1);pic('ready',0,0,294,.45);C.restore();
  oval(s.home,y,130,10,'#f0959799');
  for(let i=0;i<2;i++){
   const c=i?'#ffddd5':'#eb365a';
   sweep((h.x+s.home)/2,y-109,0,Math.sin(time*8)*36+68,Math.abs(h.x-s.home)/2,c,i?3:11)
  }
  glow(h.x,y-146,198,'#f44362b5')
 }
 if(h.ult){
  const a=h.ult,u=1-a.left/.96;
  C.save();C.fillStyle='rgba(22,7,34,'+(.13+.3*u)+')';C.fillRect(viewX,0,W,H);
  C.translate(a.x,519);C.scale(a.d,1);
  const end=a.len;
  let g=C.createLinearGradient(0,-85,0,87);
  g.addColorStop(0,'#ed143605');g.addColorStop(.5,'#fc2142b0');g.addColorStop(1,'#d60c390a');
  C.fillStyle=g;C.fillRect(0,-85,end,172);
  for(const sign of [-1,1]){
   const z=sign*(85-78*u);
   poly('#ff7373',0,z,end,z-2,end-23,z+4,0,z+2)
  }
  poly('#fff3dd',0,0,end,-3,end+10,0,end,3);
  star(end,0,19+13*u,'#fff1c2');glow(44,0,80+u*35,'#ff3547');
  for(let j=0;j<17;j++){const v=(j*.17-u*1.7+2)%1;star(v*end,Math.sin(j*124)*97*(1-u),5,'#ffc9a3')}
  C.restore()
 }
 for(const o of alive()){
  const x=o.x,y=o.y-altitude(o);
  if(o.mark){
   const debt=Math.ceil(o.mark*.35);
   glow(x,y-82,66,'#ff244697');star(x,y-87,26,'#d13051');star(x,y-87,14,'#ffedcc');
   txt(String(debt),x+53,y-78,32,'#ffe39f',true)
  }
 }
}
function airCut(){
 for(const a of trails){
  const u=1-a.life/a.total,len=a.len;
  C.save();C.translate(a.x,520);C.scale(a.dir,1);C.globalAlpha=clamp((1-u)*2);
  if(a.type==='gust'){
   const front=len*(1-(1-u)**3);
   for(let j=0;j<6;j++){
    const x=front-58*j;
    C.save();C.translate(x,Math.sin(u*7+j)*24);C.rotate(-.22);
    C.beginPath();C.ellipse(0,0,48+j*3,192-j*16,0,u*10+j*.4,u*10+j*.4+4.85);
    C.lineWidth=16-j*1.8;C.strokeStyle=j%2?'#9aedff':'#fffdeb';C.stroke();C.restore()
   }
   for(let i=-1;i<=1;i++)sweep(front/2,i*108,-.047,i*48,front/2,'#82f4ff',13)
  }else if(a.type==='arc'){
   for(let j=0;j<3;j++){
    C.strokeStyle=['#bd183e','#ff644e','#fff0ce'][j];C.lineWidth=[62,24,8][j];
    C.beginPath();C.ellipse(21,0,len-60+j*12,221,-.08,-1.52+u*1.9,Math.min(1.47,-.2+u*5));C.stroke()
   }
  }else{
   for(let j=-2;j<=2;j++)sweep(len/2,j*43,-.04,j*(a.type==='fate'?98:28),len*.57,j%2?'#f43750':'#ffbc99',j?9:27)
  }
  C.restore()
 }
}
function floats(){
 for(const p of floaters){
  const u=1-p.life/.79;
  C.save();C.globalAlpha=clamp(p.life*4);
  C.font='italic bold '+Math.round(p.size*(1+.28*Math.exp(-u*14)))+'px Georgia,serif';
  C.textAlign='center';C.lineWidth=7;C.lineJoin='round';C.strokeStyle='#281938';C.fillStyle=p.col;
  const x=clamp(p.x,viewX+65,viewX+1525),y=Math.max(151,p.y-87*u);
  C.strokeText(p.value,x,y);C.fillText(p.value,x,y);C.restore()
 }
}
function player(){
 const h=hero;
 if(h.travel){
  const m=h.travel;
  for(let k=1;k<=3;k++){
   C.save();C.translate(h.x+(m.start-h.x)*.18*k,boss?688:650);C.scale(h.face,1);pic('stab',0,0,250,.3/k);C.restore()
  }
 }
 C.save();C.translate(h.x,0);C.scale(h.face,1);C.translate(-h.x,0);heroDraw();C.restore();
 if(h.charge===2){
  for(let j=0;j<3;j++){
   C.beginPath();C.strokeStyle='#c4faffcb';C.lineWidth=4;
   C.ellipse(h.x,580-j*52,158,25,-.16,time*7+j*2,time*7+j*2+3.3);C.stroke()
  }
 }
 if(h.shield>0){
  C.beginPath();C.ellipse(h.x,boss?542:506,180,179,0,0,Math.PI*2);C.strokeStyle='#99f2ffcb';C.lineWidth=2+h.shield/9;C.stroke()
 }
}
function battleUI(){
 if(hero.shield>0){
  bar(232,115,245,30,hero.shield/60,'#38a2c5','#abffff');
  txt('+'+hero.shield,498,141,31,'#bcfeff',true)
 }
 const hint=hero.ult?'封尘绝念斩':hero.spirit?'再点 E  ·  归体引爆':hero.charge===2?'再点 Q  ·  踏风击飞':round===0&&t<4?'按住普攻  ·  Q 命中两次蓄风':round===1&&t<3?'W 命中越多，护盾越厚':'';
 if(hint&&!transition){
  C.save();poly('#14142aae',421,694,985,694,1012,726,985,758,421,758,394,726);
  txt(hint,703,738,32,'#ffe9bd');C.restore()
 }
}

function effects(){
 for(const s of cuts){let u=s.l/s.max,w=s.w*u,ex=s.x+(s.endX-s.x)*clamp((1-u)*5+.2),ey=s.y+(s.endY-s.y)*clamp((1-u)*5+.2),mx=(ex+s.x)/2,my=(ey+s.y)/2;
 C.globalAlpha=clamp(u*2);poly(s.color,s.x,s.y,mx,my-w*.55,ex,ey,mx,my+w*.55);poly('#fff4d7',s.x,s.y,mx,my-w*.14,ex,ey,mx,my+w*.14)}
 for(const p of particles){C.globalAlpha=clamp(p.l*4);poly(p.color,p.x,p.y,p.x+p.vx*.044,p.y+p.vy*.044,p.x-5,p.y+6)}
 C.globalAlpha=1;if(flash){C.fillStyle='rgba(255,229,187,'+flash+')';C.fillRect(0,0,W,H)}
}
// 三连斩及许愿的声画时间轴
let chain=null, impactBank, endingTrack, birthdayTrack,partyCount=0;
function sample(cue,volume=1,speed=1,delay=0){
 if(!impactBank||!sound)return;
 const [at,len]=({steel:[.18,.61],slice:[1.52,.61],crack:[1.79,.34],bass:[3.13,.64],swell:[4.71,1.79],strike:[6.55,1.96],glass:[7.1,1.3]})[cue];
 const src=audio.createBufferSource(),amp=audio.createGain(),n=audio.currentTime+delay;
 src.buffer=impactBank;src.playbackRate.value=speed;src.connect(amp);amp.connect(effectsBus);
 amp.gain.setValueAtTime(0,n);amp.gain.linearRampToValueAtTime(volume,n+.004);
 amp.gain.setValueAtTime(volume,n+len*.78/speed);amp.gain.linearRampToValueAtTime(0,n+len/speed);
 src.start(n,at,len)
}
function armCombo(){
 release();stopMove();stage.classList.remove('warn');
 chain={age:0,beat:0,requests:0,initX:hero.x-viewX,hp:boss.hp,wait:0};
 boss.timer=2;boss.hit=0;cuts=[];particles=[];hero.guard=0;hitstop=shake=0;
 stage.classList.add('limit');sample('steel',.65,.83);
 bladeKey.setAttribute('aria-label','连点三次挥刀');
 if(currentTrack)currentTrack.amp.gain.setTargetAtTime(.26,audio.currentTime,.11)
}
const beats=[.29,.71,1.36];
function requestStrike(){
 if(!chain||mode!=='play'||chain.requests>=3)return;
 unlock();
 chain.requests++;
 sample('slice',.49,1.39-.12*chain.requests);
 if(chain.requests===3){music(null);sample('swell',.55,1.4)}
}
function comboTick(dt){
 const q=chain;
 // Each contact needs a fresh press. Rapid taps can queue, but a hold never repeats.
 if(q.beat===3){if((q.age+=dt)>beats[2]+.93){chain=null;stage.classList.remove("cinema","limit");finish()}return}
 if(q.requests===q.beat){
  q.wait+=dt;
  if(q.beat)q.age=Math.min(beats[q.beat-1]+.21,q.age+dt);
  return
 }
 q.age+=dt;
 if(q.beat<3&&q.age>=beats[q.beat]){
  q.beat++;q.wait=0;boss.hp=Math.ceil(q.hp*[1,.74,.43,0][q.beat]);
  if(q.beat===1){sample('crack',.72,1.06);sample('steel',.75,1.35);fx(190,60,.24,.23)}
  if(q.beat===2){sample('bass',.78,.94);sample('slice',.56,1.45);fx(370,3500,.34,.36,0,true)}
  if(q.beat===3){sample('strike',.87,.96);sample('bass',.67,.81,.055);fx(130,39,.63,.24);stage.classList.add('cinema')}
 }
}
function comboHUD(q){
 if(q.beat===3)return;
 C.save();C.fillStyle='#141127aa';
 C.beginPath();C.moveTo(564,657);C.lineTo(1056,657);C.lineTo(1108,702);C.lineTo(1056,747);C.lineTo(564,747);C.lineTo(512,702);C.closePath();C.fill();
 txt('连点三次挥刀',727,717,41);
 for(let i=0;i<3;i++){
  const x=920+i*48,y=702,lit=i<q.beat;
  if(lit)glow(x,y,36,'#ff9e49af');
  poly('#ffda98',x-17,y,x,y-20,x+17,y,x,y+20);
  poly(lit?'#fff1bd':i<q.requests?'#df5a45':'#362338',x-13,y,x,y-16,x+13,y,x,y+16)
 }
 C.restore()
}

function star(x,y,s,c){
 poly(c,x-s,y,x-s*.15,y-s*.15,x,y-s*1.45,x+s*.15,y-s*.15,x+s,y,x+s*.15,y+s*.15,x,y+s*1.45,x-s*.15,y+s*.15)
}
function sweep(x,y,dir,r,len,col,weight){
 C.save();C.translate(x,y);C.rotate(dir);
 for(const [w,c] of [[weight,col],[weight*.31,'#fff6cf']]){
  C.fillStyle=c;C.beginPath();C.moveTo(-len,0);C.quadraticCurveTo(0,r-w,len,0);C.quadraticCurveTo(0,r+w*1.42,-len,0);C.fill()
 }
 C.restore()
}
function comboFrame(){
 const q=chain,a=q.age,hit=q.beat;let u=hit?a-beats[hit-1]+(q.requests===hit&&hit<3?Math.max(0,q.wait-.21):0):0,finish=hit===3;
 const p=q.requests?1:clamp(q.wait/.34),kick=hit?Math.pow(clamp(1-u/.26),2):0;
 const zoom=1+.09*p+kick*(finish?.12:.045);
 C.save();C.translate(845+kick*13*Math.sin(163*a),437+kick*9*Math.cos(134*a));C.scale(zoom,zoom);C.translate(-845,-437);
 bossDraw(kick,finish?clamp((u-.2)/.52):0);
 C.fillStyle='rgba(13,9,34,'+(.18*p+(hit===2?.22:0)+(finish?.35:0))+')';C.fillRect(-20,-20,1640,840);
 // 从月下蓄势，突刺、挑空、交叉收刀
 let x=520,y=686,n='ready',h=320;
 if(!q.requests)x=q.initX+(520-q.initX)*p;
 else if(!hit){x=520-48*clamp(a/.23)+340*clamp((a-.16)/.13);n=a>.16?'run':'ready'}
 else if(hit===1){x=807+42*clamp(u/.12);y-=155*Math.pow(clamp((u-.21)/.21),2);n=u<.27?'stab':'jump';h=289}
 else if(hit===2){x=845-176*clamp((u-.13)/.45)+288*clamp((u-.51)/.14);y=516-106*Math.sin(Math.PI*clamp(u/.55))+162*clamp((u-.51)/.14);n=u<.36?'slash':'jump';h=318}
 else{x=967+78*clamp(u/.135);n='stab';h=276}
 if(hit>0&&hit<3&&q.requests===hit&&q.wait>.21){if(hit===2){x=814;y=417+6*Math.sin(time*7);n="slash"}else{x=849;y=686;n="stab"}}
 if(!hit){
  glow(x+133,557,127+16*Math.sin(17*a),'#6fd8fbb0');
  for(let i=0;i<32;i++){let d=i*2.4,s=1-((a*1.9+i*.13)%1);star(x+130+Math.cos(d)*230*s,551+Math.sin(d)*160*s,5*(1-s),'#b5edff')}
 }
 if((hit&&q.requests!==hit)||(!hit&&a>.15)||finish)for(let i=1;i<5;i++)pic(n,x-i*64,y+i*8,h,.21/i);
 pic(n,x,y,h);
 if(hit){
  const k=clamp((Math.max(u,q.requests===hit?q.wait:0)-.055)/(finish?.72:.4)),tone=hit===1?'#6bdfff':hit===2?'#ff495a':'#ffad60';
  C.save();C.globalAlpha=1-k;
  C.translate(1005,411);
  for(let i=0;i<52;i++){
   let b=i*2.399,r=(78+(i%7)*36)*(1+1.85*k),r2=r*(.36+.58*k);
   C.save();C.rotate(b);poly(i%3?tone:'#ffedc2',r2,-3,r,0,r2,3);C.restore()
  }
  C.restore();
  C.save();C.globalAlpha=1-k;
  if(hit===1)sweep(924,456,-.21,-24,650,tone,29);
  if(hit===2)sweep(948,422,-.87,104,525,tone,65);
  if(finish){
   sweep(1000,407,.53,-18,891,'#ff344f',64);
   sweep(1000,407,-.52,20,840,'#ffb645',55);
   star(1000,407,119*(1-k),'#fffbd4')
  }
  glow(1000,412,168,'#fff0c8b8');C.restore();
  if(finish&&u<.09){C.fillStyle='#fff6c955';C.fillRect(0,0,W,H)}
 }
 C.restore();
 if(!q.requests){hud();comboHUD(q);return}
 C.fillStyle='#0b0a1b';C.fillRect(0,0,W,54);C.fillRect(0,H-54,W,54);
 bar(546,65,508,34,boss.hp/boss.max,'#7d1729','#eb4f43');
 if(hit){
  C.save();C.translate(244,313);C.transform(1,-.11,-.2,1,0,0);C.scale(1+.32*kick,1+.32*kick);
  poly('#20132ccc',-191,-23,221,-88,137,3,-169,47);
  poly('#e84749',-186,39,214,-19,65,10,-121,43);
  txt(String(hit),-65,4,162,'#fff1c5');txt(hit===1?'HIT':'HITS',71,-18,62,'#ffddb3');
  C.restore()
 }
 comboHUD(q);
 if(finish&&u>.54){C.fillStyle='rgba(17,13,36,'+clamp((u-.54)/.38)+')';C.fillRect(0,0,W,H)}
}
// 火星从烛芯升空，第一朵烟花与生日乐句的强拍同步
const shows=[[1.45,1100,119,137],[1.89,1452,236,148],[2.32,766,127,120],[2.97,163,173,157],[3.46,1342,84,109],[4.44,885,162,131],[5.43,1491,425,104],[6.41,1120,92,152],[7.52,698,120,91]];
function celebrate(age){
 const palette=['#ffe0a1','#ff9383','#b7defa','#fff0cc'];
 if(age<1.5){
  for(let i=0;i<23;i++){
   let s=clamp((age-.18-.015*i)/1.27),x=746+354*s*s,y=300-380*s+199*s*s;
   if(!s)continue;
   if(!i)glow(x,y,62,'#ffd175a6');
   star(x,y,i?5*(1-i/23):14,'#ffe1a0')
  }
 }
 for(let j=0;j<shows.length;j++){
  let [when,x,y,radius]=shows[j],u=age-when;
  if(u<0||u>2.13)continue;
  if(j>=partyCount){partyCount=j+1;fx(195,47,.37,j?.058:.104,.055);fx(2650,652,.62,.105,.09,true)}
  let k=1-Math.exp(-u*3.2);
  C.save();C.globalAlpha=clamp(1-u/2.13);C.globalCompositeOperation='lighter';
  glow(x,y,radius*(.2+k),'#f8bd6a32');star(x,y,27*(1-k),'#ffedc0');
  for(let i=0;i<57;i++){
   let angle=i*2.39996+j,dx=Math.cos(angle)*radius,dy=Math.sin(angle)*radius,m=.55+.45*((i*13)%17)/16;
   let cx=x+dx*k*m,cy=y+dy*k*m+40*u*u,tail=Math.max(0,1-Math.exp(-Math.max(0,u-.092)*3.2));
   let color=i%4===0?'#ffefd5':palette[j%4];
   C.strokeStyle=color;C.lineWidth=2.4;C.beginPath();C.moveTo(x+dx*tail*m,y+dy*tail*m+40*(u-.092)**2);C.lineTo(cx,cy);C.stroke();
   if(i%3===0)star(cx,cy,3.6+2*Math.sin(10*u+i),color)
  }C.restore()
 }
 for(let i=0;i<52;i++){
  let y=((age-1.46-i*.08)*(.65+i%5*.17))*102;
  if(y<0||y>810)continue;
  let x=(i*521)%1590+34*Math.sin(age*1.7+i);
  C.save();C.translate(x,y);C.rotate(i+age*1.8);C.globalAlpha=.7;C.fillStyle=palette[i%4];C.fillRect(-4,-8,9*Math.cos(age*2+i),17);C.restore()
 }
}

function draw(){
 if(mode==='movie')return;
 if(chain&&(mode==='play'||mode==='paused')){comboFrame();return}
 if(mode==='gift'||mode==='done'){C.drawImage(art.gift,0,0,W,H);if(mode==='gift')glow(746,285,54+7*Math.sin(time*10),'#ffe56969');else{
 let g=C.createRadialGradient(745,278,12,745,278,65);g.addColorStop(0,'#393669');g.addColorStop(.53,'#393669fa');g.addColorStop(1,'#39366900');C.fillStyle=g;C.fillRect(674,211,141,135);C.fillStyle='#f7cb80';C.fillRect(738,306,16,29);C.fillStyle='#672f3a';C.fillRect(745,300,2,7);
 let age=time-glintStart;celebrate(age);
 if(age<2.5){C.save();for(let i=0;i<18;i++){
  let u=clamp((age-i*.027)/1.8),x=746+Math.sin(3.88*i)*u*(80+i*6)+35*u*u,y=298-u*(88+7*i),r=(i%4+2)*Math.sin(Math.PI*u);
  C.globalAlpha=(1-u)*.9;glow(x,y,r*3+.1,'#ffbd6d80');
  poly('#ffe4a6',x-r,y,x-r*.2,y-r*.23,x,y-r*1.7,x+r*.2,y-r*.23,x+r,y,x+r*.2,y+r*.23,x,y+r*1.7,x-r*.2,y+r*.23)
 }C.restore()}}
 return}
 C.save();C.translate(rand(-shake,shake),rand(-shake,shake));
 if(mode==='home'||!boss)C.drawImage(art.lake,-10,-5,1620,810);
 if(mode==='home'){
 let g=C.createLinearGradient(250,0,1420,520);g.addColorStop(0,'#3132620a');g.addColorStop(.72,'#1a204893');g.addColorStop(1,'#17163666');C.fillStyle=g;C.fillRect(0,0,W,H);
 oval(470,688,277,23,'#1814345d');pic('ready',450,688,556+Math.sin(time*3)*4);weather()
 }else{C.save();C.translate(-viewX,0);enemies();skillLayer();player();airCut();effects();floats();C.restore();weather()}
 C.restore();if(mode!=='home')hud()
}
// Same outline coordinates, fragment cuts and keyframes as the first film.
const glyphs={
 2:[0,62,0,34,35,0,178,0,204,26,204,123,169,156,57,156,57,200,210,200,175,250,0,250,0,133,32,103,147,103,147,51,57,51,57,62],
 4:[0,31,30,0,58,0,58,132,133,132,133,36,169,0,190,0,190,132,218,132,218,184,190,184,190,250,133,250,133,184,0,184],
 5:[0,0,211,0,174,51,56,51,56,98,176,98,204,125,204,216,170,250,0,250,0,204,147,204,147,151,0,151]
};
function alternateFilm(a){
 const e=(t,d)=>{const u=clamp((a-t)/d);return u*u*(3-2*u)};
 const move=e(3.05,1.1),hit=Math.exp(-(((a-2.66)/.11)**2)),end=e(3.38,.87);
 C.save();C.drawImage(art.night,0,0,W,H);
 C.fillStyle='rgba(16,14,33,'+(.89*e(.25,.67))+')';C.fillRect(0,0,W,H);
 if(end>0){C.globalAlpha=end;C.drawImage(art.gift,0,0,W,H);C.globalAlpha=1}
 C.scale(W/1774,H/887);
 const shift=e(1.46,.29)*(1-e(2.24,.40)),scale=1.1+.09*e(.26,1.11)-.5*move+.12*hit;
 const clip=(...v)=>{C.beginPath();for(let i=0;i<v.length;i+=2)C.lineTo(v[i],v[i+1]);C.closePath();C.clip()};
 const num=id=>{
  C.save();C.transform(1,0,-.24,1,id===2?-186:49,-125);
  clip(...glyphs[id]);const grad=C.createLinearGradient(0,0,0,250);
  grad.addColorStop(0,'#fff8e4');grad.addColorStop(.69,'#f1d2a0');grad.addColorStop(1,'#ffebca');
  C.fillStyle=grad;C.fillRect(-1,-1,260,260);
  const h=550*e(2.65,.6)-230;poly('#ffffffad',h,0,h+37,0,h-70,250,h-105,250);C.restore()
 };
 C.save();C.translate(886+434*move,445-122*move-55*Math.sin(move*Math.PI));
 C.scale(scale,scale);C.globalAlpha=e(.32,.44)*(1-end);
 for(const id of [2,4]){
  if(!shift){num(id===4&&a>2?5:id);continue}
  for(const s of [-1,1])for(let j=0;j<(id===2?1:6);j++){
   const ang=j*2.393+s,r=id===2?0:Math.sin(e(1.69,.96)*Math.PI);
   C.save();C.translate(s*shift*33+r*(90*Math.cos(ang)+30),s*shift*21+r*(123*Math.sin(ang)+s*68));
   C.rotate(r*.42*Math.cos(ang));clip(-560,190,-560,s*540,560,s*540,560,-190);
   if(id===4){const x=j*64-54;clip(x+55,-380,x+119,-380,x-1,380,x-56,380)}
   C.globalAlpha*=1-r**10;num(id===4&&a>2.17?5:id);C.restore()
  }
 }
 if(a>2.56){C.globalAlpha*=e(2.56,.19);poly('#e02e45',-305,103,305,-104,-45,-3,40,0)}
 C.restore();
 if(a>1.20&&a<2.67){
  const p=e(1.21,.22),q=1-e(1.59,.86);C.save();C.translate(887,444);C.rotate(-.327);
  for(const [w,color] of [[46,'#d90c363d'],[20,'#f7223dcc'],[5,'#fff5dd']]){
   C.globalAlpha=q;poly(color,-1060,0,-(1-p)*1030,-w*q,-1010+2080*p,0,-880,w*q*.24)
  }
  C.restore()
 }
 for(let k=0;k<105;k++){
  const a0=k*2.399,d=(k%9)*.009,v=e(2.04+d,.52),l=e(1.39+d,.55+d)*(1-v);
  if(!l)continue;
  const rad=(90+k%7*61)*l;C.save();C.translate(1010+Math.cos(a0)*rad,413+Math.sin(a0)*rad*.78);
  C.rotate(a0+v*2);C.globalAlpha=l;poly(k%3?'#ffdb94':'#e64547',-(14+k%5*11)*l,0,5,-(k%7+1),13,1);C.restore()
 }
 if(a>=2.62&&a<3.18){
  const t=e(2.62,.56);C.strokeStyle='rgba(247,205,136,'+(.68*(1-t))+')';C.lineWidth=5*(1-t);
  C.beginPath();C.ellipse(887,444,730*t,312*t,0,0,Math.PI*2);C.stroke()
 }
 C.globalAlpha=.38*Math.exp(-(((a-1.43)/.041)**2))+.21*hit;C.fillStyle='#ffedce';C.fillRect(0,0,1774,887);C.restore()
}
let backupAge=-1,lastMovieTime=-1;
function filmFallback(){
 if(mode!=='movie'||backupAge>=0)return;
 backupAge=Math.max(0,lastMovieTime);movie.pause();stage.classList.add('fallback');
 alternateFilm(backupAge)
}
function playFilm(){
 if(backupAge>=0)return;
 if(movie.error){filmFallback();return}
 try{const play=movie.play();if(play)play.catch(()=>{if(!document.hidden&&mode==='movie')filmFallback()})}catch{filmFallback()}
}
function finish(){
 music(null);filmCue=0;backupAge=-1;lastMovieTime=-1;stage.classList.remove('fallback','canWish');
 scene('movie');filmStart=performance.now();movie.muted=true;movie.playsInline=true;try{movie.currentTime=0}catch{}
 playFilm()
}
function advanceFilm(dt,now){
 if(backupAge<0){
  if(movie.currentTime!==lastMovieTime){lastMovieTime=movie.currentTime;filmStart=now}
  if(now-filmStart>1400)filmFallback()
 }
 if(backupAge>=0){
  backupAge+=dt;alternateFilm(backupAge);
  if(backupAge>=5.05){gift();return}
 }
 if(movie.currentTime>=5.05&&backupAge<0)stage.classList.add('canWish');
 filmSound()
}
function filmSound(){
 const pos=backupAge>=0?backupAge:movie.currentTime;
 if(pos>=.58&&filmCue===0){filmCue=1;fx(154,65,.94,.18);fx(210,2040,1.12,.39,0,true)}
 if(pos>=1.37&&filmCue===1){filmCue=2;sample("steel",.67,.82);blade(true,true,true);fx(290,43,.58,.22,.03);chime()}
 if(pos>=2.36&&filmCue===2){filmCue=3;music('cake')}
}
function gift(){
 if(mode!=='movie')return;
 stage.classList.remove('canWish');movie.pause();if(trackName!=='cake')music('cake');scene('gift');draw()
}
function wish(){
 if(mode==='movie'&&stage.classList.contains('canWish'))gift();
 if(mode!=='gift')return;
 unlock();fx(1600,270,.54,.34,0,true);fx(530,940,.24,.13,.11,true);chime();
 music('birthday');partyCount=0;glintStart=time;scene('done');draw()
}
function pause(){
 if(mode==='play'){scene('paused');if(audio)audio.suspend().catch(()=>{})}
 else if(mode==='paused'){scene('play');unlock()}
}
const pad=$('pad'),knob=$('knob');
let axis=0,padFinger=null,keys=new Set();
function steer(v){
 axis=clamp(v,-1,1);
 knob.style.transform='translateX('+(axis*77)+'%)';
}
function stopMove(){keys.clear();padFinger=null;steer(0)}
function readPad(e){
 const r=pad.getBoundingClientRect();
 const d=portraitMode?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;
 const delta=d-.5;
 steer(Math.abs(delta)<.058?0:delta*3.8)
}
function grab(e,id){
 if(mode!=='play'||chain||padFinger!==null)return;
 padFinger=id;readPad(e)
}
function letGo(id){if(id===padFinger){padFinger=null;steer(0)}}
if('PointerEvent' in window){
 pad.onpointerdown=e=>{
  if(e.button!==0)return;e.preventDefault();grab(e,e.pointerId);
  if(padFinger===e.pointerId)try{pad.setPointerCapture(e.pointerId)}catch{}
 };
 window.addEventListener('pointermove',e=>{if(e.pointerId===padFinger)readPad(e)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,e=>letGo(e.pointerId),true)
}else{
 pad.addEventListener('touchstart',e=>{e.preventDefault();const p=e.changedTouches[0];grab(p,p.identifier)},{passive:false});
 pad.addEventListener('touchmove',e=>{e.preventDefault();for(const p of Array.from(e.changedTouches))if(p.identifier===padFinger)readPad(p)},{passive:false});
 for(const type of ['touchend','touchcancel'])pad.addEventListener(type,e=>{for(const p of Array.from(e.changedTouches))letGo(p.identifier)})
}
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
 if(!['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)||mode!=='play'||chain)return;
 e.preventDefault();if(type==='keydown')keys.add(e.code);else keys.delete(e.code);
 steer(Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')))
});
window.addEventListener('blur',stopMove);
window.addEventListener('orientationchange',stopMove);

function press(){if(mode!=='play')return;if(chain){requestStrike();return}held=true;$('sword').classList.add('down');attack()}
$('start').onclick=requestStart;$('restart').onclick=begin;$('replay').onclick=begin;$('resume').onclick=pause;$('pause').onclick=pause;
const bladeKey=$('sword');
for(const k of ['q','w','e','r']){
 const b=$(k), fire=e=>{if(e.button>0)return;e.preventDefault();cast(k)};
 if('PointerEvent' in window)b.onpointerdown=fire;
 else{b.addEventListener('touchstart',fire,{passive:false});b.onmousedown=fire}
 b.onclick=e=>{if(e.detail===0)cast(k)}
}
function book(show){
 stage.classList.toggle('reading',show);$('home').inert=show;$('sound').inert=show;
 (show?$('closeBook'):$('manual')).focus({preventScroll:true})
}
$('manual').onclick=()=>book(true);
$('closeBook').onclick=()=>book(false);

let activeFinger=null;
function endPress(e){
 if(e&&activeFinger!==null&&e.pointerId!==undefined&&activeFinger!==e.pointerId)return;
 activeFinger=null;release()
}
if('PointerEvent' in window){
 bladeKey.onpointerdown=e=>{
  if(e.button!==0||mode!=='play')return;
  e.preventDefault();activeFinger=e.pointerId;press();
  try{bladeKey.setPointerCapture(e.pointerId)}catch{}
 };
 for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,endPress,true);
}else{
 bladeKey.addEventListener('touchstart',e=>{e.preventDefault();press()},{passive:false});
 for(const event of ['touchend','touchcancel'])bladeKey.addEventListener(event,release);
 bladeKey.onmousedown=press;window.addEventListener('mouseup',release)
}
window.addEventListener('pagehide',()=>{endPress();if(mode==='play')pause()});

$('sound').onclick=()=>{sound=!sound;stage.classList.toggle('mute',!sound);unlock();if(master)master.gain.setTargetAtTime(sound?1:0,audio.currentTime,.015);if(mode!=='paused')ring()};
$('wish').onclick=$('flame').onclick=wish;
movie.onended=()=>{if(backupAge<0)gift()};movie.onerror=filmFallback;
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();if(audio)audio.suspend().catch(()=>{});if(mode==='play')pause();if(mode==='movie')movie.pause()}else{if(audio&&mode!=='paused')unlock();if(mode==='movie'){filmStart=performance.now();playFilm()}}});
window.addEventListener('blur',release);
document.oncontextmenu=e=>e.preventDefault();
window.addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(stage.classList.contains('reading')){
  if(e.code==='Escape')book(false);return
 }
 if(mode==='home'&&e.target===$('manual'))return;
 if(e.code==='Escape')pause();
 if(e.code==='ShiftLeft'||e.code==='ShiftRight')dodge();
 if((e.code==='Space'||e.code==='Enter')&&mode!=='paused'){
 e.preventDefault();if(mode==='home')requestStart();else if(mode==='play')press();else if(mode==='gift'||mode==='movie')wish()
 }
 if(/^Key[QWER]$/.test(e.code)){e.preventDefault();cast(e.code.slice(-1).toLowerCase())}
});
window.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter')release()});

let last=performance.now();
function frame(now){
 let step=Math.max(0,(now-last)/1000),dt=Math.min(.1,step);last=now;
 if(mode!=='paused'&&!document.hidden){time+=dt;if(mode==='play')elapsed+=step-dt;tick(dt);if(mode==='movie')advanceFilm(dt,now);draw()}
 requestAnimationFrame(frame)
}

// Load and decode before the first hit. Playback still needs a real gesture on mobile.
const startButton=$('start'),startLabel=startButton.innerHTML,loadBar=$('meter'),statusLabel=$('loadLabel');
let requested=false,ready=false,animating=false,assetsReady=false,mutedByChoice=false;
let audioReady=false,loadError='',decoder;
const decoded={}, packed={}, failed=new Set(),inflight=new Set();
const musicKeys=['score','strikes','ending','birthday'];
let artCount=0,opening=false;
function showProgress(){
 if(mode!=='home')return;
 let weight=artCount*3;
 for(const [name,w] of [['score',18],['strikes',8],['ending',21],['birthday',9]])
  weight+=w*(decoded[name]?1:(packed[name] ? .8 : 0));
 const val=ready?100:Math.min(99,2+weight);
 loadBar.setAttribute('aria-valuenow',String(val));$('loadPct').textContent=val+'%';
 $('loadFill').style.width=val+'%';
 statusLabel.textContent=loadError==='art'?'画面加载失败':loadError==='audio'?'声音加载失败 · 可点右上角静音':loadError==='resume'?'轻点拔刀开启声音':!score&&sound?'加载音乐':!assetsReady?'加载画面':audioReady?'准备开战':'加载音乐与音效';
 const retry=loadError==='art'||loadError==='audio';
 if(retry!==startButton.classList.contains('retry')){
  startButton.classList.toggle('retry',retry);
  if(retry)startButton.textContent='重试';else startButton.innerHTML=startLabel;
  startButton.setAttribute('aria-label',retry?'重试':'拔刀')
 }
 startButton.setAttribute('aria-busy',String(!ready&&!loadError&&requested));
 stage.classList.toggle('prepared',ready);
}
function updateReady(){
 if(mode!=='home')return;
 ready=assetsReady&&(audioReady||mutedByChoice)&&!loadError;
 showProgress();
 if(ready){
  if(!movie.getAttribute('src')){movie.preload='auto';movie.src='a/end.mp4?v=8'}
  if(requested&&!document.hidden)startIfAudible()
 }
}
function titleMusic(){
 if(mode!=='home'||!sound)return;
 unlock();
 if(audio&&score&&trackName!=='title')music('title')
}
async function startIfAudible(){
 if(opening||mode!=='home'||!ready||!requested)return;
 opening=true;
 try{
  if(sound){
   unlock();
   if(!audio)throw Error('audio');
   if(audio.state!=='running'){
    await deadline(audio.resume(),1800);
    if(audio.state!=='running')throw Error('resume')
   }
  }
  if(!document.hidden&&mode==='home'&&ready&&requested){
   requested=false;last=performance.now();begin()
  }
 }catch(e){
  requested=false;ready=false;loadError=audio?'resume':'audio';showProgress()
 }finally{opening=false}
}
function requestStart(){
 if(mode!=='home')return;
 requested=true;
 if(sound)unlock();
 if(failed.size)retryFailed();
 else loadError='';
 updateReady()
}
function deadline(p,ms){
 return new Promise((ok,bad)=>{
  const timer=setTimeout(()=>bad(Error('timeout')),ms);
  p.then(v=>{clearTimeout(timer);ok(v)},e=>{clearTimeout(timer);bad(e)})
 })
}
// Small inline packets are consumed as the page streams. No network timeouts for queued assets.
function checkReady(){
 assetsReady=artCount===14;
 audioReady=musicKeys.every(n=>decoded[n]);
 loadError=Array.from(failed).some(n=>!musicKeys.includes(n))?'art':
    failed.size&&!mutedByChoice?'audio':loadError==='resume'?'resume':'';
 updateReady()
}
function retryFailed(){
 decoder=null;
 for(const name of [...failed]){
  failed.delete(name);
  if(musicKeys.includes(name))decodePart(name,true);
  else readArt(name,true);
 }
 checkReady()
}
async function decodePart(name,retry=false){
 if(decoded[name]||inflight.has(name))return;
 inflight.add(name);
 try{
  const raw=atob(packed[name]), bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!decoder&&Offline&&!retry)decoder=new Offline(2,1,32000);
  if(!decoder||retry){ensureAudio();decoder=audio}
  const buf=await deadline(new Promise((ok,bad)=>decoder.decodeAudioData(bytes.buffer,ok,bad)),15000);
  if(buf.duration<({score:24,ending:31,strikes:8.5,birthday:9})[name])throw Error('incomplete');
  decoded[name]=buf;
  if(name==='score')score=buf;else if(name==='strikes')impactBank=buf;
  else if(name==='ending')endingTrack=buf;else birthdayTrack=buf;
  delete packed[name];
 }catch(e){
  if(!retry){inflight.delete(name);return decodePart(name,true)}
  failed.add(name)
 }finally{if(decoded[name]||failed.has(name))inflight.delete(name)}
 checkReady();
 if(score&&audio&&sound&&mode==='home'&&!document.hidden)titleMusic()
}
function readArt(name,retry=false){
 const img=art[name]=new Image();
 img.onload=()=>{
  artCount++;delete packed[name];
  if(!animating&&art.lake?.naturalWidth&&art.ready?.naturalWidth){
   draw();$('cover').hidden=true;animating=true;last=performance.now();requestAnimationFrame(frame)
  }
  checkReady()
 };
 img.onerror=()=>{if(!retry){readArt(name,true);return}failed.add(name);checkReady()};
 img.src=retry?'a/'+name+'.webp':packed[name]
}
function packet(name,data){
 packed[name]=data;
 if(musicKeys.includes(name)){showProgress();decodePart(name)}
 else readArt(name)
}
$('home').addEventListener('click',titleMusic,true);
$('sound').addEventListener('click',()=>{
 if(mode!=='home')return;
 mutedByChoice=!sound;
 if(sound&&failed.size)retryFailed();
 if(sound)titleMusic();
 checkReady()
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='home'){updateReady();if(audio&&sound&&mode==='home')titleMusic()}});
showProgress();
if(startButton.dataset.queued)requestStart();
