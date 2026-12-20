'use strict';
// 0.25: optional local forest assets; chainsaw is a static decorative prop.
(()=>{
 const previousEngine=engine,previousAcervo=loadAcervo;
 let registered=false;
 function loadEnvironment(){
  return new Promise(resolve=>{
   if(globalThis.SUBSOLO_ENV25)return resolve();
   const script=document.createElement('script');
   script.src=new URL('../Assets/ambiente25.js',document.baseURI).href;
   script.onload=script.onerror=()=>resolve();
   document.head.append(script);
  });
 }
 const toB64=a=>{
  const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
  let chunks=[];
  for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(chunks.join(''));
 };
 function registerChainsaw(){
  const data=globalThis.SUBSOLO_ASSETS24?.chainsaw;
  if(!data||!Array.isArray(data.parts))return;
  const parts=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const part of data.parts){
   const v=packedArray(part.v,Float32Array);
   if(!v.length||v.length%18!==0||!part.tex?.[0]||part.tex[0].length!==3)throw Error('Invalid decoration mesh');
   for(let i=0;i<v.length;i+=18)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[i+k]);hi[k]=Math.max(hi[k],v[i+k]);}
  }
  const size=hi.map((v,i)=>v-lo[i]);
  if(!size.every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid decoration bounds');
  for(const part of data.parts){
   const v=packedArray(part.v,Float32Array),idx=packedArray(part.i,Uint16Array),out=new Float32Array(v.length/18*8);
   for(let i=0,j=0;i<v.length;i+=18,j+=8){
    out.set([v[i]-(lo[0]+hi[0])/2,v[i+1]-lo[1],v[i+2]-(lo[2]+hi[2])/2,v[i+3],v[i+4],v[i+5],v[i+6],v[i+7]],j);
   }
   parts.push({v:toB64(out),i:toB64(Uint32Array.from(idx)),tex:part.tex[0]});
  }
  acervo.chainsaw25={size,parts};
  const bench=props.find(p=>p[0]===camp.blocks&&p[1]==='tool_cart');
  if(bench){
   const [map,,x,y,z,a,dimensions]=bench;
   props.push([map,'chainsaw25',x,y+(dimensions?.[1]||1.1)+.015,z,a+Math.PI/2,[.22,.254,.779],.92]);
  }
 }
 function registerForest(){
  const env=globalThis.SUBSOLO_ENV25;if(!env?.models||!env?.textures)return;
  for(const [key,m] of Object.entries(env.models)){
   if(!/^forest25_[0-5]$/.test(key)||!env.textures[m.material]||!Array.isArray(m.parts)||!m.size?.every(v=>Number.isFinite(v)&&v>0))continue;
   acervo[key]={size:m.size,parts:m.parts.map(p=>({...p,tex:env.textures[m.material]}))};
  }
  // Only distant decorative vegetation, away from the existing navigable routes.
  for(const map of [district.blocks,camp.blocks]){
   const offset=map===camp.blocks?0:4;
   for(let k=0;k<12;k++){
    const side=k%2?1:-1,j=Math.floor(k/2),x=side*(28+offset+(j%3)*2.1),z=7+j*10.3;
    const key='forest25_'+(j%3),asset=acervo[key];
    if(asset){const height=7.8+(j%3)*1.5;props.push([map,key,x,0,z,j*.71,asset.size.map(v=>v*height/asset.size[1]),.84]);}
    const rock='forest25_'+(3+j%3),r=acervo[rock];
    if(r)props.push([map,rock,x-side*1.1,0,z+1.3,j*.83,r.size.map(v=>v*.73),.87]);
   }
  }
 }
 loadAcervo=async function(g,texture){
  if(!registered){
   registered=true;
   try{registerChainsaw();}catch(e){console.warn('Motosserra decorativa indisponível',e);}
   try{registerForest();}catch(e){console.warn('Vegetação opcional indisponível',e);}
  }
  const draw=await previousAcervo(g,texture),locations=new Map();
  return function(stationary){
   const prog=g.getParameter(g.CURRENT_PROGRAM);
   if(prog){if(!locations.has(prog))locations.set(prog,g.getUniformLocation(prog,'propBase'));
    const loc=locations.get(prog);if(loc!==null)g.uniform1i(loc,18);}
   return draw(stationary);
  };
 };
 engine=async function(canvas){
  await loadEnvironment();
  // No additional sampler in the main material programs; foliage uses the existing albedo alpha.
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return previousEngine(canvas);
  const orig=g.shaderSource;
  g.shaderSource=function(shader,src){
   if(src.includes('vec3 scanned(')&&src.includes('flat in highp int mt;')){
    src=src.replace('void main(){','void main(){if(mt==60&&texture(propBase,uv).a<.35)discard;');
   }else if(src.includes('uniform sampler2D flora;')&&src.includes('void main(){if(((mt>=40')){
    src=src.replace('uniform sampler2D flora;','uniform sampler2D flora; uniform sampler2D propBase;')
    .replace('void main(){','void main(){if(mt==60&&texture(propBase,uv).a<.35)discard;');
   }
   return orig.call(this,shader,src);
  };
  try{return await previousEngine(canvas);}finally{g.shaderSource=orig;}
 };
})();
