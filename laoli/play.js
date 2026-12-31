(() => {
'use strict';
const $=id=>document.getElementById(id);
const {Engine, Bodies, Body, Composite, Events, Common, Vertices, Query}=Matter;
Common.setDecomp(window.decomp);
const W=420, H=548, limit=93, top=43, step=1000/90, last=silhouettes.length-1, cap=6;
const board=$('board'), ctx=board.getContext('2d'), sky=$('sky'), party=$('party');
const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+(b-a)*Math.random();
const pick=a=>a[Math.floor(Math.random()*a.length)];
const read=k=>{try{return +localStorage.getItem('laoli27.'+k)||0}catch{return 0}};
function save(k,v){try{localStorage.setItem('laoli27.'+k,v)}catch{}}
let best=read('best'),muted=!!read('mute'),audio;
let engine,world,people,contacts,clock,score,combos,lastMerge,current,next,ready,aim,charge,armed,danger,mode,held,noticeTime,flashes,winTime;
const pictures=silhouettes.map((s,i)=>{
  const img=new Image();img.src='p'+i+'.webp';
  const icon=document.createElement('img');icon.alt=i===last?'大牢李':'第'+(i+1)+'级';icon.src=img.src;
  if(i)$('order').appendChild(document.createElement('i'));
  $('order').appendChild(icon);
  s.v=s.v.map(([x,y])=>({x,y}));
  s.c=Vertices.centre(s.v);
  return img;
});
const tenor=new Image();tenor.src='tenor.webp';
const stickers=[];
function prepare(i){
  const img=pictures[i],s=silhouettes[i],pad=6,k=3;
  const cv=document.createElement('canvas');
  cv.width=Math.ceil(k*(s.w+pad*2));cv.height=Math.ceil(k*(s.h+pad*2));
  const c=cv.getContext('2d');c.scale(k,k);c.translate(pad,pad);
  const border=i===last?3.7:i<2?1.8:2.35;
  for(let j=0;j<24;j++){
    const a=Math.PI*j/12;
    c.drawImage(img,Math.cos(a)*border,Math.sin(a)*border,s.w,s.h);
  }
  c.globalCompositeOperation='source-in';c.fillStyle=i===last?'#ffe76a':'#fff';
  c.fillRect(-pad,-pad,s.w+pad*2,s.h+pad*2);
  c.globalCompositeOperation='source-over';c.drawImage(img,0,0,s.w,s.h);
  stickers[i]=cv;
}
function stamp(i,x,y,angle=0,scale=1){
  const s=silhouettes[i],im=stickers[i];if(!im)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);
  ctx.shadowColor='#a03e1655';ctx.shadowOffsetY=3;ctx.shadowBlur=4;
  ctx.drawImage(im,-s.c.x-6,-s.c.y-6,im.width/3,im.height/3);
  ctx.restore();
}
function wake(){
  if(muted)return;
  try{
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!audio&&AC)audio=new AC();
    if(audio?.state==='suspended')audio.resume().catch(()=>{});
  }catch{}
}
function pop(f,end,d=.13,gain=.08,delay=0){
  if(!audio||muted)return;
  const t=audio.currentTime+delay,osc=audio.createOscillator(),env=audio.createGain();
  osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(end,t+d);
  env.gain.setValueAtTime(.0001,t);env.gain.linearRampToValueAtTime(gain,t+.009);
  env.gain.exponentialRampToValueAtTime(.0001,t+d);
  osc.connect(env).connect(audio.destination);osc.start(t);osc.stop(t+d);
}
function bang(){pop(150,34,.45,.17);for(let j=0;j<9;j++)pop(rand(550,1200),75,.055,.03,rand(.05,.38))}
function toast(msg,ms=1200){
  $('notice').textContent=msg;$('notice').classList.toggle('on',!!msg);
  noticeTime=clock+ms;
}
function hud(){
  $('score').textContent=score;$('best').textContent=best;
  $('next').querySelector('img').src=pictures[next].src;
  $('charge').textContent=charge+'/'+cap;
  $('boom').style.setProperty('--charge',charge/cap*100+'%');
  $('boom').classList.toggle('ready',charge===cap);
  $('boom').classList.toggle('active',armed);
  $('boom').setAttribute('aria-pressed',String(armed));
  $('sound').setAttribute('aria-pressed',String(!muted));
}
function add(i,x,y,a=0){
  const s=silhouettes[i];
  const b=Bodies.fromVertices(x,y,s.v.map(v=>({...v})),{
    friction:.26,frictionStatic:.48,frictionAir:.012,restitution:.16,
    slop:.025,sleepThreshold:36
  },true,.001,.01,.001);
  Body.setAngle(b,a);
  const dx=Math.max(2-b.bounds.min.x,Math.min(0,W-2-b.bounds.max.x));
  if(dx||b.bounds.max.y>H-2)Body.translate(b,{x:dx,y:Math.min(0,H-2-b.bounds.max.y)});
  b.level=i;b.born=clock;b.flash=0;
  people.add(b);Composite.add(world,b);return b;
}
function remove(b){people.delete(b);Composite.remove(world,b)}
function collide({pairs}){
  for(const p of pairs){
    const a=p.bodyA.parent,b=p.bodyB.parent;
    if(a===b||a.level===undefined||a.level!==b.level)continue;
    contacts.push([a,b]);
  }
}
function start(){
  if(engine)Engine.clear(engine);
  engine=Engine.create({enableSleeping:true,positionIterations:9,velocityIterations:7});
  engine.gravity.y=1.72;world=engine.world;
  Composite.add(world,[
    Bodies.rectangle(-30,H/2,60,H+500,{isStatic:true}),
    Bodies.rectangle(W+30,H/2,60,H+500,{isStatic:true}),
    Bodies.rectangle(W/2,H+35,W+150,70,{isStatic:true})
  ]);
  people=new Set();contacts=[];clock=score=combos=charge=danger=ready=0;
  lastMerge=-1e4;flashes=[];armed=false;held=null;mode='play';aim=W/2;
  current=1;next=0;winTime=0;confetti=[];rockets=[];
  party.getContext('2d').clearRect(0,0,screenW,screenH);
  $('modal').hidden=true;toast('');
  // Leave a matching face below the first drop.
  const seed=[[4,48,-.12],[0,116,.18],[2,165,-.16],[1,216,.06],[3,284,-.12],[0,347,.08],[2,392,.15]];
  for(const [i,x,a] of seed)add(i,x,H-60,a);
  for(let i=0;i<115;i++)Engine.update(engine,step);
  for(const b of people)b.born=-2000;
  Events.on(engine,'collisionStart collisionActive',collide);
  hud();draw();
}
function aimAt(x){
  const s=silhouettes[current];aim=clamp(x,s.c.x+3,W-(s.w-s.c.x)-3);
}
function drop(){
  if(mode!=='play'||clock<ready||armed)return;
  const b=add(current,aim,top);Body.setVelocity(b,{x:0,y:2.2});
  pop(390,140,.09,.048);
  current=next;
  next=pick(score<130?[0,0,0,1,1,2,2]:[0,0,1,1,1,2,2,2,3,3,3,4]);
  ready=clock+380;aimAt(aim);hud();
}
function shakeLoose(){
  for(const b of people)Matter.Sleeping.set(b,false);
}
function burst(x,y,label,hot=false){
  const sparks=Array.from({length:motion?18:4},()=>{
    const a=rand(0,Math.PI*2),sp=rand(33,165);
    return [sp*Math.cos(a),sp*Math.sin(a),pick(['#ff5830','#ffc80b','#ff9430','#ff7490','#fff'])];
  });
  flashes.push({x,y,label,hot,sparks,t:clock});
}
function merge(a,b){
  const i=a.level+1,x=(a.position.x+b.position.x)/2,y=(a.position.y+b.position.y)/2;
  remove(a);remove(b);shakeLoose();
  const fresh=add(i,x,y,clamp((a.angle+b.angle)*.16,-.28,.28));
  Body.setVelocity(fresh,{x:0,y:-1.45});
  fresh.flash=clock+220;
  combos=clock-lastMerge<1450?combos+1:1;lastMerge=clock;
  const points=5*(2**i)+5*(combos-1);
  score+=points;
  const prev=charge;
  charge=Math.min(cap,charge+(combos>1?2:1));
  if(prev<cap&&charge===cap)toast('烟花就绪',900);
  if(score>best){best=score;save('best',best)}
  burst(x,y,combos>1?combos+' 连合  +'+points:'+'+points,combos>=3);
  pop(360+i*70,740+i*90,.18,.09);
  danger=Math.max(0,danger-600);hud();
  if(i===last){dialog('win');return}
}
function tick(){
  clock+=step;
  contacts.length=0;
  Engine.update(engine,step);
  for(const [a,b] of contacts){
    if(mode!=='play')return;
    if(people.has(a)&&people.has(b)&&a.level<last)merge(a,b);
  }
  let full=false;
  for(const b of people){
    if(b.position.y>H+90||b.position.x< -80||b.position.x>W+80){
      Body.setPosition(b,{x:clamp(b.position.x,105,W-105),y:130});
      Body.setVelocity(b,{x:0,y:0});
    }
    if(b.bounds.min.y<limit&&clock-b.born>850&&b.velocity.y<1.8)full=true;
  }
  danger=full?danger+step:Math.max(0,danger-3*step);
  if(clock>noticeTime)$('notice').classList.remove('on');
  if(mode==='play'&&danger>2350)dialog('over');
}
function fire(x,y){
  let targets=Query.point(Array.from(people),{x,y});
  if(!targets.length){
    targets=[...people].filter(b=>Math.hypot(b.position.x-x,b.position.y-y)<26);
  }
  if(!targets.length){toast('点一下要消除的人物');return}
  const b=targets[0];burst(b.position.x,b.position.y,'砰！',true);
  remove(b);shakeLoose();armed=false;charge=0;danger=0;toast('');hud();bang();
}
function dialog(type){
  mode=type;held=null;armed=false;toast('');
  const win=type==='win',over=type==='over';
  $('modal').hidden=false;$('modal').classList.toggle('win',win);
  $('hero').hidden=!win&&!over;$('hero').src=win?pictures[last].src:'away.webp';
  $('msg').textContent=win?'大牢李驾到！':over?'装不下啦！':'重新开始？';
  $('result').textContent=win?'2027 元旦快乐！ · '+score+' 分':over?'本局 '+score+' 分':'';
  $('again').textContent=win||over?'再来一局':'重新开始';
  $('back').hidden=over||win;
  if(win){
    winTime=performance.now();
    fireworks(true);bang();
  }else if(over)pop(450,82,.44);
}
function resume(){mode='play';$('modal').hidden=true;hud()}
$('reset').onclick=()=>{if(mode==='play')dialog('reset');else if(mode==='reset')resume();else start()};
$('back').onclick=resume;
$('again').onclick=start;
$('sound').onclick=()=>{muted=!muted;save('mute',+muted);wake();pop(550,860);hud()};
$('boom').onclick=()=>{
  if(mode!=='play')return;
  wake();
  if(charge<cap){toast('再攒 '+(cap-charge)+' 格，点掉一个人物');return}
  armed=!armed;toast(armed?'点一下要消除的人物':'',armed?6000:0);hud();
};
function xy(e){
  const r=board.getBoundingClientRect();
  return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];
}
board.onpointerdown=e=>{
  if(mode!=='play'||held!==null||e.button!==0)return;
  wake();held=e.pointerId;board.setPointerCapture(e.pointerId);
  if(!armed)aimAt(xy(e)[0]);
};
board.onpointermove=e=>{
  if(mode!=='play'||armed)return;
  if(held===e.pointerId||e.pointerType==='mouse'&&held===null)aimAt(xy(e)[0]);
};
board.onpointerup=e=>{
  if(held!==e.pointerId)return;held=null;
  const [x,y]=xy(e);
  if(y< -20||y>H+20||mode!=='play')return;
  if(armed){fire(x,y);return}
  aimAt(x);drop();
};
board.onlostpointercapture=board.onpointercancel=e=>{if(held===e.pointerId)held=null};
window.addEventListener('keydown',e=>{
  if(e.target.tagName==='BUTTON'&&e.code==='Space')return;
  if(e.code==='Escape'){
    if(mode==='reset')resume();
    if(armed){armed=false;toast('');hud()}
    return;
  }
  if(mode!=='play')return;
  if(e.code==='ArrowLeft')aimAt(aim-12);
  else if(e.code==='ArrowRight')aimAt(aim+12);
  else if(e.code==='Space'&&!e.repeat){wake();drop()}
  else return;
  e.preventDefault();
});
function endpoint(x){
  let y=H;
  for(const b of people){
    for(const piece of b.parts.length>1?b.parts.slice(1):[b]){
      const v=piece.vertices;
      for(let j=0;j<v.length;j++){
        const p=v[j],q=v[(j+1)%v.length];
        if((x>=p.x)!==(x>=q.x))y=Math.min(y,p.y+(x-p.x)*(q.y-p.y)/(q.x-p.x));
      }
    }
  }
  return y;
}
function draw(){
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,W,H);
  const show=clock>=ready&&!armed;
  $('points').style.opacity=show&&aim<123?'.14':'1';
  $('next').style.opacity=show&&aim>285?'.14':'1';
  ctx.save();
  if(danger>30){
    ctx.fillStyle='rgba(253,64,13,'+(.07+.05*Math.sin(clock/105))+')';
    ctx.fillRect(0,0,W,limit);
  }
  ctx.strokeStyle=danger>0?'#f33418':'#f69555';ctx.lineWidth=danger>0?3:1.8;
  ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(0,limit);ctx.lineTo(W,limit);ctx.stroke();
  ctx.restore();
  if(show){
    const end=endpoint(aim)-9;
    ctx.save();ctx.strokeStyle='#f9993b';ctx.lineCap='round';ctx.lineWidth=3;
    ctx.setLineDash([1,10]);ctx.lineDashOffset=motion?-clock/54:0;
    ctx.beginPath();ctx.moveTo(aim,top+16);ctx.lineTo(aim,Math.max(top+18,end-10));ctx.stroke();
    if(end>limit){
      ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(aim-6,end-6);ctx.lineTo(aim,end);ctx.lineTo(aim+6,end-6);ctx.stroke();
    }
    ctx.restore();
  }
  for(const b of people){
    const u=b.flash>clock&&motion?(b.flash-clock)/220:0;
    stamp(b.level,b.position.x,b.position.y,b.angle,1+.16*Math.sin(u*Math.PI)-.2*u**5);
  }
  if(show)stamp(current,aim,top+(motion?1.5*Math.sin(clock/280):0));
  if(danger>150){
    ctx.fillStyle='#d22b12';ctx.font='900 22px Arial';ctx.textAlign='center';
    ctx.fillText(Math.ceil((2350-danger)/1000),210,limit+28);
  }
  flashes=flashes.filter(o=>clock-o.t<780);
  for(const o of flashes){
    const t=(clock-o.t)/780;
    ctx.save();ctx.globalAlpha=Math.min(1,2-2*t);
    for(const [vx,vy,c] of o.sparks){
      ctx.fillStyle=c;ctx.beginPath();ctx.arc(o.x+vx*t,o.y+vy*t+98*t*t,3.5*(1-t),0,7);ctx.fill();
    }
    const x=clamp(o.x,75,W-75),y=o.y-43-53*t;
    if(o.hot&&tenor.naturalWidth)ctx.drawImage(tenor,x-23,y-70,46,59);
    ctx.font='bold 21px "Microsoft YaHei", sans-serif';ctx.textAlign='center';ctx.lineWidth=5;
    ctx.strokeStyle='#fff8d7';ctx.strokeText(o.label,x,y);
    ctx.fillStyle='#ed431c';ctx.fillText(o.label,x,y);ctx.restore();
  }
}
let confetti=[],rockets=[],lastBurst=0,screenW=0,screenH=0;
function spark(c,x,y,r){
  c.beginPath();c.moveTo(x,y-r);
  c.quadraticCurveTo(x+r*.13,y-r*.14,x+r*.78,y);
  c.quadraticCurveTo(x+r*.13,y+r*.14,x,y+r);
  c.quadraticCurveTo(x-r*.13,y+r*.14,x-r*.78,y);
  c.quadraticCurveTo(x-r*.13,y-r*.14,x,y-r);c.fill();
}
function resize(){
  const w=screenW=innerWidth,h=screenH=innerHeight,d=Math.min(devicePixelRatio||1,2);
  for(const el of [sky,party]){
    el.width=w*d;el.height=h*d;el.getContext('2d').scale(d,d);
  }
  const c=sky.getContext('2d');
  for(const [px,py,size] of [[.205,.34,.092],[.806,.48,.108],[.89,.79,.046],[.09,.65,.05]]){
    const x=w*px,y=h*py,r=Math.min(w,h)*size;
    c.save();c.translate(x,y);c.lineCap='round';
    for(let i=0;i<32;i++){
      c.rotate(Math.PI/16);const l=i%2?.72:1;
      c.lineWidth=i%2?1.6:2.6;c.strokeStyle='#ffde814f';c.fillStyle='#ffdf7c89';
      c.beginPath();c.moveTo(r*.22,0);c.lineTo(r*l*.8,0);c.stroke();
      c.beginPath();c.arc(r*l,0,i%2?1.7:2.3,0,7);c.fill();
    }
    c.restore();
  }
  for(let i=0;i<52;i++){
    c.save();c.translate(rand(0,w),rand(0,h));c.fillStyle=pick(['#ffec9ccc','#ffb644c9','#ffd56aaa','#ffeaaa77']);
    if(i%3===0)spark(c,0,0,rand(4,11));else{c.rotate(rand(-1.2,1.2));c.fillRect(0,0,rand(2,4),rand(5,11))}c.restore();
  }
}
function fireworks(first){
  lastBurst=performance.now();
  const colors=['#ffec5b','#fffde1','#ff773e','#ff5091','#77ffee','#ffe882'];
  const n=first?5:1;
  for(let i=0;i<n;i++){
    const x=screenW*(first?[.12,.84,.29,.67,.5][i]:pick([rand(.06,.34),rand(.68,.94)])),y=screenH*rand(.08,.54);
    const c=pick(colors);
    for(let j=0;j<55;j++){
      const a=2*Math.PI*j/55,sp=rand(72,240);
      rockets.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,c:j%3?c:'#fffbd4',age:0});
    }
  }
  const total=first?150:22;
  for(let i=0;i<total;i++)confetti.push({x:rand(0,screenW),y:rand(-.48*screenH,0),v:rand(110,340),a:rand(0,6),c:pick(colors)});
}
function celebrate(t,dt){
  const c=party.getContext('2d');c.clearRect(0,0,screenW,screenH);
  if(mode!=='win'||!motion)return;
  if(t-winTime<4900&&t-lastBurst>420){fireworks(false);if(t-winTime<2100)bang()}
  rockets=rockets.filter(p=>p.age<1.08);
  c.lineCap='round';
  for(const p of rockets){
    p.age+=dt;const a=p.age;
    c.globalAlpha=Math.max(0,1-a*.92);c.strokeStyle=p.c;c.lineWidth=2.6;
    c.beginPath();c.moveTo(p.x,p.y);p.x+=dt*p.vx;p.y+=dt*p.vy;
    c.lineTo(p.x+p.vx*.037,p.y+p.vy*.037);c.stroke();
    p.vx*=Math.exp(-dt*1.4);p.vy=p.vy*Math.exp(-dt*1.4)+dt*122;
  }
  c.globalAlpha=1;confetti=confetti.filter(p=>p.y<screenH+10);
  for(const p of confetti){
    p.a+=dt*3;p.x+=Math.cos(p.a)*dt*51;p.y+=p.v*dt;
    c.save();c.translate(p.x,p.y);c.rotate(p.a);c.fillStyle=p.c;c.fillRect(-3,-5,6,11*Math.cos(p.a*2));c.restore();
  }
}
let prev=0,acc=0;
function frame(t){
  const delta=clamp(t-prev,0,55);prev=t;
  if(!document.hidden){
    if(mode==='play'){
      acc+=delta;
      while(acc>=step&&mode==='play'){tick();acc-=step}
      draw();
    }
    if(mode==='win'||confetti.length||rockets.length)celebrate(t,delta/1000);
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{held=null;prev=performance.now()});
resize();
Promise.all(pictures.map((im,i)=>im.decode().then(()=>prepare(i)))).then(()=>{
  start();requestAnimationFrame(frame);
}).catch(()=>toast('图片未加载，请刷新'));
})();
