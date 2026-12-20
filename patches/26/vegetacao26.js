'use strict';
// Optional local Melaleuca material expansion. The original MAX meshes are not imported.
(()=>{
 const previousEngine=engine,previousAcervo=loadAcervo;
 let registered=false;
 const loadMelaleuca=()=>new Promise(resolve=>{
  if(globalThis.SUBSOLO_MELALEUCA26)return resolve();
  const s=document.createElement('script');
  s.src=new URL('../Assets/melaleuca26.js',document.baseURI).href;
  s.onload=s.onerror=()=>resolve();
  document.head.append(s);
 });
 const textureSet=t=>Array.isArray(t)&&t.length===3&&t.every(s=>typeof s==='string'&&s.startsWith('data:image/'));
 function isBlocked(map,x,z,r=.38){
  return map.some(a=>{
   const b=a.local||a;
   if(!b||b.length<4)return false;
   let xx=x,zz=z;
   if(a.turn){const [cx,cz,c,s]=a.turn,dx=x-cx,dz=z-cz;xx=c*dx-s*dz;zz=s*dx+c*dz;}
   const [l,n,h,t]=b;
   return xx>=l-r&&xx<=h+r&&zz>=n-r&&zz<=t+r;
  });
 }
 function register(){
  const data=globalThis.SUBSOLO_MELALEUCA26;
  if(!data)return;
  const trees=props.filter(p=>p[1]==='jacaranda'&&(p[0]===district.blocks||p[0]===camp.blocks));
  const original=acervo.jacaranda;
  if(original?.parts?.length&&textureSet(data.bark)){
   acervo.melaleucaBark26={...original,parts:original.parts.map((p,i)=>i===0?{...p,tex:data.bark}:p)};
   for(let i=1;i<trees.length;i+=3)trees[i][1]='melaleucaBark26';
  }
  const shrub=data.shrub;
  if(!shrub?.size?.every(v=>Number.isFinite(v)&&v>0)||!shrub.parts?.length||!shrub.parts.every(p=>p.v&&p.i&&textureSet(p.tex)))return;
  acervo.melaleucaShrub26=shrub;
  for(const map of [district.blocks,camp.blocks]){
   let count=0;
   for(const p of trees.filter(t=>t[0]===map)){
    if(count>=10)break;
    const [,,x,,z,a]=p;
    const phase=Number.isFinite(a)?a:0;
    for(let j=0;j<4;j++){
     const angle=phase+j*Math.PI/2,xx=x+Math.cos(angle)*1.12,zz=z+Math.sin(angle)*1.12;
     if(isBlocked(map,xx,zz))continue;
     const scale=.66+.11*(count%4);
     props.push([map,'melaleucaShrub26',xx,0,zz,angle,shrub.size.map(v=>v*scale),.92]);
     count++;break;
    }
   }
  }
 }
 loadAcervo=async function(g,texture){
  if(!registered){
   registered=true;
   try{register();}catch(e){console.warn('Melaleuca opcional indisponivel',e);}
  }
  return previousAcervo(g,texture);
 };
 engine=async function(canvas){
  await loadMelaleuca();
  return previousEngine(canvas);
 };
})();
