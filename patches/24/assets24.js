'use strict';
// Optional local expansion. Assets live outside Jogo so cumulative updates cannot delete them.
const sub24slots=['pistol','trooper','ak12','akmn','shotgun','knife','chainsaw'];
const sub24names={pistol:'Pistola original',trooper:'Colt Trooper',ak12:'AK-12',akmn:'AKMN',shotgun:'Escopeta',knife:'Faca',chainsaw:'Motosserra'};
const sub24caps={pistol:7,trooper:6,ak12:30,akmn:30,shotgun:5,knife:0,chainsaw:0};
let sub24ready=false,sub24loaded={},sub24assetPromise=null;
function sub24current(){return sub24ready&&sub24loaded[P.weapon]?P.weapon:'pistol'}
function sub24capacity(){return sub24caps[sub24current()]}
function sub24loadLocal(){
 if(sub24assetPromise)return sub24assetPromise;
 sub24assetPromise=new Promise(resolve=>{
  const s=document.createElement('script');
  s.src=new URL('../Assets/armas24.js',document.baseURI).href;
  s.onload=()=>resolve(globalThis.SUBSOLO_ASSETS24||null);
  s.onerror=()=>resolve(null);
  document.head.append(s);
 });
 return sub24assetPromise;
}
(()=>{
 const baseActors=prepareActors;
 // Preserve the original animated hands, zombie renderer and all shadow passes.
 const a='const z=await mesh(infectadoDados),h=await mesh(bracosDados);';
 const b='h(bones,offset,orientation,[1,1,1])';
 const source=baseActors.toString();
 let enhanced=null;
 if(source.includes(a)&&source.includes(b)){
  const replacement=source.replace(a,`
   const z=await mesh(infectadoDados),h=await mesh(bracosDados);
   const weapons={};let onlyHands=null;
   if(globalThis.SUBSOLO_ASSETS24){
    onlyHands=await mesh({...bracosDados,ranges:[bracosDados.ranges[0]],tex:[bracosDados.tex[0]]});
    for(const key of [...sub24slots.slice(1),'silencer']){
     const item=globalThis.SUBSOLO_ASSETS24[key];if(!item)continue;
     try{
      const parts=[];for(const part of item.parts)parts.push(await mesh(part));
      weapons[key]=parts;
     }catch(err){console.warn('Asset opcional não carregado',key,err);}
    }
    sub24loaded=weapons;sub24ready=Object.keys(weapons).length>0;
   }`).replace(b,`
   const selection=sub24current();
   if(selection==='pistol'||!onlyHands||!weapons[selection])h(bones,offset,orientation,[1,1,1]);
   else{
    onlyHands(bones,offset,orientation,[1,1,1]);
    g.uniform1i(U('gloves'),0);
    for(const part of weapons[selection])part(bones,offset,orientation,[1,1,1]);
    if(selection==='akmn'&&P.attachment24&&weapons.silencer){
     const p=add(offset,add(mul(orientation[2],.675),mul(orientation[1],.055)));
     for(const part of weapons.silencer)part(bones,p,orientation,[1,1,1]);
    }
   }`);
  try{enhanced=Function('return ('+replacement+')')()}catch(err){console.warn('Asset expansion disabled',err)}
 }
 prepareActors=async function(g,program,texture){
  if(!enhanced||!globalThis.SUBSOLO_ASSETS24)return baseActors(g,program,texture);
  try{return await enhanced(g,program,texture)}catch(err){sub24ready=false;sub24loaded={};console.warn('Asset expansion fallback',err);return baseActors(g,program,texture)}
 };
 const oldEngine=engine;
 engine=async function(canvas){
  await sub24loadLocal();
  const layers=globalThis.SUBSOLO_SURF24;
  if(Array.isArray(layers)&&layers.length===6&&surface14.length===9)surface14.push(...layers);
  if(!Array.isArray(layers)||surface14.length!==15)return oldEngine(canvas);
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return oldEngine(canvas);
  const orig=g.shaderSource;
  g.shaderSource=function(shader,src){
   if(src.includes('vec3 road=mix(tile(32,s*.27)')){
    src=src.replace('road=mix(road,tile(25,s*.36)*.89,paving);',`road=mix(road,worn(s*.36,9.,n,.50),.68*(1.-paving));
 road=mix(road,worn(s*.42,11.,n,.62),paving);`);
    src=src.replace('c=mix(road,tile(26,s*.34)*.83,verge);','c=mix(road,worn(s*.43,13.,n,.55)*.83,verge);');
   }
   return orig.call(this,shader,src);
  };
  try{return await oldEngine(canvas)}finally{g.shaderSource=orig}
 };
 const originalLoad=loadGun;
 loadGun=function(){
  const cap=sub24capacity();
  if(!cap||P.load||P.strike||P.ammo>=cap)return;
  if(sub24current()==='pistol')return originalLoad();
  if(!P.reserve){tell('Sem munição de reserva');return}
  P.load=1.24;fxSound('load');
 };
 const originalShoot=shoot;
 shoot=function(){
  if(!sub24capacity()){melee();return;}
  return originalShoot();
 };
 // Replace only the magazine-capacity literal, keeping movement/combat logic intact.
 const tickSource=tick.toString(),anchor='min(7-P.ammo,P.reserve)';
 if(tickSource.includes(anchor)){
  try{tick=Function('return ('+tickSource.replace(anchor,'min(max(0,sub24capacity()-P.ammo),P.reserve)')+')')()}catch(err){console.warn(err)}
 }
 window.addEventListener('keydown',e=>{
  if(mode!=='play'||!sub24ready||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='Digit8'&&sub24current()==='akmn'&&sub24loaded.silencer){
   P.attachment24=!P.attachment24;tell(P.attachment24?'Acessório equipado':'Acessório removido');e.preventDefault();e.stopImmediatePropagation();return;
  }
  const n=/^Digit([1-7])$/.exec(e.code);if(!n)return;
  const key=sub24slots[Number(n[1])-1],old=sub24current();
  if(key!=='pistol'&&!sub24loaded[key])return;
  e.preventDefault();e.stopImmediatePropagation();
  if(key===old||P.load||P.strike)return;
  const inventory={...(P.weaponAmmo24||{}),[old]:[P.ammo,P.reserve]};
  const cap=sub24caps[key],ammo=inventory[key]||[cap,cap?cap*2:0];
  P.weaponAmmo24=inventory;P.weapon=key;P.ammo=ammo[0];P.reserve=ammo[1];P.cool=Math.max(P.cool,.35);
  tell(sub24names[key],2);
 },true);
 window.addEventListener('DOMContentLoaded',()=>{
  const orig=displayHud;
  displayHud=function(){
   orig();if(!sub24ready)return;
   const el=document.getElementById('inventory');
   const key=sub24current(),name=sub24names[key];
   if(!el.querySelector('.weapon24')){
    const s=document.createElement('span');s.className='weapon24';s.style.cssText='display:block;font-size:11px;color:#e6c28b';el.prepend(s);
   }
   el.querySelector('.weapon24').textContent=name;
  };
  const panel=document.querySelector('#settings dl');
  if(panel){
   const a=document.createElement('dt'),b=document.createElement('dd');a.textContent='1–7 / 8';b.textContent='Trocar armas / acessório (pacote de recursos)';panel.append(a,b);
  }
 });
})();
