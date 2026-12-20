'use strict';
// Trace the current skeleton, including the swinging arms, both legs and the animated skull.
const links=[[1,3,.16,0],[3,4,.176,0],[4,5,.132,0],[8,9,.068,1],[9,10,.056,1],[27,28,.068,1],[28,29,.056,1],[45,46,.092,2],[46,47,.069,2],[49,50,.092,2],[50,51,.069,2]];
function socket(e,j){
 const k=j*12,m=e.global,x=m[k+3],z=m[k+11];
 return [e.x+cos(e.look)*x+sin(e.look)*z,m[k+7],e.z-sin(e.look)*x+cos(e.look)*z]
}
function traceSkeleton(o,v,far){
 let foe=null,zone=-1,bone=-1;
 for(let e of mobs){
  if(e.hp<=0)continue;
  let q=[e.x-o[0],.93-o[1],e.z-o[2]],d=dot(q,v);
  if(d< -1.3||d>far+1.3||dot(q,q)-d*d>2.2)continue;
  function sphere(p,r,id,j=6){
   const a=sub(p,o),s=dot(a,v),sq=r*r-dot(a,a)+s*s;
   if(s<=0||sq<0)return;
   const t=s-sqrt(sq);
   if(t>=0&&t<far){foe=e;zone=id;bone=j;far=t}
  }
  sphere(headTarget(e),.145,3);
  const cache={};
  for(let [j,k,r,id] of links){
   let a=cache[j]??=socket(e,j),b=cache[k]??=socket(e,k),n=Math.ceil(hypot(...sub(b,a))/r);
   for(let i=0;i<=n;i++)sphere(mix3(a,b,i/max(1,n)),r,id,j)
  }
 }
 return {foe,zone,far,bone}
}
let flare=null,particles=[],marks=[],lastHit=0;
function cleanEffects(){flare=null;particles=[];marks=[];lastHit=0}
function particle(p,v,c,r,ttl,kind){particles.push({p,v,c,r,ttl,kind,age:0,spin:random()*TAU});if(particles.length>145)particles.shift()}
function impact(o,v,hit){
 const {foe,zone,far}=hit;
 let pt=add(o,mul(v,far)),axes=basis(P.yaw,P.pitch,0);
 particle(add(add(o,mul(axes[0],.097)),add(mul(axes[2],.36),mul(axes[1],-.074))),add(mul(axes[0],1.58),mul(Y,1.81)),[.83,.603,.26],.008,2.14,'case');
 if(far>=51.99)return;
 let h=pt[1],ground=h<.012;
 if(!foe&&!ground){
  const bounds=solids.find(([x,z,X,Z,y])=>pt[0]>=x-.008&&pt[0]<=X+.008&&pt[2]>=z-.008&&pt[2]<=Z+.008&&h<=y+.008);
  if(bounds){
   let [x,z,X,Z,y]=bounds;
   ground=abs(h-y)<.007;
   let a=ground?[1,0,0]:min(abs(x-pt[0]),abs(X-pt[0]))<.008?[0,0,1]:[1,0,0];
   marks.push({p:sub(pt,mul(v,.009)),a,b:ground?[0,0,1]:Y,r:.038});
   if(marks.length>36)marks.shift()
  }
 }
 if(foe){
  wound(foe,zone==3?4:1);
  foe.hitBone=hit.bone;
  foe.hitSide=(hit.bone==8||hit.bone==9||hit.bone==45||hit.bone==46)?-1:1;
  if(zone==2){foe.limp=4.6;foe.badSide=foe.hitSide}
  if(zone==1)foe.delay=max(foe.delay,1.4);
  if(foe.hp<=0){
   foe.recoil=null;
   foe.fall34={vx:v[0]*1.7,vz:v[2]*1.7,age:0,
    pitch:clamp(v[0]*sin(foe.look)+v[2]*cos(foe.look),-1,1),
    roll:clamp(v[0]*cos(foe.look)-v[2]*sin(foe.look),-1,1)};
  }else foe.recoil=[v[0],v[2],.12];
  marker=zone==3?.25:.14
 }else fxAt34(ground?'splash':'chip',{x:pt[0],z:pt[2]},.86,Math.max(.05,pt[1]));
 for(let i=0;i<(foe?13:9);i++){
  const speed=foe?.9:1.66;
  const m=[(random()-.5)*2.9-speed*v[0],random()*1.94+.12,(random()-.5)*2.9-speed*v[2]];
  let shade=foe?[.31,.026,.01]:ground?[.46,.56,.58]:[.64,.588,.49];
  particle(sub(pt,mul(v,.034)),m,mul(shade,.65+.64*random()),.005+.013*random(),.18+random()*.39,'chip')
 }
}
function stepEffects(dt){
 stepFlare(dt);
 for(let i=particles.length-1;i>=0;i--){
  const a=particles[i];a.age+=dt;
  if(a.age>a.ttl){particles.splice(i,1);continue}
  a.v[1]-=9.81*dt;
  for(let k=0;k<3;k++)a.p[k]+=a.v[k]*dt;
  if(a.p[1]<a.r){
   if(a.kind!='case'){particles.splice(i,1);continue}
   if(abs(a.v[1])>1.38)fxSound('brass',.26,a.v[0]*.4);
   a.p[1]=a.r;a.v[1]*=-.38;a.v[0]*=.68;a.v[2]*=.68
  }
 }
}
function drawEffects(){
 if(flare)drawFlare();
 for(const a of particles){
  const q=a.spin+12*a.age,r=a.r;
  if(a.kind=='case'){
   let v=mul([cos(q),sin(q)*min(1,abs(a.v[1])),.48],r*1.55);
   rod(sub(a.p,v),add(a.p,v),r,a.c,7,r,6)
  }else{
   const l=[r*cos(q),r*sin(q),r*.61],b=[r*.4,r*sin(q+1),-r];
   quad(sub(a.p,l),sub(a.p,b),add(a.p,l),add(a.p,b),a.c,8)
  }
 }
 for(let m of marks){
  function hole(r,c){
   let p=add(m.p,mul(m.a,r));
   for(let i=1;i<=8;i++){
    const t=i*TAU/8,q=add(m.p,add(mul(m.a,cos(t)*r),mul(m.b,sin(t)*r)));
    quad(m.p,p,q,q,c,8);p=q
   }
  }
  hole(m.r,black)
 }
}
// Short swept segments keep a fast throw from passing through thin walls.
function castFlare(){
 if(flare){tell('Já há um sinalizador aceso.',1);return}
 if(!P.flares){tell('Sem sinalizadores');return}
 if(P.load||P.strike)return;
 P.flares--;fxSound('swing',.55);
 flare={p:[P.x,P.y,P.z],v:mul(basis(P.yaw,clamp(P.pitch+.23,-.74,.71),0)[2],10.3),
  ttl:11,pulse:0,hiss:0,angle:P.yaw+.52};
 tell('Sinalizador aceso. Afaste-se em silêncio.',2.3)
}
// Measure the closest blocker and its height once, at rest.
function flareHorizon(p){
 const table=new Float32Array(384);
 for(let i=0;i<192;i++){
  let angle=i*TAU/192,dx=sin(angle)||1e-7,dz=cos(angle)||1e-7;
  let r=25,h=0;
  for(let [x,z,X,Z,y] of solids){
   if(y<=p[1]+.105)continue;
   let a=(x-p[0])/dx,b=(X-p[0])/dx,c=(z-p[2])/dz,d=(Z-p[2])/dz;
   let q=max(0,min(a,b),min(c,d));
   if(q<r&&q<=min(max(a,b),max(c,d))){r=q;h=y}
  }
  table[i*2]=r;table[i*2+1]=h
 }
 return table
}
function setFlare(g,U,data){
 g.uniform4fv(U('flarePoint'),data);
 g.uniform1f(U('smokeHeight'),flare?.goal?min(2.09,.01+(flare.landed-flare.ttl)*1.55):0);
 if(flare?.polar)g.uniform4fv(U('polar[0]'),flare.polar)
}
function flareData(){
 if(!flare)return [0,0,0,0];
 let {p,ttl}=flare;
 return [p[0],p[1]+.105,p[2],clamp(ttl*.76)*clamp((11-ttl)*3.3)*(1.26+.091*sin(47*ttl)+.058*sin(73*ttl))]
}
function stepFlare(dt){
 const f=flare;if(!f)return;
 f.ttl-=dt;if(f.ttl<=0){flare=null;return}
 for(let t=dt;t>0&&!f.goal;t-=1/120){
  let h=min(t,1/120);
  f.v[1]-=h*9.81;
  let delta=mul(f.v,h),len=hypot(...delta),dir=unit(delta);
  let d=ray(f.p,dir,len+.04);
  if(dir[1]<0)d=min(d,-f.p[1]/dir[1]);
  if(!exterior&&dir[1]>0)d=min(d,(3.92-f.p[1])/dir[1]);
  if(d>=len+.04){f.p=add(f.p,delta);continue}
  // Distinguish a landing from a vertical surface before killing lateral speed.
  const q=add(f.p,mul(dir,d+.0001));
  const top=solids.find(([x,z,X,Z,y])=>q[0]>=x&&q[0]<=X&&q[2]>=z&&q[2]<=Z&&abs(q[1]-y)<.0005);
  if(dir[1]<0&&(top||q[1]<.001)){
   f.p=[q[0],(top?top[4]:0)+.034,q[2]];
   f.goal=cell(nearest(point(q[0],q[2])));
   f.landed=f.ttl;f.polar=flareHorizon(f.p);fxSound('brass',.34)
  }else f.v=[0,min(0,f.v[1]),0]
 }
 let at=point(f.p[0],f.p[2]);
 if((f.hiss-=dt)<=0){
  f.hiss=.32;let vol=clamp(2.7/max(1,dist(P,at)))*clamp(f.ttl);
  fxSound('flare',vol*(sees(P,at,P.y,f.p[1]+.11)?1:.32),sin(dirTo(P,at)-P.yaw))
 }
 if(f.goal&&(f.pulse-=dt)<=0){
  f.pulse=1.18;noise(f.goal,12,2.4)
 }
}
function drawFlare(){
 let {p,ttl,angle}=flare;
 const b=add(p,[.19*sin(angle),0,.19*cos(angle)]),tip=add(p,[0,.075,0]);
 rod(b,p,.027,[.67,.083,.044],7);rod(p,tip,.031,[1,.44,.1],4,.018);
 for(let i=0;i<19;i++){
  let t=(i*.618+(11-ttl)*2.3)%1,a=i*23;
  function spark(s){return add(tip,[s*.23*cos(a)+.114*s*s,s*(1.12+.36*sin(a))-.91*s*s,s*.22*sin(a)])}
  rod(spark(t),spark(t+.043),.006*(1-t),[1,.43+.39*(1-t),.13],4,.001,3)
 }
}
