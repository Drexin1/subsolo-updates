'use strict';
// Target the known concrete wall boxes, with the same coordinates as the scene.
(()=>{
 const register=(map,x,z,w,h,d)=>{
  const b=[x-w/2,z-d/2,x+w/2,z+d/2,h];
  if(!map.blocks.some(a=>a.length===5&&a.every((v,i)=>Math.abs(v-b[i])<1e-6)))map.blocks.push(b);
 };
 for(const side of [-1,1]){
  for(let k=0;k<8;k++)register(camp,side*16,-28+5*k,1,3.46,5.04);
  for(const z of [32,51])for(let i=-1;i<=1;i++)register(district,side*8.44,z+3.91*i,.15,3.25,3.61);
  register(camp,side*3.56,5,.38,4.42,.52);
 }
 // Bound every movement step, including dodge and crowd pushes, to avoid tunnelling.
 walk=function(a,dx,dz){
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.07));
  dx/=n;dz/=n;
  for(let i=0;i<n;i++){
   if(!blocked(a.x+dx,a.z))a.x+=dx;
   if(!blocked(a.x,a.z+dz))a.z+=dz;
  }
 };
 // Render sky at far depth independently of the world far plane and mirrored clip plane.
 const previous=engine;
 engine=async function(canvas){
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return previous(canvas);
  const source=g.shaderSource;
  g.shaderSource=function(shader,src){
   src=src.replace('if(mt==39)pos+=eye*vec3(1.,pass==1?-1.:1.,1.);',`if(mt==39){
    pos=P+eye*vec3(1.,pass==1?-1.:1.,1.);
    vec3 skyP=P;if(pass==1)skyP.y=-skyP.y;
    vec3 skyV=skyP*axes;
    gl_Position=vec4(skyV.xy*proj,skyV.z*.999999,skyV.z);return;
   }`);
   src=src.replace('if(pass==1&&pos.y<.008)discard;','if(mt!=39&&pass==1&&pos.y<.008)discard;');
   return source.call(this,shader,src);
  };
  try{return await previous(canvas);}finally{g.shaderSource=source;}
 };
 const oldBox=box;
 box=function(...args){if(args[7]===39)faces=[];return oldBox(...args);};
 const oldHands=hands;
 const smooth=(a,b,t)=>ease01(clamp((t-a)/(b-a)));
 hands=function(scene){
  const h=oldHands(scene);
  // The pistol now owns its complete reload track in sub48pistolPose.
  if(typeof sub48pistolPose==='function'&&(typeof sub24current!=='function'||sub24current()==='pistol'))return h;
  if(!P.load)return h;
  const t=clamp(1-P.load/1.24);
  const ready=smooth(0,.14,t)*(1-smooth(.86,1,t));
  const mag=smooth(.16,.34,t)*(1-smooth(.48,.72,t));
  const reach=smooth(.08,.20,t)*(1-smooth(.76,.96,t));
  const settle=smooth(.73,.84,t)*(1-smooth(.85,.97,t));
  // A continuous magazine/hand trajectory; the right-hand grip stays on the weapon.
  const aim=basis(P.yaw,P.pitch,0);
  const local=[.105-.035*ready,-.132+.025*ready,.287-.03*ready];
  const desired=add(scene.eye,add(add(mul(aim[0],local[0]),mul(aim[1],local[1])),mul(aim[2],local[2])));
  h.offset=mix3(h.offset,desired,ready);
  const orient=basis(P.yaw-.18-.19*ready,P.pitch+.04+.23*ready,-.06+.36*ready);
  const f=unit(mix3(h.orientation[2],orient[2],ready)),r=unit(cross(mix3(h.orientation[1],orient[1],ready),f));
  h.orientation=[r,cross(f,r),f];
  const set=(i,x,y,z)=>h.bones.splice(i*12,12,1,0,0,x,0,1,0,y,0,0,1,z);
  set(1,-.024*reach-.012*mag,-.043*reach-.138*mag,.018*mag);
  set(2,0,0,-.032*settle);
  set(3,-.013*mag,-.151*mag,.018*mag);
  return h;
 };
})();
