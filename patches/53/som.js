'use strict';
let hum=[],room,airTone,rainGain,weatherAt=-1;
function weatherSound(force=false){
 if(!audio||!rainGain||!force&&clock<weatherAt)return;
 weatherAt=clock+.24;
 const damp=isSheltered(P.x,P.z);
 const now=audio.currentTime,w=shower(clock);
 rainGain.gain.setTargetAtTime(w*(damp?.021:.086),now,.29);
 airTone.frequency.setTargetAtTime(exterior?(damp?760:1310+w*450):858,now,.27)
}
function ambienceMode(){
 if(!audio)return;
 const now=audio.currentTime;
 for(let v of hum)v.gain.setTargetAtTime(exterior?.001:.016,now,.22);
 room.gain.setTargetAtTime(exterior?.14:.48,now,.32);
 weatherSound(true)
}
let audio,bus,noiseBuffer,ambience,tail;
function soundOn(){
 if(!audio){
 audio=new AudioContext();bus=audio.createGain();bus.gain.value=.68;
 let limiter=audio.createDynamicsCompressor();bus.connect(limiter);limiter.connect(audio.destination);
 noiseBuffer=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate);
 let a=noiseBuffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=random()*2-1;
 tail=audio.createConvolver();let ir=audio.createBuffer(2,audio.sampleRate*1.8,audio.sampleRate);
 for(let j=0;j<2;j++){let b=ir.getChannelData(j);for(let i=0;i<b.length;i++)b[i]=(random()-.5)*exp(-i/audio.sampleRate*4.2)*(i>1300?1:0)}
 tail.buffer=ir;let reverb=audio.createGain();reverb.gain.value=.48;room=reverb;tail.connect(reverb);reverb.connect(bus);
 ambience=audio.createBufferSource();ambience.buffer=noiseBuffer;ambience.loop=true;let filt=audio.createBiquadFilter();filt.frequency.value=858;airTone=filt;
 let mix=audio.createGain();mix.gain.value=.132;ambience.connect(filt);filt.connect(mix);mix.connect(bus);ambience.start();
 rainGain=audio.createGain();rainGain.gain.value=0;
 const treble=audio.createBiquadFilter();treble.type='bandpass';treble.frequency.value=3900;treble.Q.value=.57;
 ambience.connect(treble);treble.connect(rainGain);rainGain.connect(bus);
 for(let f of [47,49.82,99,145.2]){let osc=audio.createOscillator(),vol=audio.createGain();osc.frequency.value=f;vol.gain.value=.016;osc.connect(vol);vol.connect(bus);osc.start();hum.push(vol)}
 }
 ambienceMode();audio.resume()
}
// 0.34: listener-relative source placement; manual attenuation avoids double distance rolloff.
function spatial34(source,height=1){
 const dx=source.x-P.x,dz=source.z-P.z,dy=height-P.y;
 const distance=Math.hypot(dx,dy,dz);
 const clear=distance<.05||sees(P,source,P.y,height);
 const x=cos(P.yaw)*dx-sin(P.yaw)*dz,forward=sin(P.yaw)*dx+cos(P.yaw)*dz;
 const sheltered=!exterior||isSheltered(source.x,source.z);
 return {x,y:dy,z:-forward,pan:clamp(x/Math.max(.1,distance),-1,1),
  gain:Math.min(1,2.4/Math.max(.1,distance))*(clear?1:.43),
  cutoff:clear?18000:1050,wet:sheltered?.85: .26};
}
function fxAt34(type,source,vol=1,height=1){
 if(!audio)return;
 const spatial=spatial34(source,height);
 if(spatial.gain*vol<.012)return;
 fxSound(type,vol*spatial.gain,spatial.pan,spatial);
}
// Reserve half of the short-lived voices for the player and mission feedback.
const voices36={total:0,spatial:0,peak:0,dropped:0};
function note(freq,end,vol,dur,delay=0,pan=0,kind='noiseBuffer',spatial=null){
 if(!audio||!Number.isFinite(vol)||vol<=0)return;
 if(voices36.total>=64||(spatial&&voices36.spatial>=32)){voices36.dropped++;return;}
let t=audio.currentTime+delay,g=audio.createGain(),p=spatial&&typeof audio.createPanner==='function'?audio.createPanner():audio.createStereoPanner(),s=kind=='noiseBuffer'?audio.createBufferSource():audio.createOscillator(),f=audio.createBiquadFilter();
 f.type='lowpass';let a;
 if(kind=='noiseBuffer'){s.buffer=noiseBuffer;a=f.frequency;f.Q.value=1.8}
 else{s.type=kind;f.frequency.value=kind=='sine'?3300:700;a=s.frequency}
 a.setValueAtTime(freq,t);a.exponentialRampToValueAtTime(end,t+dur);
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.007);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 const extra=[];
 if(spatial&&p.positionX){
  p.panningModel='HRTF';p.distanceModel='inverse';p.rolloffFactor=0;
  p.positionX.value=spatial.x;p.positionY.value=spatial.y;p.positionZ.value=spatial.z;
 }else if(p.pan)p.pan.value=clamp(pan,-1,1);
 s.connect(f);f.connect(g);
 if(spatial){
  const occlusion=audio.createBiquadFilter(),send=audio.createGain();
  occlusion.type='lowpass';occlusion.frequency.value=spatial.cutoff;occlusion.Q.value=.707;
  send.gain.value=spatial.wet;g.connect(occlusion);occlusion.connect(p);p.connect(bus);p.connect(send);send.connect(tail);
  extra.push(occlusion,send);
 }else{g.connect(p);p.connect(bus);p.connect(tail);}
 voices36.total++;if(spatial)voices36.spatial++;
 voices36.peak=Math.max(voices36.peak,voices36.total);
 let released=false;
 const release=()=>{
  if(released)return;released=true;voices36.total--;if(spatial)voices36.spatial--;
  s.onended=null;
  for(const node of [s,f,g,p,...extra]){try{node.disconnect()}catch{}}
 };
 s.onended=release;
 try{s.start(t,kind=='noiseBuffer'?random():0);s.stop(t+dur+.02)}
 catch(e){try{s.stop()}catch{}release();console.warn('Voz de áudio descartada',e);}

}
function fxSound(type,vol=1,pan=0,spatial=null){
 const n=(a,b,c,d,e=0,k='noiseBuffer')=>note(a,b,c*vol,d,e,pan,k,spatial);
 if(type=='flare'){
  n(5900,2240,.21,1.34);n(1550,3490,.075,1.17,.17);
  for(let i=0;i<4;i++)n(3600+random()*1800,840,.16,.064,random()*.31)
 }
 if(type=='wind'){n(620,191,.21,3.46);n(1680,540,.056,2.84,.21);if(random()<.4)for(let i=0;i<3;i++)n(1640+i*89,2490,.038,.21,.59+i*.24,'sine')}
 if(type=='rattle'){for(let i=0;i<6;i++)n(1320+i*122,269,.88,.083,i*.082);n(141,61,.1,.56,.04,'sawtooth')}
 if(type=='radio'){n(3700,2700,.19,.55);n(1000,862,.089,.18,.08,'sine');n(821,1312,.08,.19,.28,'sine');n(1600,2210,.29,.31,.47)}
 if(type=='beep'){n(520,677,.088,.53,0,'sine');n(677,520,.079,.45,.43,'sine')}
 if(type=='chip'){n(2340,510,.44,.13);n(420,197,.51,.22)}
 if(type=='splash'){n(1615,427,.64,.19);n(3000,1200,.13,.25,.045)}
 if(type=='brass'){n(3210,2950,.11,.09,0,'sine');n(5670,3280,.09,.12,.043)}
 if(type=='bodyfall'){n(123,41,.65,.28,0,'triangle');n(830,103,.41,.24,.015)}
 if(type=='step'){n(174+random()*43,65,.77,.32);n(1960,240,.2,.22,.034);n(3800,620,.083,.19,.118)}
 if(type=='fire'){n(6900,67,2.28,.73);n(157,31,.78,.39,0,'sine');n(890,121,.63,1.3,.128);n(6900,3100,.17,.24,.39);n(3240,3190,.041,.41,.405,'sine')}
 if(type=='click')n(4010,727,.3,.093);
 if(type=='load'){n(1560,402,.7,.14);n(3191,902,.57,.18,.44);n(715,366,.68,.19,.83);n(4161,737,.6,.13,1.05)}
 if(type=='alert'){n(341,127,1,1);n(151,54,.22,.88,.05,'sawtooth');n(1062,205,.28,.56,.14)}
 if(type=='pain'){n(208,47,1,.72);n(450,130,.58,.55);n(160,51,.23,.46,.02,'triangle')}
 if(type=='swing'){n(1087,232,.49,.3);n(180,90,.46,.23,.12)}
 if(type=='glass'){n(6880,1043,.81,.74);for(let i=0;i<8;i++)n(1200+i*341,956+i*341,.11,.32,random()*.28,'sine')}
 if(type=='use'){n(636,134,.78,.53);n(912,912,.069,.21,.12,'sine');n(1216,1216,.06,.34,.22,'sine')}
 if(type=='drop'){n(612,1472,.049,.19,0,'sine');n(2391,1034,.078,.28)}
 if(type=='breath'){n(610,220,.5,.86);n(763,286,.33,.83,.68)}
}
