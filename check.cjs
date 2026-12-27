const fs=require('fs'),vm=require('vm'),assert=require('assert').strict;
const script=fs.readFileSync('game.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve)),noop=()=>{};
function rig(portrait=false,early=false) {
 const images=[],http=[],decode=[],els={},played=[],frames=[];
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(t,k)=>t[k]||noop});
 function el(){let tags=new Set;return {style:{setProperty:noop},dataset:{},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},classList:{add(...ns){ns.forEach(s=>tags.add(s))},remove(...ns){ns.forEach(s=>tags.delete(s))},toggle(n,v){if(v)tags.add(n);else tags.delete(n)},contains:s=>tags.has(s)},getContext:()=>ctx,addEventListener(k,f){this[k+'handler']=f},play:async()=>{},pause:noop}}
 const node=()=>new Proxy({connect:noop,start(){if(this.buffer?.id)played.push(this.buffer.id)},stop:noop},{get:(t,k)=>t[k]||{setTargetAtTime:noop,setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop,cancelScheduledValues:noop}});
 class Audio{
 constructor(){this.state='suspended';this.sampleRate=44100;this.currentTime=1}
 createGain=node;createDynamicsCompressor=node;createBufferSource=node;createOscillator=node;createBiquadFilter=node;
 createBuffer(){return {getChannelData:()=>new Float32Array(20)}}
 async resume(){this.state='running'}async suspend(){this.state='suspended'}
 decodeAudioData(data,ok,fail){decode.push({data,ok,fail})}
 }
 class Req {open(m,url){this.url=url}send(){http.push(this)}finish(){let b=fs.readFileSync('public/'+this.url.split('?')[0]);this.status=200;this.response={id:this.url,byteLength:b.length};this.onload()}}
 const w={atob,...el(),console,performance,AudioContext:Audio,OfflineAudioContext:Audio,XMLHttpRequest:Req,Image:class{constructor(){images.push(this);this.width=this.height=20}},getComputedStyle:()=>({}),requestAnimationFrame:f=>frames.push(f),setTimeout,clearTimeout,innerWidth:portrait?390:844,innerHeight:portrait?844:390,document:{...el(),getElementById:id=>els[id]??=el(),createElement:el}};
 w.window=w;if(early)w.document.getElementById('start').dataset.queued=1;
 const c=vm.createContext(w),run=x=>vm.runInContext(x,c);run(script);
 return {run,http,decode,played,els,images,frames}
}
const a=fs.readFileSync('index.html','utf8');
const parts=[...a.matchAll(/<script>packet\("([a-z]+)","([^"]+)"\);/g)];
assert.equal(parts.length,18);
const o=rig(true,true),{run,els}=o;
for(const [,name,data] of parts)run('packet("'+name+'","'+data+'")');
for(const i of o.images){i.naturalWidth=240;i.onload()}
for(const d of o.decode)d.ok({id:1,duration:55});
setImmediate(()=>{
try{
run(`
const expect=(v,n)=>{if(!v)throw Error(n)},steps=n=>{for(let i=0;i<n;i++){tick(1/60);if(!(i%10))draw()}};
function setup(xs=[820,992]){
 begin();spawn=2;foes=xs.map((x,seed)=>({x,y:520,seed,hp:850,max:850,hit:0,timer:10,dead:0}));return foes
}
let en=setup([830]);attack();expect(en[0].hp===810&&floaters.length===1,'red');
steps(29);attack();expect(en[0].hp===770&&floaters.at(-1).col==='#67d9ff','mixed');
en=setup([1200]);cast('q');expect(hero.charge===0,'miss q');
en=setup([780,940]);cast('q');expect(hero.charge===1,'q1');
steps(62);cast('q');expect(hero.charge===2&&floaters.at(-1).col==='#67d9ff','q2');
steps(62);cast('q');expect(!hero.charge&&en.every(a=>a.air>0),'q3');steps(24);expect(hero.base===905&&altitude(en[0])>80,'gust');
en=setup([1240]);cast('w');expect(!hero.shield,'miss w');
en=setup([745]);cast('w');expect(hero.shield===18,'single w');hurt();expect(hero.hp===100&&hero.shield===3,'absorb');hero.iframes=0;hurt();expect(hero.hp===88&&!hero.shield,'partial');
en=setup();cast('w');expect(hero.shield===30,'group w');steps(159);expect(!hero.shield,'expires');
en=setup([850,1030]);cast('e');steps(20);expect(hero.spirit&&hero.base===773,'e move');cast('q');expect(en.every(a=>a.mark===64),'marks');steps(15);cast('e');steps(25);expect(en.every(a=>a.hp===763&&!a.mark)&&hero.base===485&&!hero.spirit,'return'); 
en=setup();cast('e');steps(24);cast('w');steps(323);expect(!hero.spirit&&hero.base===485&&en.every(a=>!a.mark),'auto return');
en=setup([630,930,1120]);cast('r');steps(48);expect(hero.ult&&en.every(a=>a.hp===850),'windup');steps(29);expect(en.every(a=>a.air>0)&&hero.base===en[2].x+155,'ult');expect(hero.face===-1,'turn');draw();
en=setup();cast('e');steps(16);cast('r');steps(15);cast('e');steps(90);expect(!hero.spirit&&hero.base===485&&en.every(a=>!a.mark),'R and E');
begin();wave(2);boss.timer=.34;dodge();steps(30);expect(hero.hp===100,'evade');
for(const how of ['idle','hold','skills','tap']){
 begin();if(how==='hold'||how==='skills')press();
 for(let i=0;!chain&&i<2900;i++){
  if(how==='skills'&&i%31===0)cast(['q','w','q','e','q','r','e'][i/31%7]);
  if(how==='tap'&&i%45===0){press();release()}
  steps(1);
 }
 expect(chain&&chain.beat===0&&boss.hp>0,'manual combo');console.log(how,elapsed.toFixed(1));steps(91);
 expect(chain.beat===0,'manual only');press();steps(100);expect(chain.beat===1,'hold one');
 press();release();press();release();steps(174);expect(mode==='movie','ending');movie.onended();wish();expect(mode==='done','wish');
}
console.log('ALL PASS')
`);process.exit(0)
}catch(e){console.log(e.stack.slice(-1000));process.exit(1)}
})
