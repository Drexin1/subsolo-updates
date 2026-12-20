'use strict';
// SUBSOLO 0.20: camera clipping, shared arm pose, lighting and rain.
(() => {
 const oldBox=box;
 box=function(x,y,z,w,h,d,c,m,...rest){
  // The eye-centred 222 m cube exceeded the perspective far plane (145 m).
  if(m===39&&w===222&&h===222&&d===222)w=h=d=142;
  return oldBox(x,y,z,w,h,d,c,m,...rest);
 };
 let runBlend=0,fireBlend=0,lastPlayer=null;
 const previousTick=tick;
 tick=function(dt){
  previousTick(dt);
  if(P!==lastPlayer){lastPlayer=P;runBlend=0;fireBlend=0;}
  const target=ease01(P.run)*(1-ease01(P.aim))*(P.load||P.strike||P.crouch?0:1);
  runBlend=mix(runBlend,target,1-exp(-dt*(target>runBlend?7:12)));
  const firing=P.kick>.02;
  fireBlend=mix(fireBlend,+firing,1-exp(-dt*(firing?21:7)));
 };
 const sprint=()=>runBlend;
 const armTargets=()=>{
  const crouch=clamp((1.46-P.y)/.755),s=sprint(),down=ease01((-P.pitch-.52)/.9);
  const phase=P.phase;
  return [-1,1].map(side=>{
   const x=side*(.265+.06*crouch+.012*down);
   const y=P.y-.30+.065*crouch+(side<0?-.045*s:-.008*s);
   const z=-.075+.12*crouch-.06*down+(side<0?.065*sin(phase)*s:-.025*s);
   return [x,y,z];
  });
 };
 // Solve elbows in body space using the final visible wrist positions.
 // The bend pole keeps elbows outside the chest; unreachable targets are bounded.
 let activeElbows=null;
 const bodyAxes=()=>basis(P.bodyYaw,0,0);
 const rotate30=(v,a)=>[0,1,2].map(i=>a[0][i]*v[0]+a[1][i]*v[1]+a[2][i]*v[2]);
 const toBody30=(v,a)=>a.map(axis=>dot(sub(v,[P.x,0,P.z]),axis));
 function elbowIK30(shoulder,wrist,pole,upper,lower){
  const delta=sub(wrist,shoulder),distance=Math.hypot(...delta);
  const axis=distance>1e-6?mul(delta,1/distance):[0,0,1];
  const d=clamp(distance,Math.abs(upper-lower)+.001,upper+lower-.001);
  const along=(upper*upper-lower*lower+d*d)/(2*d);
  let bend=sub(pole,mul(axis,dot(pole,axis)));
  if(Math.hypot(...bend)<1e-5){
   const spare=Math.abs(axis[1])<.8?[0,1,0]:[1,0,0];
   bend=sub(spare,mul(axis,dot(spare,axis)));
  }
  return add(add(shoulder,mul(axis,along)),mul(unit(bend),Math.sqrt(Math.max(0,upper*upper-along*along))));
 }
 function wrist30(h,i){
  // Local grip anchors for the existing pistol/arms mesh, before the elbow blend.
  const p=i===0?[-.075,-.09,-.06]:[.10,-.105,-.045],j=i===0?12:0,b=h.bones;
  const posed=[0,1,2].map(k=>b[j+k*4]*p[0]+b[j+k*4+1]*p[1]+b[j+k*4+2]*p[2]+b[j+k*4+3]);
  return add(h.offset,rotate30(posed,h.orientation));
 }
 const oldPose=playerPose;
 function solveArms30(scene,h){
  const track=scene.track||motion17(),b=oldPose(track),{m,crouch}=track,hip=[b[15],b[19],b[23]],axes=bodyAxes();
  const fallback=armTargets();
  return [-1,1].map((side,i)=>{
   const shoulder=add(hip,[side*.19,.424-.182*crouch,.025+side*m[5]*.24]);
   const wrist=toBody30(wrist30(h,i),axes);
   const pole=[side*(.82+.15*crouch),-.9,-.34];
   const result=elbowIK30(shoulder,wrist,pole,.30,.29);
   // Keep the result clear of the torso and blend toward the prior pose.
   const e=mix3(fallback[i],result,.72);
   e[0]=side*Math.max(.22+.035*crouch,Math.abs(e[0]));
   e[1]=clamp(e[1],shoulder[1]-.37,shoulder[1]+.10);
   e[2]=clamp(e[2],shoulder[2]-.24,shoulder[2]+.32);
   return e;
  });
 }
 playerPose=function(track=motion17()){
  const b=oldPose(track),{m,crouch}=track,elbows=activeElbows||armTargets();
  const hip=[b[15],b[19],b[23]];
  for(let i=0;i<2;i++){
   const side=i*2-1,a=elbows[i],shoulder=add(hip,[side*.19,.424-.182*crouch,.025+side*m[5]*.24]);
   const y=sub(shoulder,a),axis=unit(y),ref=Math.abs(axis[2])>.94?[0,1,0]:[0,0,1];
   const x=unit(cross(y,ref)),z=unit(cross(x,y)),v=mul(y,1/.42);
   b.set([x[0],v[0],z[0],a[0],x[1],v[1],z[1],a[1],x[2],v[2],z[2],a[2]],(9+i)*12);
  }
  return b;
 };
 const oldHands=hands;
 hands=function(scene){
  if(typeof sub48pistolPose==='function'&&(typeof sub24current!=='function'||sub24current()==='pistol'))
   return sub48pistolPose(scene,P,runBlend,fireBlend,clock);
  const h=oldHands(scene),s=sprint(),c=clamp((1.46-P.y)/.755),a=basis(P.bodyYaw,0,0);
  const world=v=>add(add(mul(a[0],v[0]),mul(a[1],v[1])),mul(a[2],v[2]));
  const aim=basis(P.yaw,P.pitch,0),recoil=clamp(P.kick)*.035,p=[.19+.012*sin(P.phase)*(1-.7*fireBlend),-.155+.015*cos(P.phase*2)*(1-.65*fireBlend)+.018*fireBlend,.29+.014*cos(P.phase)-recoil];
  const turn=(v,b)=>[0,1,2].map(i=>b[0][i]*v[0]+b[1][i]*v[1]+b[2][i]*v[2]);
  h.offset=add(mix3(h.offset,add(scene.eye,turn(p,aim)),s),world([.022*c,.032*c,.075*c]));
  const runAxes=basis(P.yaw+.075*(1-fireBlend),clamp(P.pitch+.32*(1-fireBlend)+.10*P.kick,-1.49,1.30),-.16*(1-fireBlend)+.035*sin(P.phase));
  // Interpolate a complete orthonormal basis, not independent scaled axes.
  let f=unit(mix3(h.orientation[2],runAxes[2],s)),r=unit(cross(mix3(h.orientation[1],runAxes[1],s),f));
  h.orientation=[r,cross(f,r),f];
  const left=add([P.x,P.y,P.z],world([-.28,-.40+.035*cos(P.phase),.015+.095*sin(P.phase)]));
  const local=h.orientation.map(v=>dot(sub(left,h.offset),v));
  const wrist=[-.075,-.09,-.06],angle=-.64*s,co=cos(angle),si=sin(angle);
  const rest=[wrist[0],co*wrist[1]-si*wrist[2],si*wrist[1]+co*wrist[2]];
  const t=mix3([h.bones[15],h.bones[19],h.bones[23]],sub(local,rest),s);
  h.bones.splice(12,12,1,0,0,t[0],0,co,-si,t[1],0,si,co,t[2]);
  return h;
 };
 // Additional visual weapon clearance uses the final pose, not just the aim ray.
 // This does not change projectile logic or introduce new GPU resources.
 const poseCache30=new WeakMap();
 let retreat30=0,retreatTime30=-Infinity,retreatPlayer30=null;
 let previousElbows30=null,elbowPlayer30=null,elbowTime30=-Infinity;
 function finalPose30(scene){
  if(poseCache30.has(scene))return poseCache30.get(scene);
  const raw=hands(scene),h={...raw,offset:[...raw.offset],orientation:raw.orientation.map(v=>[...v]),bones:Array.from(raw.bones)};
  if(!film&&mode==='play'){
   const direction=unit(sub(add(h.offset,mul(h.orientation[2],.209)),scene.eye));
   let need=0;
   for(const lateral of [-.045,0,.045]){
    const tip=add(add(h.offset,mul(h.orientation[2],.225)),mul(h.orientation[0],lateral));
    const delta=sub(tip,scene.eye),length=Math.hypot(...delta);
    if(length>1e-5){
     const clear=ray(scene.eye,mul(delta,1/length),length+.025);
     need=Math.max(need,clamp(length+.025-clear,0,.21));
    }
   }
   if(P!==retreatPlayer30){retreatPlayer30=P;retreat30=0;retreatTime30=clock;}
   const dt=clamp(clock-retreatTime30,0,.1);retreatTime30=clock;
   retreat30=need>=retreat30?need:mix(retreat30,need,1-exp(-dt*13));
   h.offset=sub(h.offset,mul(direction,retreat30));
  }
  const desiredElbows=solveArms30(scene,h);
  if(P!==elbowPlayer30){elbowPlayer30=P;previousElbows30=null;elbowTime30=clock;}
  const elbowDt=clamp(clock-elbowTime30,0,.1);elbowTime30=clock;
  previousElbows30=previousElbows30?desiredElbows.map((v,i)=>mix3(previousElbows30[i],v,1-exp(-elbowDt*18))):desiredElbows;
  const result={h,elbows:previousElbows30.map(v=>[...v])};
  poseCache30.set(scene,result);
  return result;
 }
 const oldRain=rainDraw;
 rainDraw=function(g,program){return oldRain(g,(v,f)=>program(v.replace('vec3 v=(p-eye)*axes;',`vec3 root=p-vec3(-.96,speed,-.32)*(.012+r(id+3.1)*.014)*endp;
 vec3 a=(root-eye)*axes,b=(root+vec3(-.96,speed,-.32)*(.012+r(id+3.1)*.014)-eye)*axes;
 if(min(a.z,b.z)<.22||brightness<.0001){gl_Position=vec4(2.,2.,2.,1.);brightness=0.;return;}
 vec3 v=(p-eye)*axes;`),f));};
 const oldEngine=engine;
 engine=async function(canvas){
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return oldEngine(canvas);
  const source=g.shaderSource;
  g.shaderSource=function(shader,src){
   if(src.includes('float closeShadow('))src=src.replace('float radius=mix(.0017,.0054,smoothstep(.01,.56,d));','float radius=mix(.0011,.0038,smoothstep(.01,.62,d));').replace('sum+=step(z,texture(closeMap,st+vec2(i,j)*radius).r);','sum+=smoothstep(z-.0014,z+.0014,texture(closeMap,st+vec2(i,j)*radius).r);');
   return source.call(this,shader,src);
  };
  try{return await oldEngine(canvas);}finally{g.shaderSource=source;}
 };
 const oldActors=prepareActors;
 prepareActors=async function(g,program,texture){
  let actorProgram;
  const draw=await oldActors(g,(v,f)=>{
   v=v.replace('float left=weights.y;', 'float left=clamp(weights.y,0.,1.);');
   f=f.replace('vec3 p=pos,e=eye;if(pass==1)e.y=-e.y;',`vec3 p=pos,e=eye;if(pass==1)e.y=-e.y;
 if(part==4&&(pass==0||pass==1)&&length(p-e)<.13)discard;`);
   f=f.replace('float s=step(l.z-.0018,texture(sunMap,l.xy).r);',`float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=step(l.z-.0018,texture(sunMap,l.xy+vec2(i,j)*.00048).r);
 s/=9.;`);
   f=f.replace('irradiance=vec3(.41,.498,.523)*(.82+.35*N.y)+s*vec3(.72,.62,.44)*max(0.,dot(N,normalize(vec3(-.54,1.,.35))));',`irradiance=mix(vec3(.12,.125,.10),vec3(.59,.68,.713),N.y*.5+.5)*(.79+.32*s)+s*vec3(2.09,1.495,.86)*(.075+.925*max(0.,dot(N,normalize(vec3(-.54,1.,.35)))));`);
   f=f.replace('if(pass==2)irradiance*=.55;', 'if(pass==2)irradiance*=.94;');
   f=f.replace('if(pass==2)rgb=vec3(.22,.24,.27)+vec3(1.,.54,.26)*fx.z*3.;','if(pass==2)rgb+=vec3(.055,.06,.07)+vec3(1.,.54,.26)*fx.z*3.;');
   f=f.replace('tex=vec3(uv,aoUV.x)*(.72+.27*dirt.r+.31*pore.g+.052*weave);','tex=vec3(uv,aoUV.x)*(.88+.27*dirt.r+.31*pore.g+.052*weave);');
   actorProgram=program(v,f);return actorProgram;
  },texture);
  let left,right;
  return (scene,pass)=>{
   const old=g.uniform3fv,locate=g.getUniformLocation,a=bodyAxes(),savedHands=hands,savedElbows=activeElbows;
   // Do not evaluate weapon poses during menu, cinematics or enemy-only passes.
   const shared=!film&&mode!=='menu'&&(pass===0||pass===1||pass===2||pass===6)?finalPose30(scene):null;
   const local=shared?shared.elbows:armTargets();
   const targets=local.map(v=>add([P.x,0,P.z],rotate30(v,a)));
   if(shared){activeElbows=local;hands=()=>shared.h;}
   g.getUniformLocation=function(p,n){const loc=locate.call(this,p,n);if(p===actorProgram){if(n==='elbowL')left=loc;if(n==='elbowR')right=loc;}return loc;};
   g.uniform3fv=function(loc,v,...rest){return old.call(this,loc,loc===left?targets[0]:loc===right?targets[1]:v,...rest);};
   try{draw(scene,pass);}finally{g.uniform3fv=old;g.getUniformLocation=locate;hands=savedHands;activeElbows=savedElbows;}
  };
 };
})();
