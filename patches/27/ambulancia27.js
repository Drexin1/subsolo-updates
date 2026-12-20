'use strict';
// Optional converted ambulance; original collision/mission preserved.
let sub27VanReady=false;
(()=>{
 const src=engine.toString();
 const anchor="g.uniform3f(U('vehicleShift'),-1.95,0,vanZ());van();g.uniform3f(U('vehicleShift'),0,0,0)";
 if(src.split(anchor).length===3){
  engine=eval('('+src.replace(anchor,'if(!sub27VanReady){'+anchor+'}')+')');
 }else{console.warn('Ambulance integration anchor changed');return;}
 const originalEngine=engine,originalAcervo=loadAcervo;
 const load=()=>new Promise(resolve=>{
  if(globalThis.SUBSOLO_AMBULANCE27)return resolve();
  const s=document.createElement('script');
  s.src=new URL('../Assets/ambulancia27.js',document.baseURI).href;
  s.onload=s.onerror=()=>resolve();document.head.append(s);
 });
 function oldVehicleFaces(){
  const old=[faces,solids,occluders,seed,dynamic];
  try{faces=[];solids=[];occluders=[];dynamic=false;rescueVehicle(false);return faces;}
  finally{[faces,solids,occluders,seed,dynamic]=old;}
 }
 loadAcervo=async function(g,texture){
  const data=globalThis.SUBSOLO_AMBULANCE27;
  if(!data?.size?.every(v=>Number.isFinite(v)&&v>0)||!data.parts?.length)return originalAcervo(g,texture);
  const previous=oldVehicleFaces(),start=district.faces.length-previous.length;
  if(start<0||previous.length<20||!previous.every((f,i)=>f.m===district.faces[start+i]?.m&&f.p.every((p,j)=>p.every((v,k)=>Math.abs(v-district.faces[start+i].p[j][k])<.00001)))){
   console.warn('Ambulance mesh range did not match; keeping original vehicle');
   return originalAcervo(g,texture);
  }
  acervo.ambulance27=data;
  let draw;
  try{draw=await originalAcervo(g,texture)}
  catch(e){delete acervo.ambulance27;console.warn('Optional ambulance fallback',e);return originalAcervo(g,texture);}
  district.faces.splice(start,previous.length,...previous.filter(f=>f.p.every(p=>p[0]<9.2)));
  const dim=[6.21,2.83,2.37];
  props.push([district.blocks,'ambulance27',12.685,0,evacZ,0,dim,1]);
  sub27VanReady=true;
  return stationary=>{
   if(stationary||!military)return draw(stationary);
   const entry=[camp.blocks,'ambulance27',-1.95,0,vanZ()+.085,-Math.PI/2,dim,1];
   props.push(entry);
   try{return draw(false)}finally{props.splice(props.indexOf(entry),1);}
  };
 };
 engine=async function(canvas){
  await load();
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return originalEngine(canvas);
  const source=g.shaderSource;
  g.shaderSource=function(shader,src){
   src=src.replace('vec3 cloudsTex=texture(sky,vec2(atan(r.x,r.z)/6.283185+.5,.5-asin(clamp(r.y,.012,1.))*.31831)).rgb;',`vec2 skyUV=vec2(atan(r.x,r.z+1.e-8)/6.283185+.5,.5-asin(clamp(r.y,.012,1.))*.31831);
 vec3 cloudsTex=textureLod(sky,skyUV,0.).rgb;
 if(r.y>.997){
 vec3 pole=.25*(textureLod(sky,vec2(.125,.001),0.).rgb+textureLod(sky,vec2(.375,.001),0.).rgb+textureLod(sky,vec2(.625,.001),0.).rgb+textureLod(sky,vec2(.875,.001),0.).rgb);
 cloudsTex=mix(cloudsTex,pole,smoothstep(.997,.99995,r.y));}`);
   return source.call(this,shader,src);
  };
  try{return await originalEngine(canvas)}finally{g.shaderSource=source;}
 };
})();
