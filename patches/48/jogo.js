'use strict';
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z),point=(x,z)=>({x,z}),dirTo=(a,b)=>atan2(b.x-a.x,b.z-a.z),angleDiff=(a,b)=>atan2(sin(a-b),cos(a-b));
function blocked(x,z,r=.28){
 return solids.some(box=>{
  const [l,b,h,t]=box.local||box;
  if(box.turn){
   const [cx,cz,c,s]=box.turn,dx=x-cx,dz=z-cz;
   return touches(c*dx-s*dz,s*dx+c*dz,l,b,h,t,r)
  }
  return touches(x,z,l,b,h,t,r)
 })
}
function touches(x,z,l,b,h,t,r){
 if(x<l-r||x>h+r||z<b-r||z>t+r)return false;
 const dx=max(l-x,x-h,0),dz=max(b-z,z-t,0);
 return r===0||dx*dx+dz*dz<r*r
}
function walk(a,dx,dz){
 if(!blocked(a.x+dx,a.z))a.x+=dx;
 if(!blocked(a.x,a.z+dz))a.z+=dz
}
function ray(o,v,far){
 for(let box of solids){
 let [x,z,X,Z,h]=box.local||box;
 let u=o,w=v;
 if(box.turn){
   const [cx,cz,c,s]=box.turn,dx=o[0]-cx,dz=o[2]-cz;
   u=[c*dx-s*dz,o[1],s*dx+c*dz];w=[c*v[0]-s*v[2],v[1],s*v[0]+c*v[2]]
 }
 {let o=u,v=w;
 let a=(x-o[0])/(v[0]||1e-8),b=(X-o[0])/(v[0]||1e-8),c=(z-o[2])/(v[2]||1e-8),d=(Z-o[2])/(v[2]||1e-8),e=(h-o[1])/(v[1]||1e-8),f=-o[1]/(v[1]||1e-8);
 let near=max(0,min(a,b),min(c,d),min(e,f)),end=min(max(a,b),max(c,d),max(e,f));
 if(near<=end)far=min(far,near)}}
 return far
}
function sees(a,b,y=1.46,h=1.46){
 let d=[b.x-a.x,h-y,b.z-a.z],l=hypot(...d);
 return ray([a.x,y,a.z],unit(d),l)>=l-.015
}
let W,H,grid,origin;
const cell=i=>point(i%W*.4-origin,floor(i/W)*.4-4);
function nav(out){
 exterior=out;solids=out?(military?camp:district).blocks:blocksInside;
 W=out?(military?135:91):47;H=out?167:89;origin=out?(military?26.8:18):9.2;
 grid=Array.from({length:W*H},(_,i)=>{
  let {x,z}=cell(i);
  return (out?(abs(x)<(military?25.17:16.75)&&z>-2.22&&z<61.55):(abs(x)<8.8&&z>-3.65&&z<30.8&&(z>4.35||abs(x)<2.73)))&&!blocked(x,z,.318)
 });
}
function nearest(q){
 let col=Math.round((q.x+origin)/.4),row=Math.round((q.z+4)/.4);
 if(col>=0&&col<W&&row>=0&&row<H&&grid[row*W+col])return row*W+col;
 let best=Infinity,j=0;
 for(let k=0;k<grid.length;k++)if(grid[k]){let r=dist(cell(k),q);if(r<best){j=k;best=r}}
 return j
}
// 0.33: A* with reusable typed scratch storage and bounded grid neighbours.
let navScratch33;
function path(a,b){
 const start=nearest(a),end=nearest(b),n=grid.length;
 if(!grid[start]||!grid[end]||start===end)return [];
 if(!navScratch33||navScratch33.grid!==grid){
  navScratch33={grid,seen:new Uint32Array(n),cost:new Int32Array(n),parent:new Int32Array(n),stamp:0};
 }
 const s=navScratch33;
 if(s.stamp===0xffffffff){s.seen.fill(0);s.stamp=0;}
 const stamp=++s.stamp,heap=[];
 const heuristic=k=>abs(k%W-end%W)+abs(floor(k/W)-floor(end/W));
 const less=(a,b)=>a.f<b.f||(a.f===b.f&&a.h<b.h);
 function push(k,g){
  const h=heuristic(k),v={k,g,h,f:g+h};let i=heap.length;heap.push(v);
  while(i){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=v;
 }
 function pop(){
  const first=heap[0],last=heap.pop();if(heap.length){let i=0;
   while(2*i+1<heap.length){let j=2*i+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;
    if(!less(heap[j],last))break;heap[i]=heap[j];i=j;}heap[i]=last;
  }return first;
 }
 s.seen[start]=stamp;s.cost[start]=0;s.parent[start]=-1;push(start,0);
 while(heap.length){
  const {k,g}=pop();if(s.cost[k]!==g)continue;
  if(k===end){const result=[];for(let j=end;j!==start;j=s.parent[j])result.push(cell(j));return result.reverse();}
  const col=k%W;
  for(const j of [k-W,k+W,col>0?k-1:-1,col<W-1?k+1:-1]){
   if(j<0||j>=n||!grid[j]||(s.seen[j]===stamp&&s.cost[j]<=g+1))continue;
   s.seen[j]=stamp;s.cost[j]=g+1;s.parent[j]=k;push(j,g+1);
  }
 }
 return [];
}
function enemy(i,...route){
 let a=route.map(q=>point(...q));return {...a[0],i,route:a,next:1,hp:3,look:dirTo(a[0],a[1]),phase:i*2,alert:0,delay:0,swing:0,hit:0,dead:0,attention:0,repath:0,plan:[],step:0,pace:0}
}
let P,mobs,items,clock,notice,timeout,objective,keys={},aimHeld=false,mode='menu',comfort=1,quality=1,sens=1,marker=0,shake=0,task,dropTime,noiseTime,breathTime,won=0,turn=0;
let checkpoint=null;
function reset(){
 military=false;film=null;nav(false);checkpoint=null;cleanEffects();rescue=null;
 clock=timeout=marker=shake=won=turn=0;dropTime=2;noiseTime=0;breathTime=0;
 P={dodge:0,recover:0,viewYaw:0,viewPitch:-.065,bodyYaw:0,bodyPitch:-.065,lastYaw:0,lastPitch:-.065,freeX:0,freeY:0,gait:0,x:0,z:-.74,y:1.46,yaw:0,pitch:-.065,roll:0,vx:0,vz:0,phase:0,aim:0,run:0,crouch:false,hp:100,stamina:1,ammo:5,reserve:4,med:1,bottles:2,flares:2,powered:false,torch:true,load:0,strike:0,kick:0,cool:0,hurt:0,sway:0,kills:0,step:0};
 mobs=[enemy(0,[.78,9.61],[5.24,10.53],[5.28,15.94],[.03,15.65],[-3.98,10.11]),enemy(1,[-5.5,16.32],[-5.08,20.6],[-6.93,13.35],[-3.85,7.01]),enemy(2,[3.67,22.53],[2.07,24.18],[1.66,28.6],[-2.18,28.61],[-1.41,23.25])];
 items=[{x:7.42,z:12,y:1.34,kind:'switch',label:'Religar as bombas'},{x:0,z:30.52,y:1.28,kind:'door',label:'Abrir a saída'},{x:2.02,z:2.46,y:.98,kind:'ammo',label:'Pegar 4 cartuchos'},{x:-5.01,z:14.13,y:.99,kind:'med',label:'Pegar curativo'},{x:.62,z:21.3,y:1,kind:'ammo',label:'Pegar 4 cartuchos'},{x:-1.09,z:26.2,y:1.42,kind:'med',label:'Pegar curativo'}];
 keys={};aimHeld=false;notice='';objective='Religue o painel laranja à direita do setor 01';task=null
}
function surface(save=null){
 // Save inventory at the transition. On retries, restore a clean encounter.
 if(save)Object.assign(P,save.player),clock=save.time;
 else checkpoint={player:{...P},time:clock};
 military=false;nav(true);cleanEffects();rescue=null;checkpoint=save||checkpoint;
 Object.assign(P,{x:0,z:.24,y:1.46,yaw:0,bodyYaw:0,viewYaw:0,lastYaw:0,freeX:0,freeY:0,
  pitch:0,viewPitch:0,lastPitch:0,bodyPitch:0,roll:0,torch:false,run:0,aim:0,crouch:false,exhaust:false,
  vx:0,vz:0,driftX:0,driftY:0,speedX:0,speedY:0,tuck:0,stamina:1,load:0,strike:0,hurt:0,kick:0,dodge:0,recover:0,radio:false});
 keys={};task=null;aimHeld=false;turn=shake=marker=noiseTime=0;dropTime=1;breathTime=0;
 let group=(role,hp,...route)=>({...enemy(mobs.length,...route),role,hp,listen:0,flank:0});
 mobs=[];
 mobs.push(group('runner',3,[1.17,14.71],[-1.2,13.1],[.09,18.99]));
 mobs.push(group('hunter',3,[13,16.8],[12,18.4],[10.11,9],[14.6,8]));
 mobs.push(group('echo',4,[-4.42,21.07],[-7.3,24],[-3,26.9],[1.8,25]));
 mobs.push(group('runner',3,[4,33],[6.78,26.51],[.72,27.1]));
 mobs.push(group('hunter',3,[-6.88,35.56],[-6.14,42.35],[-2.4,35.2]));
 mobs.push(group('echo',4,[.64,44.62],[-4.01,45.4],[.26,40.42]));
 mobs.push(group('runner',3,[-3.64,53.19],[.73,50.8],[3.66,56.4]));
 mobs.push(group('hunter',3,[6.49,55.71],[4.22,59.23],[-1.7,57.1]));
 items=[
  {kind:'cell',label:'Pegar bateria do rádio',x:11.12,z:6.48,y:1.31},
  {kind:'help',label:'Chamar resgate',x:0,z:58.91,y:1.26},
  ...[[-1.16,58.89,1.16,'ammo'],[1.16,58.89,1.16,'med'],[13.58,6.46,1.24,'med'],[-11.76,6.45,1.24,'ammo'],[-11.36,11.35,1.27,'med'],[1.3,9.87,.967,'ammo'],[-2.56,42,1.04,'ammo'],[1.48,30,.984,'med'],[-1.21,55,1,'ammo']].map(([x,z,y,kind])=>({x,z,y,kind,label:kind=='med'?'Pegar curativo':'Pegar 4 cartuchos'}))
 ];
 objective='Pegue a bateria no balcão da farmácia à direita';
 tell('Rua das Figueiras    /    Agache no mato alto para se esconder.',4.8);
 if(save?.stage==2){
  Object.assign(P,{x:0,z:57.66,bodyYaw:PI,viewYaw:PI,yaw:PI,lastYaw:PI,radio:true});
  mobs.forEach((e,i)=>{if(save.cleared[i]){e.hp=0;e.dead=1}});
  items.forEach((a,i)=>a.gone=save.taken[i]);
  signalRescue()
 }
 if(!save&&typeof rememberPoint=='function')rememberPoint(checkpoint);
 if(typeof ambienceMode=='function')ambienceMode()
}
function concealed(){
 return exterior&&!military&&P.crouch&&!P.torch&&cover.some(([x,z,r])=>hypot(x-P.x,z-P.z)<r)
}
reset();
function tell(msg,t=2.42){notice=msg;timeout=t}
function scan(){
 let found=null,best=2.34;
 for(let a of items){
 let d=dist(a,P);
 if(a.gone||d>best||abs(angleDiff(dirTo(P,a),P.yaw))>1.22&&d>.62)continue;
 if(a.kind!='switch'&&a.kind!='door'&&d>1.65)continue;
 if(!sees(P,a,P.y,a.y+.06)&&d>1.07)continue;
 found=a;best=d}
 return found
}
function useItem(){
 let a=scan();if(!a){tell(objective);return}
 if(a.kind=='switch'){
 P.powered=true;objective='Atravesse o setor 02 e abra a porta verde';tell('Energia restabelecida. Corra até a saída!',3);noise(a,12,4);shake=.25
 }else if(a.kind=='door'){
 if(!P.powered){tell('A porta está travada. Religue o painel do setor 01.');return}
 surface()
 }else if(a.kind=='cell'){
  P.radio=true;objective='Use o rádio sob a antena no fim da avenida';
  tell('Bateria encontrada. Siga as faixas amarelas até a antena.',3.5)
 }else if(a.kind=='help'){
  if(!P.radio){tell('Falta a bateria da farmácia.');return}
  checkpoint={player:{...P},time:clock,stage:2,cleared:mobs.map(e=>e.hp<=0),taken:items.map(i=>i.gone||i==a)};
  signalRescue();
  if(typeof rememberPoint=='function')rememberPoint(checkpoint)
 }else if(a.kind=='van'){
  if(!rescue?.ready){tell('Aguarde o sinal de embarque.',1.2);return}
  embark();return
 }else if(a.kind=='file'||a.kind=='extract'){interactCamp(a);return
 }else if(a.kind=='ammo'){P.reserve+=4;tell('+4 cartuchos')}
 else{P.med++;tell('+1 curativo')}
 a.gone=true;fxSound('use')
}
// Acoustic perception: a blocked line attenuates the hearing radius.
// A recent, stronger event is not overwritten by weaker ambient footfalls.
function noise(at,r,seconds){
 if(!Number.isFinite(r)||r<=0||!Number.isFinite(seconds)||seconds<=0)return;
 for(const e of mobs){
  if(e.hp<=0)continue;
  const blind=e.role==='echo',radius=r*(blind?1.85:1),d=dist(at,e);
  if(d>=radius||(!blind&&e.alert>0))continue;
  const clear=d<.7||sees(e,at,1.25,at===P?P.y:.8);
  const audible=radius*(clear?1:(r>=12?.58:.40));
  if(d>=audible)continue;
  const strength=clamp(1-d/audible)*min(1,r/8);
  const recent=e.heard33&&clock<e.heard33.until&&e.attention>0;
  if(recent&&strength<e.heard33.strength*.70&&dist(e.heard33.goal,at)>1.2)continue;
  const goal=point(at.x,at.z),duration=seconds*(clear?1:.72);
  e.heard33={strength,goal,until:clock+min(duration,1.4)};
  if(blind&&r>=3){
   if(e.alert<=0)fxAt34('rattle',e,.63,1.35);
   e.alert=max(e.alert,duration);
  }
  e.attention=max(e.attention,duration);e.goal=goal;e.repath=0;
 }
}
function loadGun(){
 if(P.load||P.strike||P.ammo==7)return;
 if(P.reserve==0){tell('Sem munição de reserva');return}
 P.load=1.24;fxSound('load')
}
function shoot(){
 if(P.cool>0||P.load||P.strike)return;
 if(!P.ammo){fxSound('click');if(P.reserve)loadGun();else tell('Sem balas. Use V de perto.');return}
 let o=[P.x,P.y,P.z],err=.017*(1-P.aim)+.034*P.run+.018*P.kick,v=basis(P.yaw+(random()-.5)*err,P.pitch+(random()-.5)*err,0)[2];
 P.ammo--;P.cool=.228;P.kick=1;shake=.37;noise(P,23,6);fxSound('fire');P.pitch=clamp(P.pitch+.018,-1.545,1.19);
 const far=min(ray(o,v,52),v[1]<-.0001?-o[1]/v[1]:52);
 impact(o,v,traceSkeleton(o,v,far))
}
function wound(e,dmg){
 e.hitBone=null;e.cry=0;e.hp-=dmg;e.hit=hitDuration;e.swing=0;e.restartPose=true;marker=.165;fxAt34('pain',e,.65,1.35);
 if(e.hp<=0){P.kills++;e.dead=.001}
 else{e.alert=5;e.goal=point(P.x,P.z);e.repath=0}
}
function melee(){
 if(P.cool||P.strike||P.load)return;
 const target=strikeTarget();
 P.stealthIndex=target&&target.alert<=0&&abs(angleDiff(dirTo(target,P),target.look))>1.71?mobs.indexOf(target):-1;
 P.strike=.51;P.cool=.59;fxSound('swing');
}
function strikeTarget(){
 return mobs.filter(a=>a.hp>0&&dist(P,a)<1.65&&abs(angleDiff(dirTo(P,a),P.yaw))<.99&&sees(P,a,P.y,1.23)).sort((a,b)=>dist(P,a)-dist(P,b))[0];
}
function strikeContact(){
 let e=strikeTarget(),silent=e&&mobs.indexOf(e)===P.stealthIndex;
 P.stealthIndex=-1;
 if(!e)return;
 if(!silent)noise(P,5,3);else tell('Abate silencioso');
 wound(e,silent?4:1)
}
function toss(){
 if(!P.bottles){tell('Sem garrafas');return}
 P.bottles--;let v=basis(P.yaw,min(-.13,P.pitch),0)[2],o=[P.x,P.y,P.z],l=max(.25,min(10,-P.y/v[1],ray(o,v,10))-.38);
 let a=add(o,mul(v,l)),goal=cell(nearest({x:a[0],z:a[2]}));
 fxAt34('glass',goal,.75,.1);noise(goal,11,5);tell('Vidro quebrado a '+Math.round(l)+' m',1.1)
}
function action(k){
 if(k=='Space'&&!P.recover&&P.stamina>.24){
  let lateral=+!!keys.KeyD-+!!keys.KeyA,along=+!!keys.KeyW-+!!keys.KeyS;
  let a=P.bodyYaw+atan2(lateral,along||(!lateral?-1:0));
  P.evadeX=sin(a);P.evadeZ=cos(a);P.dodge=.26;P.recover=.85;P.stamina-=.24;fxSound('swing',.48);
 }
 if(k=='KeyE')useItem();
 if(k=='KeyR')loadGun();
 if(k=='KeyF'){P.torch=!P.torch;fxSound('click')}
 if(k=='KeyC'||k=='ControlLeft')P.crouch=!P.crouch;
 if(k=='KeyV')melee();if(k=='KeyQ')toss();if(k=='KeyG')castFlare();
 if(k=='KeyH'){
 if(P.med&&P.hp<100){P.med--;P.hp=min(100,P.hp+60);fxSound('use');tell('Ferimento tratado')}
 else tell(P.med?'Saúde completa':'Sem curativos')}
}
function turnToward(e,a,dt,rate){
 const diff=angleDiff(a,e.look);
 e.look+=clamp(diff*(1-exp(-dt*rate)),-dt*6.2,dt*6.2)
}
function ai(e,dt){
 const ox=e.x,oz=e.z;
 e.travel=0;
 if(e.recoil&&e.recoil[2]>0){
  const a=e.recoil,t=min(dt,a[2]);walk(e,a[0]*t,a[1]*t);a[2]-=t
 }
 e.limp=max(0,(e.limp||0)-dt);
 if(e.cry>0)e.cry=max(0,e.cry-dt);
 if(e.hp<=0){
  if(e.dead<1){
   const previous=e.dead;
   e.dead=min(1,e.dead+dt/2.15);
   if(e.fall34){
    const f=e.fall34,move=(1-Math.exp(-6*dt))/6;
    // Axis-wise sweep in short increments; never bypass existing collision.
    const steps=Math.max(1,Math.ceil(Math.hypot(f.vx,f.vz)*move/.04));
    for(let i=0;i<steps;i++){
     const x=e.x,z=e.z;walk(e,f.vx*move/steps,f.vz*move/steps);
     if(Math.abs(e.x-x)<1e-7)f.vx=0;
     if(Math.abs(e.z-z)<1e-7)f.vz=0;
    }
    f.vx*=Math.exp(-6*dt);f.vz*=Math.exp(-6*dt);
    f.age+=dt;
   }
   if(previous<.57&&e.dead>=.57)fxAt34('bodyfall',e,.9,.18);
  }
  return
 }
 let d=dist(P,e),a=dirTo(e,P),pan=sin(dirTo(P,e)-P.yaw),vol=clamp(2.4/d,.08,1);
 const blind=e.role=='echo',hunter=e.role=='hunter',fast=e.role=='runner';
 if(blind&&(e.listen-=dt)<=0){
  e.listen=2.2+random()*2.5;if(d<14)fxAt34('rattle',e,.67,1.35)
 }
 let visible=d<16&&sees(e,P,1.53,P.y),lit=P.torch&&abs(angleDiff(P.yaw,dirTo(P,e)))<.54;
 let track=visible&&(d<1.61||e.alert>0||d<(P.crouch?4.7:9.54)+(lit?4:0)&&abs(angleDiff(a,e.look))<1.09||lit&&d<5.62);
 if(blind)track=visible&&d<(P.crouch?.78:1.22);
 else if(concealed()&&d>(e.alert?3.45:1.63))track=false;
 if(hunter){
  e.flank=max(0,e.flank-dt);
  if(track&&e.alert<=0&&d>4.1){
   let side=dirTo(P,e)+(e.x<P.x?-1:1)*1.19;
   let target=cell(nearest(point(P.x+sin(side)*3.83,P.z+cos(side)*3.83)));
   if(dist(e,target)<d+3.6){e.flank=1.64;e.intercept=target}
  }
  if(d<3.62||e.flank&&dist(e,e.intercept)<.6)e.flank=0;
 }
 e.delay=max(0,e.delay-dt);e.hit=max(0,e.hit-dt);
 if(track){
  if(e.alert<=0){fxAt34('alert',e,1,1.45);if(fast){noise(e,8.34,3.85);if(d>3.54)e.cry=1.09;}e.delay=fast?.27:.5;e.repath=0}
  e.alert=3.58;e.goal=point(P.x,P.z);e.attention=0
 }else{
  if(e.alert>0&&e.alert<=dt)e.attention=max(e.attention,3.6);
  e.alert=max(0,e.alert-dt);e.attention=max(0,e.attention-dt)
 }
 const close=track&&d<1.17&&sees(e,P,1.25,P.y);
 if(e.hit>0||e.cry>0){e.pace=e.speed=0;return}
 if(e.swing>0||close){
  if(!e.swing&&!e.delay&&abs(angleDiff(a,e.look))<.54){
   e.second=e.role=='echo'||hunter&&!e.second;
   e.swing=e.second?1.66:attackDuration;e.delay=e.swing+.28;e.struck=false
  }
  e.speed=e.pace=0;
  if(!e.swing||e.swing>attackDuration*.69)turnToward(e,a,dt,10);
  if(e.swing>0){
   e.swing=max(0,e.swing-dt);
   // Peak reach occurs at frame 44/139 for the two-handed strike, 32/79 for the swipe.
   if(!e.struck&&e.swing<=(e.second?1.66*(1-44/139):attackDuration*(1-32/79))){
    e.struck=true;
    if(d<=1.29&&abs(angleDiff(a,e.look))<.84&&sees(e,P,1.25,P.y)){
     P.hp=max(0,P.hp-(blind?47:hunter?34:29));P.hurt=1;lastHit=dirTo(P,e);shake=.8;fxSound('pain');if(P.hp<=0)finishGame(false)
    }else fxAt34('swing',e,.67,1.1)
   }
  }
  return
 }
 let hunting=e.alert>0||e.attention>0,dest=hunting?(e.flank&&e.alert?e.intercept:e.goal):e.route[e.next];
 if(dist(e,dest)<.46&&!track){
  if(hunting){
   if(e.alert>0)e.attention=max(e.attention,3.4);
   e.alert=0;
   if(e.attention>0){e.look+=dt*(.9+.5*sin(clock*1.6+e.i));e.pace=e.speed=0;return}
   hunting=false
  }else e.next=(e.next+1)%e.route.length;
  dest=e.route[e.next];e.repath=0
 }
 e.repath-=dt;
 if(e.repath<=0){e.plan=path(e,dest);e.repath=.36+.045*((e.i||0)%5)}
 while(e.plan.length&&dist(e,e.plan[0])<.17)e.plan.shift();
 let goal=e.plan[0]||dest;
 if(dist(e,dest)<1.05&&sees(e,dest,.38,.38)&&!blocked((e.x+dest.x)/2,(e.z+dest.z)/2,.33))goal=dest;
 else if(e.plan.length>1){
  // Keep a shoulder-width clearance when smoothing grid corners.
  for(let i=min(7,e.plan.length-1);i>0;i--){
   const next=e.plan[i],steps=Math.ceil(dist(e,next)/.185);let ok=true;
   for(let j=1;j<=steps;j++)if(blocked(mix(e.x,next.x,j/steps),mix(e.z,next.z,j/steps),.30)){ok=false;break}
   if(ok){goal=next;break}
  }
 }
 let yaw=dirTo(e,goal);
 turnToward(e,yaw,dt,hunting?10:6.8);
 let desired=e.alert>0?(fast?3.86:hunter?3.28:blind?3.09:2.53):e.attention>0?1.66:.73;
 if(hunting)desired*=1+.065*sin(clock*2.1+e.i*1.73);
 if(e.limp)desired*=.36+.12*sin((e.cycle||0)*TAU);
 if(track)desired*=clamp((d-1.04)/.65,.23,1);
 desired*=clamp(1-abs(angleDiff(yaw,e.look))*.35,.21,1);
 e.speed=mix(e.speed||0,desired,1-exp(-dt*8.5));
 let heading=e.look+.56*angleDiff(yaw,e.look);
 walk(e,sin(heading)*e.speed*dt,cos(heading)*e.speed*dt);
 if(hypot(e.x-ox,e.z-oz)<dt*e.speed*.25&&e.plan.length){
  let b=dirTo(e,e.plan[0]);walk(e,sin(b)*e.speed*dt,cos(b)*e.speed*dt)
 }
 for(let j of mobs)if(j!=e&&j.hp>0&&dist(e,j)<.5){let q=dirTo(j,e);walk(e,sin(q)*dt,cos(q)*dt)}
 e.travel=hypot(e.x-ox,e.z-oz);e.pace=.37*e.travel/max(.00001,dt)
}
function tick(dt){
 clock+=dt;stepEffects(dt);countdown();weatherSound();timeout-=dt;marker-=dt;shake=max(0,shake-dt*2.7);dropTime-=dt;noiseTime-=dt;breathTime-=dt;
 if(dropTime<0){fxSound(exterior?'wind':'drop',.48+random()*.56,random()*2-1);dropTime=exterior?2.9+random()*3.5:.5+random()*2.4}
 for(let n of ['cool','strike','load','kick','hurt','dodge','recover']){
 let old=P[n];P[n]=max(0,old-dt*(n=='kick'?5.8:n=='hurt'?1.5:1));
 if(n=='strike'&&old>.2856&&P.strike<=.2856)strikeContact();
 if(n=='load'&&old&&!P.load){let cap=typeof sub24capacity==="function"?sub24capacity():7;let a=min(max(0,cap-P.ammo),P.reserve);P.ammo+=a;P.reserve-=a}}
 let k=n=>keys[n]?1:0,f=k('KeyW')-k('KeyS'),right=k('KeyD')-k('KeyA'),moving=hypot(f,right);
 P.yaw+=(k('ArrowRight')-k('ArrowLeft'))*dt*2.2;P.pitch=clamp(P.pitch+(k('ArrowUp')-k('ArrowDown'))*dt*1.46,-1.545,1.19);
 let fast=!!(k('ShiftLeft')&&moving&&!P.strike&&!aimHeld&&!P.crouch&&P.stamina>.02&&!P.exhaust);
 if(P.stamina<=.021)P.exhaust=true;if(P.stamina>.36)P.exhaust=false;
 P.stamina=clamp(P.stamina+dt*(fast?-.173:.132));
 if((P.stamina<.45||P.hp<35)&&breathTime<=0){fxSound('breath',.77);breathTime=1.75}
 let approach=(a,b,s)=>mix(a,b,1-exp(-dt*s));
 P.aim=approach(P.aim,aimHeld&&!P.load&&!P.strike?1:0,13);P.run=approach(P.run,+fast,8);
 followCamera(P,dt,P.aim);
 let speed=(P.crouch?1.32:fast?4.86:2.58)*(1-P.aim*.46)/max(1,moving);
 P.vx=approach(P.vx,(sin(P.bodyYaw)*f+cos(P.bodyYaw)*right)*speed,13);P.vz=approach(P.vz,(cos(P.bodyYaw)*f-sin(P.bodyYaw)*right)*speed,13);
 let ox=P.x,oz=P.z;
 if(P.dodge>0){let speed=sin(PI*P.dodge/.26)*9;walk(P,P.evadeX*dt*speed,P.evadeZ*dt*speed)}
 else walk(P,P.vx*dt,P.vz*dt);
 for(let e of mobs)if(e.hp>0&&dist(P,e)<.49){
 let ang=dirTo(e,P),push=.49-dist(P,e);walk(P,sin(ang)*push,cos(ang)*push)
 }
 let motion=hypot(P.x-ox,P.z-oz)/max(1e-8,dt);P.gait=approach(P.gait,clamp(motion/3),13);P.phase+=dt*motion*mix(3.86,2.68,P.run);
 if(P.phase>P.step&&motion>.26){if(shower(clock)>.2&&!isSheltered(P.x,P.z))fxSound('splash',P.crouch?.055:.18);P.step=P.phase+PI;fxSound('step',P.crouch?.19:fast?.82:.49,cos(P.phase)*.18)}
 if(motion>.48&&noiseTime<0){noise(P,fast?10:P.crouch?.95:3.33,2.1);noiseTime=.34}
 P.y=approach(P.y,(P.crouch?.705:1.46)-.21*sin(PI*P.dodge/.26),11);
 const clearance=ray([P.x,P.y,P.z],basis(P.yaw,P.pitch,0)[2],.75);
 P.tuck=approach(P.tuck||0,ease01((.689-clearance)/.387),17);
 P.roll=approach(P.roll,-right*.010-clamp(turn,-1,1)*.013,10);
 P.sway=approach(P.sway,clamp(turn,-1,1)*.013-right*.007,11);turn*=exp(-dt*12);
 for(let e of mobs){ai(e,dt);animate(e,dt);if(mode!='play')return}
 if(rescue?.ready&&dist(P,rescue.vehicle)<1.48&&sees(P,rescue.vehicle,P.y,1.3)){embark();return}
 if(military)updateOrders();
 task=scan()
}
