'use strict';
const $=id=>document.getElementById(id),cv=$('view');
let drawFrame,prevTime=0,menuTime=0,locked=false,drag=false,firstFrame=true;
function resize(){
 let s=quality*min(devicePixelRatio,2560/innerWidth,1440/innerHeight);
 cv.width=max(4,Math.round(innerWidth*s));cv.height=max(4,Math.round(innerHeight*s))
}
function timestamp(t){
 return [floor(t/3600),floor(t/60)%60,floor(t)%60].map(a=>String(a).padStart(2,'0')).join(':')
}
function hudText(id,value,rich=false){
 const node=$(id);
 if(node.lastValue===value)return;
 node.lastValue=value;
 if(rich)node.innerHTML=value;else node.textContent=value
}
function displayHud(){
 let danger=mobs.some(e=>e.hp>0&&e.alert>0);
 hudText('counter',timestamp(clock));
 hudText('health',(P.crouch?'Agachado':P.run>.6?'Correndo':'BC–06')+'  /  '+P.hp+'%');
 $('bar').style.width=P.hp+'%';$('bar').style.background=P.hp<35?'#eb6549':'#e5efea';
 $('energy').style.width=P.stamina*100+'%';
 hudText('inventory',(P.load?'Recarregando':('<strong>'+String(P.ammo).padStart(2,'0')+'</strong> / '+String(P.reserve).padStart(2,'0')))+'<br>Q '+P.bottles+' &nbsp; G '+P.flares+(flare?' ('+Math.ceil(flare.ttl)+'s)':'')+' &nbsp; H '+P.med+' &nbsp; F '+(P.torch?'ON':'OFF'),true);
 hudText('status',danger?'Em perseguição':concealed()?'Oculto no mato':P.exhaust?'Recupere o fôlego':'');
 hudText('prompt',task?'[ E ]  '+task.label:mobs.some(e=>e.hp>0&&!e.alert&&dist(P,e)<1.59&&abs(angleDiff(dirTo(e,P),e.look))>1.71&&abs(angleDiff(dirTo(P,e),P.yaw))<.99&&sees(P,e,P.y,1.23))?'[ V ]  Abate silencioso':'');
 hudText('toast',timeout>0?notice:!P.ammo&&P.reserve&&!P.load?'R  ·  Recarregar':P.hp<35&&P.med?'H  ·  Usar curativo':'');
 const target=military?guide():rescue?.vehicle||(exterior&&items.find(i=>i.kind==(P.radio?'help':'cell')));
 const actionGoal=military?objective+(target?.name?' · '+target.name:''):rescue?(rescue.ready?'Embarque pela traseira':'Embarque em '+Math.ceil(waitForVan-clock+rescue.start)+' s')+' · Ambulância':objective;
 hudText('goal','<b>'+(military?(checkpoint.clear?(P.files==7?'08':'07'):'06'):rescue?'05':exterior?(P.radio?'04':'03'):P.powered?'02':'01')+' &nbsp;/&nbsp;</b> '+actionGoal+(target?' &nbsp; <b>'+directionText(target)+'</b>':''),true);
 $('impact').style.opacity=P.hurt>.04?P.hurt:0;
 $('impact').style.transform='translate(-50%,-50%) rotate('+angleDiff(lastHit,P.viewYaw)+'rad)';
 $('reticle').className=marker>0?'hit':'';$('reticle').style.opacity=P.run>.75?'.24':P.aim>.9&&marker<=0?'.38':'1'
}
function menu(){
 $('chapter').hidden=mode!='menu';$('outside').hidden=mode!='menu';$('hud').hidden=true;$('overlay').hidden=false;$('front').hidden=false;$('settings').hidden=true;$('retry').hidden=mode!='pause';
 keys={};aimHeld=drag=false;if(document.pointerLockElement)document.exitPointerLock();
 if(audio)audio.suspend()
}
function pause(){
 if(mode!='play')return;mode='pause';menu();
 $('title').textContent='PAUSA';$('intro').textContent=objective+'.';$('start').textContent='Continuar'
}
function finishGame(win){
 if(mode!='play')return;
 if(win)rememberPoint(null);
 mode=win?'win':'dead';menu();$('title').textContent=win?'EXTRAÇÃO':'SEM SINAL';
 $('intro').textContent=(win?'Base 17 limpa. Os três arquivos foram entregues à equipe de resgate. ':military?'Sinal perdido na Base 17. ':exterior?'A gravação terminou na avenida. ':'A gravação terminou no subsolo. ')+timestamp(clock)+' de gravação. '+P.kills+' ameaças eliminadas.'+(win?'':' Agache com C e jogue uma garrafa com Q para abrir caminho.');
 $('start').textContent=win?'Jogar novamente':military?'Voltar à Base 17':rescue?'Voltar ao rádio':exterior?'Voltar à superfície':'Tentar de novo'
}
function lock(){
 try{let r=cv.requestPointerLock();if(r&&r.catch)r.catch(()=>tell('Use as setas ou arraste o mouse para olhar.',4))}
 catch(e){tell('Use as setas ou arraste o mouse para olhar.',4)}
}
const storageKey='subsolo.bc06.v5';
function resumePoint(){
 try{
  const a=JSON.parse(localStorage.getItem(storageKey));
  if(!a||!Number.isFinite(a.time)||a.time<0||![1,2,3].includes(a.stage))return null;
  if(a.stage==3&&(!Number.isInteger(a.files)||a.files<0||a.files>7||typeof a.clear!='boolean'||(a.taken&&(!Array.isArray(a.taken)||a.taken.length!==10))))return null;
  if(a.stage==2&&(!Array.isArray(a.cleared)||a.cleared.length!=8||!Array.isArray(a.taken)||a.taken.length!=11))return null;
  if(!['hp','ammo','reserve','med','bottles','kills'].every(n=>Number.isInteger(a.player[n])&&a.player[n]>=0&&a.player[n]<1000))return null;
  if(a.player.flares===undefined)a.player.flares=2;
  if(!Number.isInteger(a.player.flares)||a.player.flares<0||a.player.flares>2)return null;
  if(a.player.hp<1||a.player.hp>100||a.player.ammo>7)return null;
  return a
 }catch{return null}
}
function rememberPoint(data){
 try{
  if(data)localStorage.setItem(storageKey,JSON.stringify({stage:1,...data}));
  else localStorage.removeItem(storageKey)
 }catch{
  if(data)tell('Ponto de retorno disponível só até fechar o jogo.',4.2)
 }
}
const saved=resumePoint();
if(saved){$('resume').textContent=saved.stage==3?'Continuar da Base 17':saved.stage==2?'Continuar do rádio':'Continuar da superfície';$('resume').hidden=false}
$('resume').onclick=()=>begin('continue');
function restore(a){if(a.stage===3)arrive(a);else surface(a)}
$('chapter').onclick=()=>begin('chapter');
function begin(jump=false){
 $('chapter').hidden=true;
 if(jump==='chapter'){
  reset();surface();P.x=8.42;P.z=evacZ;P.radio=true;signalRescue();rescue.ready=true;
  $('overlay').hidden=true;prevTime=performance.now();lock();try{soundOn()}catch{}
  embark();return
 }
 $('resume').hidden=true;
 if(jump==='continue'&&saved){reset();restore(saved)}
 else
 if(jump===true){reset();P.powered=true;surface()}
 else if(mode=='dead'&&checkpoint)restore(checkpoint);
 else if(mode!='pause'){reset();tell('C  Agachar     •     F  Lanterna     •     Q  Distrair     •     E  Interagir',5)}
 mode='play';$('overlay').hidden=true;$('hud').hidden=false;prevTime=performance.now();
 lock();try{soundOn()}catch(e){console.warn('Som indisponível',e)}
}
$('outside').onclick=()=>begin(true);$('start').onclick=()=>begin();$('retry').onclick=()=>{mode='menu';begin()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){$('full').textContent='Use F11'}};
document.onfullscreenchange=()=>{$('full').textContent=document.fullscreenElement?'Janela':'Tela cheia'};
$('config').onclick=()=>{$('settings').hidden=false;$('front').hidden=true};
$('back').onclick=()=>{$('settings').hidden=true;$('front').hidden=false};
$('sensitivity').oninput=e=>sens=Number(e.target.value);
const grainKey='subsolo.grain.v1';
try{$('grain').value=localStorage.getItem(grainKey)??'0'}catch{}
let sensorGrain=Number($('grain').value)/100;
$('grainText').textContent=$('grain').value+'%';
$('grain').oninput=e=>{
 sensorGrain=Number(e.target.value)/100;
 $('grainText').textContent=e.target.value+'%';
 try{localStorage.setItem(grainKey,e.target.value)}catch{}
};
$('scale').oninput=e=>{quality=Number(e.target.value);$('scaleText').textContent=Math.round(quality*100)+'%';resize()};
$('radius').oninput=e=>{deadZone=Number(e.target.value);$('radiusText').textContent=deadZone+'°'};
$('aa').onchange=e=>msaa=e.target.checked;
$('rich').onchange=e=>richer=e.target.checked;
$('rain').onchange=e=>{rainEnabled=e.target.checked;weatherSound(true)};
$('steady').onchange=e=>softBeacons=e.target.checked;
$('motion').onchange=e=>comfort=e.target.checked?.13:1;
document.onpointerlockchange=()=>{let before=locked;locked=document.pointerLockElement===cv;if(before&&!locked)pause()};
document.onpointerlockerror=()=>{if(mode=='play')tell('Use as setas ou arraste o mouse para olhar.',4)};
window.onblur=pause;window.onresize=resize;
window.onkeydown=e=>{
 if(mode=='film'){if(e.code=='Space'&&!e.repeat){e.preventDefault();filmStep(0,true)}return}
 if(mode!='play'){if(e.code=='Escape'&&!$('settings').hidden)$('back').click();return}
 if(e.code=='Escape'||e.code=='KeyP'){pause();return}
 if(e.altKey||e.metaKey||e.ctrlKey&&e.code!='ControlLeft')return;
 if(e.code=='F11')return;
 e.preventDefault();keys[e.code]=true;if(!e.repeat)action(e.code)
};
window.onkeyup=e=>keys[e.code]=false;
window.onmousemove=e=>{
 if(mode!='play'||!locked&&!drag)return;
 if(!Number.isFinite(e.movementX+e.movementY)||abs(e.movementX)>innerWidth*.75||abs(e.movementY)>innerHeight*.75)return;
 let s=.00185*sens*(1-.30*P.aim);
 P.yaw+=e.movementX*s;P.pitch=clamp(P.pitch-e.movementY*s,-1.545,1.19);
 turn=clamp(turn+e.movementX*s*3,-1,1)
};
cv.oncontextmenu=e=>e.preventDefault();
cv.onmousedown=e=>{if(mode!='play')return;
 if(e.button==0)shoot();if(e.button==2)aimHeld=true;
 if(!locked){drag=true;lock()}};
window.onmouseup=e=>{if(e.button==2)aimHeld=false;drag=false};
// Local SUBSOLO 0.30: damp only physical chest motion, not mouse aim.
let camera30State=null;
function stabilizeChest30(raw,axes,projection){
 const anchor=[P.x,P.y,P.z],desired=sub(raw,anchor);
 const now=clock,previous=camera30State;
 const reset=!previous||previous.player!==P||now<previous.time||
  hypot(...sub(anchor,previous.anchor))>1.15;
 const dt=reset?0:clamp(now-previous.time,0,.10);
 const response=1-exp(-dt*(P.aim>.65?24:17));
 let offset=reset?desired:mix3(previous.offset,desired,response);
 // Bound the offset independently of frame rate and prevent accumulated drift.
 const n=hypot(...offset);if(n>.065)offset=mul(offset,.065/n);
 // Use the same collision ray as the level, including rotated solid boxes.
 // Check the centre and four near-plane corners; reduce only the chest displacement.
 const near=.028,rx=near/max(.15,projection[0]),ry=near/max(.15,projection[1]);
 const corner=(x,y)=>add(mul(axes[2],near),add(mul(axes[0],rx*x),mul(axes[1],ry*y)));
 const probes=[[0,0,0],corner(-1,-1),corner(-1,1),corner(1,-1),corner(1,1)];
 function safe(fraction){
  for(const probe of probes){
   const delta=add(mul(offset,fraction),probe),length=hypot(...delta);
   if(length>1e-6&&ray(anchor,mul(delta,1/length),length+.006)<length+.004)return false;
  }
  return true;
 }
 if(!safe(1)){
  let lo=0,hi=1;
  if(safe(0)){for(let i=0;i<9;i++){const mid=(lo+hi)*.5;if(safe(mid))lo=mid;else hi=mid;}}
  offset=mul(offset,lo);
 }
 camera30State={player:P,time:now,anchor,offset:[...offset]};
 return add(anchor,offset);
}
function scene(){
 const t=clock+menuTime,menuView=mode=='menu',s=P.phase,aim=P.aim;
 const strength=comfort*(1-.88*ease01(aim));
 const [wind,contact,recovery]=strikePose(P.strike);
 const step=P.gait*strength*(1-.46*P.crouch);
 const track=motion17(),m=track.m;
 const bob=step*(.006+.006*P.run);
 const chest=clamp(m[3]*.29,-.019,.019)*strength;
 const swing=clamp(m[2]*.30,-.019,.019)*strength;
 const surge=clamp(m[4]*.22,-.013,.013)*strength;
 const sway=sin(s)*bob*.59+swing,breathe=sin(t*1.83)*.0017*strength;
 let eye=[P.x+cos(P.bodyYaw)*sway+sin(P.bodyYaw)*surge,P.y+chest+sin(2*s)*bob*.55+breathe,P.z-sin(P.bodyYaw)*sway+cos(P.bodyYaw)*surge];
 const fade=menuView?1:1-ease01(clock/.28);
 const yaw=P.viewYaw+clamp(strength*(m[5]*.041-.12*P.roll+wind*.008-contact*.017)+step*.004*sin(s+.7)+strength*shake*sin(t*41)*.005,-.027,.027)+fade*(.045+.019*sin(t*.19));
 const pitch=P.viewPitch+clamp(strength*(.15*m[4]-.018*(1-aim)-.025*P.run)+breathe+.35*bob*sin(2*s+.3)+strength*(.013*wind-.021*recovery)+P.kick*.013+shake*.005*strength*cos(t*34),-.038,.038);
 const roll=clamp(strength*(.85*P.roll+.32*sway+.15*m[6]-.012*wind+.024*contact-.009*recovery+.001*cos(t*1.22)+.004*shake*cos(t*23))+fade*(-.008),-.035,.035);
 let axes=basis(yaw,pitch,roll);
 const torch=basis(P.yaw-P.sway*.42,P.pitch-.019+.14*bob*sin(s),0);
 let fov=1.155-.115*comfort+(.29+.10*comfort)*ease01(aim)-.014*P.run;
 if(film)({eye,axes,fov}=movieView());
 const projection=[fov*cv.height/cv.width,fov],fx=[t,+P.torch,max(0,(P.kick-.53)*2.14),max(P.hurt,(35-P.hp)*.011)];
 if(mode==='play'&&!film)eye=stabilizeChest30(eye,axes,projection);
 else camera30State=null;
 const lens=comfort*(.88-.54*ease01(aim));
 if(mode=='play'){
  const uv=aimUV(axes,projection,lens);
  $('reticle').style.left=uv[0]*100+'%';$('reticle').style.top=uv[1]*100+'%';
 }
 return {track,eye,axes,torch,projection,fx,flare:flareData(),weather:shower(t),signals:lightsOn(t),people:figures(),bob,sway:(P.sway+sway*.72)*(1-P.aim),comfort:lens}
}
// Resolution controller: full canvas/HUD, internal render scale only.
let renderScale35=1;
function adaptive35(state,t,active){
 if(!active||!Number.isFinite(t)){
  state.last=null;state.total=0;state.frames=0;state.windows=0;return state.scale;
 }
 const dt=state.last===null?0:t-state.last;state.last=t;
 if(dt<=0||dt>150){state.total=0;state.frames=0;state.windows=0;return state.scale;}
 state.total+=dt;state.frames++;
 if(state.total<1800||state.frames<25)return state.scale;
 const avg=state.total/state.frames;state.total=0;state.frames=0;
 const direction=avg>20? -1:avg<16.95?1:0;
 if(!direction){state.windows=0;return state.scale;}
 state.windows=direction*Math.max(1,Math.sign(state.windows)===direction?Math.abs(state.windows)+1:1);
 if(t-state.changed>=3000&&(state.windows<=-2||state.windows>=3)){
  const next=Math.max(.7,Math.min(1,Math.round((state.scale+direction*.1)*10)/10));
  if(next!==state.scale){state.scale=next;state.changed=t;}
  state.windows=0;
 }
 return state.scale;
}
const scaleState35={scale:1,last:null,total:0,frames:0,windows:0,changed:0};

let lastRender=-1000;
function loop(t){
 renderScale35=adaptive35(scaleState35,t,mode==='play'&&!film&&!document.hidden);
 let dt=clamp((t-prevTime)/1000,0,.09);prevTime=t;
 if(mode=='play'){
 while(dt>0&&mode=='play'){let h=min(.0167,dt);tick(h);dt-=h}
 if(!film)displayHud()
 }else if(mode=='film'){if(!document.hidden)filmStep(dt)}
 else if(mode=='menu')menuTime+=dt;
 if(mode=='play'||film||t-lastRender>=49||firstFrame){drawFrame(scene());lastRender=t;
 if(firstFrame){firstFrame=false;$('chapter').hidden=false;$('resume').disabled=false;$('outside').disabled=false;$('start').disabled=false;$('start').textContent='Iniciar partida'}}
 requestAnimationFrame(loop)
}
async function boot(){
 try{resize();drawFrame=await engine(cv);loop(performance.now())}
 catch(e){$('fail').hidden=false;$('fail').textContent='Não foi possível iniciar. '+e.message;console.error(e)}
}
boot()
