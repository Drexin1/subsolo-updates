'use strict';
// 0.23: clearer sign material, restrained lens filtering, true render scale and tactical loading.
const sub23Shots=[[],[],[]];
const sub23Stage=()=>military?2:exterior?1:0;
let sub23LastCapture=-Infinity,sub23Load=null,sub23Timer=0;
const sub23Engine=engine;
engine=async function(canvas){
 const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
 if(!g)return sub23Engine(canvas);
 const source=g.shaderSource;
 g.shaderSource=function(shader,src){
  const edits=[
   ['vec4 signTex=texture(relief,vec3(uv.x,(float(mt-70)+uv.y)*.125,8.));','vec4 signTex=texture(relief,vec3(clamp(uv.x,.002,.998),(float(mt-70)+clamp(uv.y,.018,.982))*.125,8.),-.40);'],
   ['if(signTex.a<.48||f.r<.204)discard;','if(signTex.a<.34)discard;'],
   ['c=signTex.rgb*(.82+.31*g.r);','c=signTex.rgb*(.96+.09*g.r);'],
   ['vec3 rad=c*c*illumination*ao;','vec3 rad=c*c*illumination*ao; if(mt>=70&&mt<78){rad=c*c*clamp(illumination*ao,vec3(.24),vec3(1.45));}'],
   ['.87*smoothstep(.035,.156,contrast)','.52*smoothstep(.035,.156,contrast)'],
   ['.0032*r2*r2*comfort','.00135*r2*r2*comfort'],
   ['c+=clamp((center-soft)*.215,-.026,.026)*(1.-edge)+glow;','c+=clamp((center-soft)*.34,-.045,.045)*(1.-.68*edge)+glow*.57;']
  ];
  for(const [a,b] of edits)src=src.replace(a,b);
  return source.call(this,shader,src);
 };
 let draw;
 try{draw=await sub23Engine(canvas)}finally{g.shaderSource=source}
 return function(s){
  draw(s);
  const now=performance.now(),stage=sub23Stage();
  if(mode==='film'||(!sub23Load&&now-sub23LastCapture<12000))return;
  if(sub23Load&&sub23Load.captured)return;
  sub23LastCapture=now;
  try{
   const pic=document.createElement('canvas');
   pic.width=960;pic.height=Math.max(1,Math.round(960*canvas.height/canvas.width));
   pic.getContext('2d').drawImage(canvas,0,0,pic.width,pic.height);
   const url=pic.toDataURL('image/jpeg',.77);
   const bank=sub23Shots[stage];bank.push(url);if(bank.length>3)bank.shift();
   if(sub23Load&&sub23Load.stage===stage){sub23Load.captured=true;sub23Load.shots=bank.slice();}
  }catch(e){console.warn('Captura de carregamento indisponível',e);if(sub23Load)sub23Load.captured=true;}
 };
};
function sub23Map(stage){
 const bounds=[[-9,9,-4,31],[-17,17,-3,62],[-26,26,-3,63]][stage];
 const blocks=stage===2?camp.blocks:stage===1?district.blocks:blocksInside;
 const goals=stage===2?sectors.map(([x,z,name],i)=>({x,z:z+9,label:name,done:military&&!!(P.files&(1<<i))})).concat([{x:-.62,z:1.73,label:'Extração',done:false}]):
 stage===1?[{x:11.12,z:6.48,label:'Bateria · Farmácia',done:exterior&&!military&&(P.radio||!items.some(i=>i.kind==='cell'&&!i.gone))},{x:0,z:58.91,label:'Rádio · Resgate',done:exterior&&!military&&!!P.radio}]:
 [{x:7.42,z:12,label:'Religar as bombas',done:!exterior&&P.powered},{x:0,z:30.52,label:'Saída do setor 02',done:false}];
 const start=stage===sub23Stage()?{x:P.x,z:P.z}:stage===2?{x:1.54,z:1.57}:{x:0,z:.24};
 return {bounds,blocks,goals,start};
}
const sub23Tips=[
 ['W A S D','Movimente-se pelo cenário.'],
 ['C','Agache para reduzir o ruído e se esconder no mato alto.'],
 ['SHIFT','Corra em trechos seguros. A corrida consome fôlego.'],
 ['BOTÃO DIREITO','Segure para centralizar a mira.'],
 ['R','Recarregue quando estiver em segurança.'],
 ['E','Interaja com portas, painéis e suprimentos.'],
 ['F','Ligue ou desligue a lanterna.'],
 ['Q','Jogue uma garrafa para distrair os infectados.'],
 ['G','Use o sinalizador sonoro para desviar a atenção.'],
 ['ESPAÇO','Esquive na direção do movimento.'],
 ['V','Golpeie de perto ou ataque silenciosamente por trás.'],
 ['H','Use um curativo quando estiver ferido.']
];
function sub23DrawMap(map){
 const c=document.getElementById('tac23'),r=c.getContext('2d');
 const W=c.width=960,H=c.height=640,[l,h,b,t]=map.bounds;
 const s=Math.min((W-120)/(h-l),(H-70)/(t-b)),ox=(W-(h-l)*s)/2,oy=(H-(t-b)*s)/2;
 const x=v=>ox+(v-l)*s,y=v=>oy+(t-v)*s;
 r.fillStyle='#0b1417';r.fillRect(0,0,W,H);
 r.strokeStyle='#233439';r.lineWidth=1;
 for(let i=Math.ceil(l/5)*5;i<=h;i+=5){r.beginPath();r.moveTo(x(i),y(t));r.lineTo(x(i),y(b));r.stroke();}
 for(let j=Math.ceil(b/5)*5;j<=t;j+=5){r.beginPath();r.moveTo(x(l),y(j));r.lineTo(x(h),y(j));r.stroke();}
 r.save();r.beginPath();r.rect(x(l),y(t),(h-l)*s,(t-b)*s);r.clip();
 r.fillStyle='#61716d';r.strokeStyle='#84918a';r.lineWidth=.8;
 for(const a of map.blocks){
  const [x0,z0,x1,z1]=a.local||a;if(![x0,z0,x1,z1].every(Number.isFinite))continue;
  r.save();
  if(a.turn){const [cx,cz,co,si]=a.turn;r.translate(x(cx),y(cz));r.transform(co,-si,si,co,0,0);r.fillRect(x0*s,-z1*s,(x1-x0)*s,(z1-z0)*s);}
  else if(x1>=l&&x0<=h&&z1>=b&&z0<=t)r.fillRect(x(x0),y(z1),Math.max(1,(x1-x0)*s),Math.max(1,(z1-z0)*s));
  r.restore();
 }
 r.restore();r.strokeStyle='#53635e';r.strokeRect(x(l),y(t),(h-l)*s,(t-b)*s);
 const dot23=(p,n,col)=>{
  const X=x(p.x),Y=y(p.z);r.beginPath();r.arc(X,Y,13,0,Math.PI*2);r.fillStyle='#10191d';r.fill();r.strokeStyle=col;r.lineWidth=2;r.stroke();
  r.fillStyle=col;r.font='bold 15px monospace';r.textAlign='center';r.textBaseline='middle';r.fillText(n,X,Y+.5);
 };
 map.goals.forEach((p,i)=>dot23(p,p.done?'✓':String(i+1),p.done?'#86aa92':'#f0bb78'));
 dot23(map.start,'●','#79d9df');
 r.fillStyle='#829792';r.font='13px monospace';r.textAlign='left';r.fillText('5 m',x(l),H-19);
 r.strokeStyle='#829792';r.beginPath();r.moveTo(x(l),H-8);r.lineTo(x(l)+5*s,H-8);r.stroke();
 const legend=document.getElementById('legend23');legend.replaceChildren();
 const player=document.createElement('div');player.textContent='●  Sua posição';player.style.color='#79d9df';legend.append(player);
 map.goals.forEach((p,i)=>{const el=document.createElement('div');el.textContent=(p.done?'✓':String(i+1))+'  '+p.label;el.style.color=p.done?'#86aa92':'#f0bb78';legend.append(el)});
}
function installMenu23(){
 const style=document.createElement('style');style.textContent=`
 #overlay{background:linear-gradient(90deg,#070d10f5 0%,#071015d8 23%,#080e1250 62%,#050a0e30),linear-gradient(0deg,#060b0dc0,transparent 30%);padding-left:8vw}
 #front{width:min(510px,86vw)}#front h1{font-size:clamp(65px,min(12vw,17vh),180px);letter-spacing:.035em;line-height:1;margin:2vh 0 4vh;color:#f3f0e7;text-shadow:0 5px 35px #0009}
 #front #intro{font:13px/1.6 Arial,sans-serif;max-width:350px;color:#bac8c8;margin:0 0 3vh}
 #eyebrow{letter-spacing:.23em;font-size:11px;color:#b5c5bf}#eyebrow:before{height:9px;width:25px}
 #front>button{display:flex;align-items:center;min-width:230px;padding:13px 18px;margin:3px 0;border-left:2px solid #60716b;background:#14201e99;color:#f2eee6!important;letter-spacing:.09em;transition:background .18s}
 #front>button:hover,#front>button:focus-visible{background:#2b3b36;border-color:#e8aa69}
 #front #start{background:#e6af77;color:#111914!important;border-color:#e6af77;margin-bottom:10px;min-width:250px}
 #front #start:hover{background:#ffd09b}#minor{margin-top:22px;gap:24px}#minor button{font-size:11px;letter-spacing:.14em}
 #bottom,#corner{display:none!important}
 #load23{position:fixed;inset:0;z-index:50;background:#080e11;color:#f3f0e7;font-family:Arial,sans-serif;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:20px;padding:5vh 6vw}
 #load23 .lhead{display:flex;justify-content:space-between;align-items:center;gap:15px;border-bottom:1px solid #51615b;padding-bottom:15px}
 #load23 .kicker{font:12px monospace;letter-spacing:.18em;color:#9aaca6;text-transform:uppercase}
 #load23 .brand{font:32px Oswald,Impact,sans-serif;letter-spacing:.12em}
 #load23 .visual{position:relative;overflow:hidden;background:#0d181b;border:1px solid #344841;min-height:0}
 #load23 #photo23{width:100%;height:100%;object-fit:cover;display:block;opacity:.86}
 #load23 #map23{display:flex;height:100%;align-items:center;justify-content:center;gap:20px;padding:12px;min-height:0}
 #tac23{max-width:78%;max-height:100%;object-fit:contain;min-width:0;width:auto;height:100%}
 #legend23{display:grid;gap:13px;font:13px/1.35 monospace;min-width:125px;max-width:25%}
 #load23 .lfoot{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:end}
 #tip23{display:flex;gap:15px;align-items:center;margin-top:10px;font-size:clamp(13px,1.15vw,18px);line-height:1.4}
 #key23{font:bold 13px monospace;color:#edb783;border:1px solid #8f795a;padding:8px 11px;white-space:nowrap}
 #bar23{height:3px;background:#273530;grid-column:1/-1;overflow:hidden}#bar23>i{height:100%;display:block;background:#e7b47a;width:0%;transition:width .12s linear}
 @media(max-width:720px){#load23{padding:3vh 4vw;gap:12px}#legend23{font-size:10px;min-width:80px}#load23 #map23{gap:5px;padding:4px}#tac23{max-width:72%}}
 `;document.head.append(style);
 const screen=document.createElement('section');screen.id='load23';screen.hidden=true;screen.setAttribute('role','status');
 screen.innerHTML='<div class="lhead"><div><div class="kicker">Registro operacional</div><div class="brand">SUBSOLO</div></div><div class="kicker" id="zone23"></div></div><div class="visual"><img id="photo23" alt="Captura do próprio jogo" hidden><div id="map23"><canvas id="tac23"></canvas><div id="legend23"></div></div></div><div class="lfoot"><div><div class="kicker">Dica de controle</div><div id="tip23"><span id="key23"></span><span id="text23"></span></div></div><div class="kicker" id="status23">Preparando partida</div><div id="bar23"><i></i></div></div>';
 document.body.append(screen);
 const el=id=>document.getElementById(id);
 el('intro').textContent='Registro 06 · Estação de bombeamento';
 const previousMenu=menu;
 menu=function(){previousMenu();if(mode==='menu')el('intro').textContent='Registro 06 · Estação de bombeamento';};
 const previousFinish=finishGame;
 finishGame=function(win){previousFinish(win);if(!win)el('intro').textContent=el('intro').textContent.replace(/ Agache com C.*$/,'');};
 const previousBegin=begin;
 let tipIndex=-1;
 try{const n=localStorage.getItem('subsolo.tip23');if(n!==null)tipIndex=Number(n);}catch{}
 if(!Number.isInteger(tipIndex)||tipIndex<0||tipIndex>=sub23Tips.length)tipIndex=Math.floor(Math.random()*sub23Tips.length)-1;
 begin=function(jump=false){
  if(sub23Load)return;
  const before=mode;previousBegin(jump);
  if(mode!=='play'&&mode!=='film')return;
  const resumeMode=mode,stage=jump==='chapter'?2:sub23Stage(),map=sub23Map(stage);
  mode='loading';keys={};aimHeld=false;el('hud').hidden=true;
  if(before==='menu'&&notice.includes('Agachar')){notice='';timeout=0;}
  const bank=sub23Shots[stage];
  sub23Load={stage,captured:false,shots:bank.slice(),started:performance.now(),resumeMode};
  sub23LastCapture=-Infinity;
  el('zone23').textContent=['Estação 06 · Subsolo','Rua das Figueiras','Base 17 · Distrito militar'][stage];
  tipIndex=(tipIndex+1)%sub23Tips.length;try{localStorage.setItem('subsolo.tip23',String(tipIndex));}catch{}
  el('key23').textContent=sub23Tips[tipIndex][0];el('text23').textContent=sub23Tips[tipIndex][1];
  sub23DrawMap(map);screen.hidden=false;
  const img=el('photo23'),mapView=el('map23'),bar=el('bar23').firstElementChild;
  const update=()=>{
   if(!sub23Load)return;
   const elapsed=performance.now()-sub23Load.started,shots=sub23Load.shots;
   const showPhoto=shots.length>0&&elapsed<3000;
   img.hidden=!showPhoto;mapView.hidden=showPhoto;
   if(showPhoto){const idx=Math.min(shots.length-1,Math.floor(elapsed/1500));if(img.getAttribute('src')!==shots[idx])img.src=shots[idx];}
   el('status23').textContent=elapsed<3000?'Preparando partida':'Objetivos da área';
   bar.style.width=Math.min(100,elapsed/5200*100)+'%';
   if(elapsed<5200){sub23Timer=requestAnimationFrame(update);return;}
   const next=sub23Load.resumeMode;sub23Load=null;screen.hidden=true;
   mode=next;prevTime=performance.now();keys={};aimHeld=false;el('hud').hidden=next!=='play';
  };
  update();
 };
 const scale=el('scale');scale.max='1.5';
 resize=function(){
  const ratio=Math.min(quality*Math.max(1,devicePixelRatio),3840/innerWidth,2160/innerHeight);
  cv.width=Math.max(4,Math.round(innerWidth*ratio));cv.height=Math.max(4,Math.round(innerHeight*ratio));
 };
 window.onresize=resize;
}
