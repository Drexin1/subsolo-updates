'use strict';
// SUBSOLO 0.36: explicit asset registration and unified weapon selector.
const sub24slots=['pistol','trooper','ak12','akmn','shotgun','knife','ak47'];
const sub24names={pistol:'Pistola original',trooper:'Colt Trooper',ak12:'AK-12',akmn:'AKMN',shotgun:'Escopeta',knife:'Faca',ak47:'AK-47',silencer:'Silenciador'};
const sub24caps={pistol:7,trooper:6,ak12:30,akmn:30,shotgun:5,knife:0,ak47:30};
let sub40ready=false;
let sub24ready=false,sub24loaded=Object.create(null),sub24assetPromise=null;
const sub36errors=Object.create(null);
let sub36status='Aguardando carregamento',sub36finished=false;
function sub24current(){return sub24slots.includes(P.weapon)&&sub24loaded[P.weapon]?.length?P.weapon:'pistol'}
function sub24capacity(){return sub24caps[sub24current()]}
function sub36available(){return sub24slots.filter(k=>k==='pistol'||sub24loaded[k]?.length)}
function sub36packError(message){sub36status=message;}
function sub36weaponError(k,message){sub36errors[k]=String(message).slice(0,220);console.warn('SUBSOLO: '+k, message)}
function sub36finishWeapons(weapons){
 sub24loaded=weapons;sub24ready=sub36available().length>1;sub36finished=true;
 if(sub24ready)sub36status='Modelos carregados';else if(globalThis.SUBSOLO_ASSETS24&&sub36status==='Pacote localizado')sub36status='Nenhuma arma importada pôde ser preparada';
}
function sub24loadLocal(){
 if(sub24assetPromise)return sub24assetPromise;
 sub24assetPromise=new Promise(resolve=>{
  if(globalThis.SUBSOLO_ASSETS24){sub36status='Pacote localizado';resolve(globalThis.SUBSOLO_ASSETS24);return;}
  const s=document.createElement('script');
  s.src=new URL('../Assets/armas24.js',document.baseURI).href;
  s.onload=()=>{const pack=globalThis.SUBSOLO_ASSETS24;sub36status=pack?'Pacote localizado':'Arquivo encontrado, mas sem modelos válidos';resolve(pack||null)};
  s.onerror=()=>{sub36status='Pacote de armas não encontrado (Assets/armas24.js)';resolve(null)};
  document.head.append(s);
 });
 return sub24assetPromise;
}
let sub38rigPromise=null;
function sub38loadRig(){
 if(sub38rigPromise)return sub38rigPromise;
 sub38rigPromise=new Promise(resolve=>{
  if(globalThis.SUBSOLO_AK47RIG38)return resolve(globalThis.SUBSOLO_AK47RIG38);
  const s=document.createElement('script');
  s.src=new URL('../Assets/ak47rig38.js',document.baseURI).href;
  s.onload=()=>resolve(globalThis.SUBSOLO_AK47RIG38||null);
  s.onerror=()=>resolve(null);
  document.head.append(s);
 });
 return sub38rigPromise;
}
function sub36select(key,quiet=false){
 if(mode!=='play'||!sub24slots.includes(key))return false;
 if(!sub36available().includes(key)){if(!quiet)tell(sub24names[key]+' indisponível. Confira Controles e ajustes.',3);return false;}
 const old=sub24current();if(key===old)return true;
 if(P.load||P.strike){if(!quiet)tell('Aguarde o fim da animação.',2);return false;}
 const inventory={...(P.weaponAmmo24||{}),[old]:[P.ammo,P.reserve]};
 const cap=sub24caps[key],ammo=inventory[key]||[cap,cap?cap*2:0];
 P.weaponAmmo24=inventory;P.weapon=key;
 P.ammo=Math.max(0,Math.min(cap,Math.floor(ammo[0]||0)));P.reserve=Math.max(0,Math.floor(ammo[1]||0));
 P.cool=Math.max(P.cool||0,.35);P.kick=0;
 if(!quiet)tell(sub24names[key],2);return true;
}
function sub36cycle(key,step){
 const available=sub36available(),i=Math.max(0,available.indexOf(key));
 return available[(i+(step>0?1:-1)+available.length)%available.length];
}
(()=>{
 const oldEngine=engine;
 engine=async function(canvas){
  await Promise.all([sub24loadLocal(),sub38loadRig()]);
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
  if(sub24current()==='pistol'){const r=originalLoad();if(sub40ready&&P.load>0)P.load=sub40profiles.pistol.duration;return r;}
  if(!P.reserve){tell('Sem munição de reserva');return}
  P.load=sub24current()==='ak47'?4:sub40ready?(sub40profiles[sub24current()]?.duration||1.24):1.24;fxSound('load');
 };
 const previousTick38=tick;
 tick=function(dt){
  const before=P.load,ak=sub24current()==='ak47';
  previousTick38(dt);
  if(ak&&before>0&&P.load===0)P.ak47Reloaded38=true;
 };
 const originalShoot=shoot;
 shoot=function(){if(!sub24capacity()){melee();return;}return originalShoot();};
})();
(()=>{
 let open=false,selected='pistol',cursor=[0,0],wheel=null,cards={},center=null,status=null,lastScroll=-Infinity;
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
 const label=k=>sub24names[k]||k;
 function ammoText(k){
  if(!sub24caps[k])return 'Corpo a corpo';
  const a=k===sub24current()?[P.ammo,P.reserve]:P.weaponAmmo24?.[k]||[sub24caps[k],sub24caps[k]*2];
  return a[0]+' / '+a[1];
 }
 function paintPreview(canvas,key){
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  let groups=[];
  try{
   if(key==='pistol'&&typeof bracosDados!=='undefined'){
    const idx=packedArray(bracosDados.i,Uint16Array),n=bracosDados.ranges[0];
    groups=[{v:packedArray(bracosDados.v,Float32Array),i:idx.subarray(n)}];
   }else if(key==='ak47'){
    groups=(globalThis.SUBSOLO_AK47RIG38?.parts||[]).filter(p=>p.rigPart&&p.name.includes('polySurface17')).map(p=>({v:packedArray(p.v,Float32Array),i:packedArray(p.i,Uint16Array)}));
   }else groups=(globalThis.SUBSOLO_ASSETS24?.[key]?.parts||[]).map(p=>({v:packedArray(p.v,Float32Array),i:packedArray(p.i,Uint16Array)}));
   let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   for(const g of groups)for(const j of g.i){
    const x=g.v[j*18+2],y=g.v[j*18+1];
    if(Number.isFinite(x+y)){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
   }
   if(!Number.isFinite(minX+minY+maxX+maxY)||maxX<=minX||maxY<=minY)return;
   const scale=Math.min((canvas.width-12)/(maxX-minX),(canvas.height-8)/(maxY-minY));
   const x0=(canvas.width-scale*(maxX-minX))/2,y0=(canvas.height-scale*(maxY-minY))/2;
   ctx.fillStyle='#c9d3cc';
   // Project the real imported side profile into a small, cached silhouette.
   for(const g of groups){
    ctx.beginPath();
    for(let i=0;i+2<g.i.length;i+=3){
     for(let j=0;j<3;j++){
      const k=g.i[i+j]*18,x=x0+(g.v[k+2]-minX)*scale,y=y0+(maxY-g.v[k+1])*scale;
      if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
     }ctx.closePath();
    }ctx.fill('nonzero');
   }
  }catch(err){console.warn('Prévia da arma:',key,err);}
 }
 function setup(){
  if(wheel)return;
  const style=document.createElement('style');
  style.textContent='#sub36wheel{position:fixed;inset:0;z-index:90;pointer-events:none;display:grid;place-items:center;background:rgba(6,10,9,.56);font-family:system-ui,sans-serif;color:#dbe5df}#sub36wheel[hidden]{display:none}#sub36ring{position:relative;width:min(72vh,76vw,620px);aspect-ratio:1;border:1px solid #8ba09755;border-radius:50%;background:radial-gradient(circle,#101715e8 0 24%,#111a17a8 24% 58%,#26322db0 58% 100%);box-shadow:0 0 40px #0007}#sub36ring .sub36slot{position:absolute;transform:translate(-50%,-50%);width:24%;min-height:15%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px;background:#17211ee8;border:1px solid #65776c;border-radius:9px;padding:5px;text-align:center;font-size:clamp(10px,1.55vh,15px);box-sizing:border-box}#sub36ring .sub36slot.active{border:2px solid #e6c28b;background:#4a4935;box-shadow:0 0 18px #e6c28b40;color:#fff1d6}#sub36ring .sub36slot.unavailable{opacity:.32}#sub36ring canvas{width:90%;height:auto;max-height:8vh}#sub36center{position:absolute;left:50%;top:50%;width:32%;text-align:center;transform:translate(-50%,-50%);font-size:clamp(11px,1.7vh,17px)}#sub36center small{display:block;font-size:.7em;line-height:1.5;color:#a5b3aa;margin-top:10px}#sub36weaponState{font:12px/1.5 monospace;color:#d8bf91;white-space:pre-wrap;overflow-wrap:anywhere}';
  document.head.append(style);
  wheel=document.createElement('div');wheel.id='sub36wheel';wheel.hidden=true;
  const ring=document.createElement('div');ring.id='sub36ring';wheel.append(ring);
  center=document.createElement('div');center.id='sub36center';ring.append(center);
  sub24slots.forEach((key,i)=>{
   const angle=i*2*Math.PI/sub24slots.length-Math.PI/2,card=document.createElement('div');card.className='sub36slot';
   card.style.left=(50+35*Math.cos(angle))+'%';card.style.top=(50+35*Math.sin(angle))+'%';
   const preview=document.createElement('canvas');preview.width=150;preview.height=48;
   const name=document.createElement('b');name.textContent=(i+1)+' · '+label(key);
   const ammo=document.createElement('span');card.append(preview,name,ammo);ring.append(card);cards[key]={card,preview,ammo};
  });
  document.body.append(wheel);
  const settings=document.querySelector('#settings dl');
  if(settings){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='1–7 / Scroll / TAB';dd.textContent='Trocar armas / segurar TAB: seleção circular';settings.append(dt,dd);}
  const panel=document.getElementById('settings');
  if(panel){status=document.createElement('p');status.id='sub36weaponState';panel.insertBefore(status,panel.querySelector('#back'));}
 }
 function refresh(){
  if(!wheel)return;
  const available=sub36available();
  for(const k of sub24slots){
   const o=cards[k];o.card.classList.toggle('active',k===selected);o.card.classList.toggle('unavailable',!available.includes(k));
   o.ammo.textContent=available.includes(k)?ammoText(k):'Indisponível';
   if(available.includes(k)&&!o.preview.dataset.ready){paintPreview(o.preview,k);o.preview.dataset.ready='1'}
  }
  center.replaceChildren();
  const name=document.createElement('b');name.textContent=label(selected);
  const note=document.createElement('small');note.textContent='Mova o mouse ou gire o scroll. Solte TAB para equipar.';
  center.append(name,note);
 }
 function diagnostics(){
  if(!status)return;
  const state='Armas: '+sub36available().length+'/'+sub24slots.length+' · '+sub36status;
  status.textContent=state+'\n'+sub24slots.slice(1).map(k=>label(k)+': '+(sub24loaded[k]?.length?'OK':sub36errors[k]||'Não carregada')).join('\n');
 }
 function close(commit){
  if(!open)return;
  open=false;wheel.hidden=true;cursor=[0,0];
  if(commit&&mode==='play')sub36select(selected);
 }
 window.addEventListener('keydown',e=>{
  if(mode!=='play'||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Tab'){
   stop(e);if(e.repeat||open)return;
   setup();selected=sub24current();cursor=[0,0];open=true;keys={};aimHeld=false;drag=false;wheel.hidden=false;refresh();return;
  }
  if(open){
   if(e.code==='Escape'){stop(e);close(false);return;}
   const n=/^(?:Digit|Numpad)([1-7])$/.exec(e.code);
   if(n){const k=sub24slots[Number(n[1])-1];if(sub36available().includes(k)){selected=k;refresh();}}
   stop(e);return;
  }
  if(e.repeat)return;
  const n=/^(?:Digit|Numpad)([1-7])$/.exec(e.code);
  if(n){stop(e);sub36select(sub24slots[Number(n[1])-1]);return;}
  if(e.code==='Digit8'||e.code==='Numpad8'){
   stop(e);if(sub24current()==='akmn'&&sub24loaded.silencer?.length){P.attachment24=!P.attachment24;tell(P.attachment24?'Acessório equipado':'Acessório removido');}
   else tell('Acessório indisponível para esta arma.',2);
  }
 },true);
 window.addEventListener('keyup',e=>{if(e.code==='Tab'&&open){stop(e);close(true);}},true);
 window.addEventListener('wheel',e=>{
  if(mode!=='play'||!e.deltaY)return;
  stop(e);
  const now=performance.now();if(now-lastScroll<130)return;lastScroll=now;
  const next=sub36cycle(open?selected:sub24current(),e.deltaY);
  if(open){selected=next;refresh();}else sub36select(next);
 },{capture:true,passive:false});
 window.addEventListener('mousemove',e=>{
  if(!open)return; e.stopImmediatePropagation();
  if(!Number.isFinite(e.movementX+e.movementY))return;
  cursor[0]+=e.movementX;cursor[1]+=e.movementY;
  const r=Math.hypot(...cursor);if(r<14)return;
  if(r>125)cursor=cursor.map(v=>v*125/r);
  const angle=(Math.atan2(cursor[1],cursor[0])+Math.PI/2+Math.PI*2)%(Math.PI*2);
  const k=sub24slots[Math.round(angle/(2*Math.PI/sub24slots.length))%sub24slots.length];
  if(sub36available().includes(k)&&selected!==k){selected=k;refresh();}
 },true);
 window.addEventListener('mousedown',e=>{if(open)stop(e);},true);
 window.addEventListener('blur',()=>close(false),true);
 document.addEventListener('pointerlockchange',()=>{if(open&&!document.pointerLockElement)close(false);});
 window.addEventListener('DOMContentLoaded',()=>{
  setup();const orig=displayHud;
  displayHud=function(){
   orig();if(mode!=='play'){close(false);return;}
   const el=document.getElementById('inventory'),k=sub24current();if(!el)return;
   let name=el.querySelector('.weapon24');
   if(!name){name=document.createElement('span');name.className='weapon24';name.style.cssText='display:block;font-size:11px;color:#e6c28b';el.prepend(name);}
   const str=label(k)+(sub24caps[k]?'':' · Corpo a corpo');if(name.textContent!==str)name.textContent=str;
   if(open&&wheel.hidden)close(false);
  };
  const oldMenu=menu;menu=function(){close(false);oldMenu();diagnostics();};
  document.getElementById('config')?.addEventListener('click',diagnostics);
  diagnostics();
 });
})();
