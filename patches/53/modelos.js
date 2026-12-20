'use strict';
const packedArray=(str,Type)=>{let bytes=atob(str),a=new Uint8Array(bytes.length);for(let i=0;i<a.length;i++)a[i]=bytes.charCodeAt(i);return new Type(a.buffer)};
const animation=packedArray(infectadoDados.a,Float32Array),nFloats=infectadoDados.joints*12;
const inverseBind=packedArray(infectadoDados.invBind,Float32Array),parents=infectadoDados.parents;
const localStride=parents.length*7;
const attackDuration=1.13,hitDuration=.52;
function ease01(t){t=clamp(t);return t*t*(3-2*t)}
// Interpolate translations and normalized, shortest-path local quaternions.
function blendLocal(dst,a,ia,b,ib,t){
 for(let i=0;i<localStride;i+=7,ia+=7,ib+=7){
  for(let k=0;k<3;k++)dst[i+k]=mix(a[ia+k],b[ib+k],t);
  const sign=a[ia+3]*b[ib+3]+a[ia+4]*b[ib+4]+a[ia+5]*b[ib+5]+a[ia+6]*b[ib+6]<0?-1:1;
  let sum=0;
  for(let k=3;k<7;k++){const q=mix(a[ia+k],sign*b[ib+k],t);dst[i+k]=q;sum+=q*q}
  const inv=1/sqrt(max(1e-12,sum));
  for(let k=3;k<7;k++)dst[i+k]*=inv
 }
}
function sampleLocal(out,clip,u){
 let [start,n]=infectadoDados.clips[clip],v=clamp(u)*(n-1),i=min(n-2,floor(v));
 blendLocal(out,animation,(start+i)*localStride,animation,(start+i+1)*localStride,v-i)
}
function compose34(dst,k,a,i,b,j){
 for(let r=0;r<3;r++,i+=4,k+=4){
  const x=a[i],y=a[i+1],z=a[i+2];
  dst[k]=x*b[j]+y*b[j+4]+z*b[j+8];
  dst[k+1]=x*b[j+1]+y*b[j+5]+z*b[j+9];
  dst[k+2]=x*b[j+2]+y*b[j+6]+z*b[j+10];
  dst[k+3]=x*b[j+3]+y*b[j+7]+z*b[j+11]+a[i+3]
 }
}
// Rotate the joint basis without touching the underlying animation clip or bone length.
function deflect(m,i,j,a){
 let c=cos(a),s=sin(a);
 for(let row=0;row<12;row+=4){
  let x=m[row+i],y=m[row+j];m[row+i]=c*x+s*y;m[row+j]=c*y-s*x
 }
}
function buildPose(e){
 let t=1-e.hit/hitDuration,pulse=e.dead||!e.hitBone?0:sin(PI*t)*exp(-3.4*t)*3.27;
 let leg=e.hitBone>=45,arm=e.hitBone>=8&&!leg;
 let limp=e.limp&&!e.dead?clamp(e.limp*2.4)*clamp(e.animSpeed)*(.5+.5*sin(e.cycle*TAU)*e.badSide):0;
 let q=e.local,m=e.localMat,g=e.global;
 for(let k=0,j=0;k<parents.length;k++,j+=7){
  const x=q[j+3],y=q[j+4],z=q[j+5],w=q[j+6],i=k*12;
  m[0]=1-2*(y*y+z*z);m[1]=2*(x*y-z*w);m[2]=2*(x*z+y*w);m[3]=q[j];
  m[4]=2*(x*y+z*w);m[5]=1-2*(x*x+z*z);m[6]=2*(y*z-x*w);m[7]=q[j+1];
  m[8]=2*(x*z-y*w);m[9]=2*(y*z+x*w);m[10]=1-2*(x*x+y*y);m[11]=q[j+2];
  if(pulse){
   if(k==3&&(leg||arm))deflect(m,0,1,e.hitSide*pulse*(arm?.17:.11));
   if(k==e.hitBone&&arm)deflect(m,0,2,.38*e.hitSide*pulse);
   if(k==e.hitBone&&leg)deflect(m,1,2,.24*pulse);
   if(k==4&&!arm&&!leg)deflect(m,1,2,.17*pulse)
  }
  if(limp){
   if(k==2)deflect(m,0,1,.103*e.badSide*limp);
   if(k==(e.badSide<0?46:50))deflect(m,1,2,-.135*limp)
  }
  // Bounded damped secondary joint response over the existing death clip.
  // Preserve parent translations and bone lengths; not a rigid-body ragdoll.
  if(e.dead&&e.fall34){
   const f=e.fall34,t=f.age,env=Math.exp(-5*t)*Math.sin(10*t)*(1-e.dead);
   if(k===2||k===3){deflect(m,0,1,.13*f.roll*env);deflect(m,1,2,.18*f.pitch*env);}
   if(k===8||k===9)deflect(m,0,2,.16*f.roll*env);
  }
  if(parents[k]<0)g.set(m,i);else compose34(g,i,g,parents[k]*12,m,0);
  compose34(e.pose,i,g,i,inverseBind,i)
 }
 // Follow the animated skull, not a fixed height above the floor.
 for(let c=0;c<3;c++){let i=6*12+c*4;e.pose[nFloats+c]=g[i+3]+g[i+1]*.06}
}
function animate(e,dt){
 const special=e.dead?'death':e.hit?'hit':e.swing>0?(e.second?'lunge':'attack'):e.cry>0?'cry':'';
 const action=special||(e.pace>.46?'run':e.pace>.02?'walk':'idle');
 const first=!e.pose;
 if(first){
  e.pose=new Float32Array(nFloats+3);e.global=new Float32Array(nFloats);e.localMat=new Float32Array(12);
  for(let key of ['local','sample','lastLocal'])e[key]=new Float32Array(localStride);
  e.cycle=e.i*.21;e.idleTime=e.i*.3;e.fade=1;e.animSpeed=e.pace/.37;
 }
 const speed=e.pace/.37;
 e.animSpeed=mix(e.animSpeed,speed,1-exp(-dt*15));
 let travel=e.travel??speed*dt;
 e.travel=undefined;
 let run=ease01((e.animSpeed-.92)/1.34);
 let old=e.cycle;e.cycle+=travel/mix(1.28,2.28,run);e.idleTime+=dt*.30;
 if(!special&&travel>.00001&&floor(old*2)!=floor(e.cycle*2))fxAt34('step',e,.6,.12);
 if(!first&&(e.special!==special||e.restartPose)){
  e.lastLocal.set(e.local);e.fade=0;e.fadeLength=special=='hit'?.077:special=='death'?.15:special=='attack'?.158:.195
 }
 e.restartPose=false;e.action=action;e.special=special;
 if(special){
  const t=special=='death'?e.dead:special=='attack'?1-e.swing/attackDuration:special=='lunge'?1-e.swing/1.66:special=='cry'?1-e.cry/1.09:1-e.hit/hitDuration;
  sampleLocal(e.local,special,t)
 }else{
  // Left foot lands at 12% in the walk clip and at 33% in the run clip.
  sampleLocal(e.local,'walk',(e.cycle+.12)%1);
  if(run>0){sampleLocal(e.sample,'run',(e.cycle+.33)%1);blendLocal(e.local,e.local,0,e.sample,0,run)}
  const idle=1-ease01((e.animSpeed-.03)/.51);
  if(idle>0){sampleLocal(e.sample,e.role=='echo'||e.role=='hunter'?'rest':'idle',e.idleTime%1);blendLocal(e.local,e.local,0,e.sample,0,idle)}
 }
 if(e.fade<1){
  e.fade=min(1,e.fade+dt/e.fadeLength);
  blendLocal(e.local,e.lastLocal,0,e.local,0,ease01(e.fade))
 }
 buildPose(e)
}
function headTarget(e){
 if(!e.pose)animate(e,0);
 let dx=e.pose[nFloats],dz=e.pose[nFloats+2];
 return [e.x+cos(e.look)*dx+sin(e.look)*dz,e.pose[nFloats+1],e.z-sin(e.look)*dx+cos(e.look)*dz]
}
function figures(){
 drawEffects();beacons();
 for(let i of items){
 if(i.gone)continue;
 let {x,y,z,kind}=i;
 if(['van','ammo','med'].includes(kind))continue;
 if(kind=='extract'){box(x-.15,y,z,.064,.134,.268,P.files==7?lume:gold,4);continue}
 if(kind=='file'){
  box(x,y,z,.54,.067,.358,gold,8);
  box(x,y+.041,z,.49,.023,.33,bone,8);
  box(x,y+.063,z,.55,.019,.365,[.97,.56,.081],9);
  box(x-.12,y+.08,z,.162,.018,.39,steel,7);
  box(x,y+.29,z,.063,.061,.063,lume,4);continue
 }
 if(kind=='cell'){
  fillet(x,y,z,.38,.32,.25,.026,black,7);box(x,y,z+.13,.35,.15,.022,gold,9);
  for(let a of [-1,1])box(x+.121*a,y+.17,z,.05,.05,.07,a>0?red:steel,2)
 }else if(kind=='help'){
  box(x,y,z,.36,.14,.067,P.radio?lume:ember,4)
 }else if(kind=='switch'){
 box(x,y,z,.072,.37,.132,ember,4);
 for(let k of [-1,1])box(x-.012,y+.21*k,z,.065,.062,.45,gold,7)
 }else if(kind=='door'){
 box(x+.978,y,z+.211,.145,.26,.049,steel,7);box(x+.978,y+.04,z+.183,.089,.07,.028,P.powered?lume:red,4)
 }else if(kind=='ammo'){
 fillet(x,y,z,.259,.133,.156,.012,red,7);
 fillet(x,y+.034,z,.268,.041,.163,.009,gold,9);
 for(let b of [-1,1])box(x+.091*b,y+.002,z,.021,.136,.168,steel,7)
 }else{
 fillet(x,y,z,.297,.168,.21,.049,bone,8);
 fillet(x,y+.013,z,.298,.011,.211,.004,steel,8);box(x,y,z-.108,.13,.038,.012,red,9);box(x,y,z-.11,.038,.122,.01,red,9)
 }}
 if(exterior)for(let j=0;j<134;j++){
  const t=clock+j*359.747,x=sin(j*115.57)*7+sin(clock*.58+j)*1.66,z=30+cos(j*70.73)*29+.43*cos(t);
  const y=(1-((t*.128)%1))*6;
  let p=[x,y,z],u=[.018*cos(t*3),.021*sin(t*3),.012],v=[-.029*sin(t),.024*cos(t),.019*cos(t*2)];
  quad(add(p,u),add(p,v),sub(p,u),sub(p,v),j%2?ox:gold,6)
 }
 if(!exterior)for(let j=0;j<114;j++){
 let x=sin(j*150)*1.6,z=13.99+cos(j*71)*2.63,y=((j*.473-clock*2.2)%4.39+4.39)%4.39;
 let w=.0016;
 quad([x-w,y,z],[x+w,y,z],[x+.004,y+.087,z],[x+.002,y+.087,z],[.42,.52,.54],9)
 }
 let result=pack(faces);faces=[];return result
}

const locomotion17={"Idle":[[-9,12,-18,12,12,-27,6,519,343,96,288,-87,406,56,101,-235,-79],[-9,12,-21,12,13,-46,7,519,343,96,289,-86,406,56,101,-235,-79],[-9,12,-29,12,15,-93,8,519,342,96,289,-86,406,56,101,-235,-79],[-9,12,-39,12,17,-152,10,519,341,96,288,-87,406,56,101,-235,-79],[-9,12,-48,12,18,-205,10,519,340,96,288,-87,406,56,101,-235,-79],[-9,12,-53,12,18,-236,10,519,339,96,288,-86,407,58,101,-232,-78],[-9,12,-55,12,17,-248,8,519,339,96,288,-86,407,58,101,-231,-78],[-9,12,-55,12,17,-254,6,519,339,96,287,-87,406,58,101,-232,-78],[-9,12,-55,12,17,-256,4,519,340,95,287,-86,406,58,101,-232,-78],[-9,12,-54,12,17,-255,2,519,340,95,288,-86,406,57,101,-233,-79],[-9,11,-53,12,17,-252,1,519,340,95,288,-86,405,56,101,-235,-79],[-9,11,-52,12,17,-250,-1,519,341,96,288,-87,405,56,101,-235,-79],[-9,11,-51,12,17,-248,-3,518,341,95,288,-86,405,56,101,-235,-79],[-9,11,-50,12,17,-245,-4,518,342,95,288,-86,405,56,101,-235,-79],[-9,11,-49,12,17,-243,-6,518,342,95,288,-86,405,56,101,-235,-79],[-9,11,-48,12,17,-241,-6,518,342,95,288,-86,405,56,101,-235,-79],[-9,11,-47,11,17,-237,-7,518,343,95,288,-86,405,56,101,-235,-79],[-9,11,-45,11,17,-235,-9,518,343,95,288,-87,405,56,100,-235,-78],[-9,11,-44,11,16,-232,-9,518,344,95,288,-87,405,56,100,-235,-78],[-9,11,-43,11,16,-229,-9,518,344,95,288,-87,405,56,100,-235,-79],[-9,11,-42,11,16,-225,-9,518,344,95,289,-86,405,56,100,-235,-79],[-8,11,-38,11,16,-209,-9,518,345,96,288,-87,405,57,101,-235,-79],[-6,8,-29,9,15,-169,-9,518,347,96,288,-87,403,59,101,-234,-79],[-3,4,-17,5,13,-112,-9,517,349,96,288,-87,399,61,101,-234,-80],[0,-1,-3,0,10,-44,-8,517,352,96,288,-87,395,64,101,-234,-80],[4,-6,11,-5,5,26,-9,516,355,96,288,-87,391,68,101,-234,-80],[8,-11,25,-11,-1,89,-9,516,357,96,288,-87,387,71,101,-234,-81],[11,-16,37,-16,-8,140,-9,515,360,96,288,-86,383,74,101,-234,-81],[14,-20,47,-20,-15,176,-8,515,361,96,288,-86,379,76,101,-234,-81],[16,-22,53,-22,-20,195,-8,514,362,96,287,-86,377,78,101,-234,-81],[17,-22,56,-22,-22,205,-8,516,363,97,288,-85,377,77,103,-237,-82],[17,-22,56,-22,-23,207,-8,516,362,97,288,-86,377,77,103,-237,-82],[16,-22,56,-21,-24,207,-8,516,362,97,288,-86,377,76,103,-237,-82],[16,-21,56,-21,-24,207,-8,515,362,97,288,-86,377,76,103,-236,-82],[15,-21,55,-21,-23,206,-8,515,362,96,288,-86,378,77,102,-236,-82],[15,-21,54,-21,-23,205,-7,515,361,96,288,-86,378,77,101,-234,-81],[14,-20,53,-19,-22,203,-7,515,361,96,288,-86,379,76,101,-235,-81],[13,-19,51,-18,-22,202,-7,515,361,96,288,-86,380,75,101,-234,-81],[12,-17,50,-17,-21,200,-7,515,360,96,288,-86,381,75,101,-234,-81],[11,-16,48,-16,-21,199,-5,515,359,96,288,-86,382,74,101,-234,-81],[10,-14,46,-14,-20,197,-2,515,359,96,288,-87,384,73,101,-234,-81],[9,-13,44,-12,-20,195,-1,516,358,96,288,-87,385,72,101,-234,-81],[8,-11,43,-11,-19,193,2,516,357,96,288,-87,386,71,101,-234,-81],[6,-9,40,-9,-18,191,4,516,356,96,288,-87,388,70,101,-234,-81],[5,-8,38,-7,-17,188,7,516,355,96,288,-87,389,69,101,-234,-80],[4,-6,36,-5,-17,186,7,516,354,96,288,-87,391,68,101,-234,-80],[3,-4,34,-4,-15,181,9,517,353,96,288,-87,392,67,101,-234,-80],[1,-2,31,-2,-14,174,10,517,352,96,288,-87,394,65,101,-235,-80],[0,-1,27,0,-11,163,11,517,351,96,288,-87,395,64,101,-235,-80],[-1,1,23,1,-9,150,10,517,350,96,288,-87,397,63,101,-235,-80],[-2,3,19,3,-6,135,11,518,349,96,288,-87,398,62,101,-235,-80],[-3,4,14,5,-3,117,10,518,348,96,288,-87,399,61,101,-235,-80],[-5,6,9,6,0,97,10,518,347,96,288,-87,400,60,101,-235,-80],[-6,7,4,7,3,76,10,518,347,96,288,-87,402,59,101,-235,-79],[-6,8,0,8,5,54,8,518,346,96,288,-87,403,59,101,-234,-79],[-7,9,-5,10,7,34,8,518,345,96,288,-87,403,58,101,-235,-79],[-8,10,-9,10,9,14,7,518,344,96,288,-87,404,57,101,-234,-79],[-8,11,-13,11,10,-3,7,519,344,96,288,-87,405,57,101,-235,-79],[-9,11,-15,12,11,-15,7,518,344,96,288,-87,405,57,101,-234,-79],[-9,12,-17,12,11,-24,7,519,343,96,288,-87,406,57,101,-234,-79]],"Run":[[0,80,1,81,26,270,-27,545,-209,585,-637,-118,611,304,194,398,38],[0,63,0,64,21,257,-23,512,-181,427,-602,-150,647,344,219,356,-3],[0,24,-1,25,8,217,-12,476,-186,193,-509,-170,689,382,283,244,-82],[0,-23,-3,-23,-8,155,-2,384,-24,131,-372,-105,673,389,365,90,-154],[0,-63,-5,-64,-21,75,-1,368,133,113,-212,-86,528,337,445,-84,-164],[0,-80,-6,-81,-27,-13,-7,413,244,102,-51,-81,361,152,506,-252,-100],[0,-63,-6,-64,-22,-99,-11,479,300,103,96,-83,347,-10,543,-392,-73],[0,-23,-5,-23,-8,-172,-6,528,311,110,219,-84,398,-104,566,-500,-80],[0,24,-3,25,7,-226,7,558,301,130,314,-32,465,-162,579,-576,-97],[0,63,-1,64,21,-259,21,579,287,160,376,23,521,-197,584,-622,-112],[0,80,-1,81,26,-270,27,612,304,194,398,38,545,-209,585,-637,-118],[0,63,0,64,21,-256,23,657,350,229,356,-5,512,-181,427,-602,-150],[0,24,1,25,8,-217,12,689,382,283,244,-82,476,-186,193,-509,-170],[0,-23,3,-23,-8,-155,2,673,389,365,90,-154,384,-24,131,-372,-105],[0,-63,5,-64,-21,-75,1,528,337,445,-84,-164,368,133,113,-212,-86],[0,-80,6,-81,-27,13,7,361,152,506,-252,-100,412,244,102,-51,-72],[0,-63,6,-64,-22,99,11,347,-10,543,-392,-73,479,299,103,96,-82],[0,-23,5,-23,-8,172,6,398,-104,566,-500,-80,527,311,110,219,-84],[0,24,3,25,7,226,-7,465,-162,579,-576,-97,567,309,139,315,-34],[0,63,1,64,21,259,-21,521,-197,584,-622,-112,598,305,176,376,16]],"Walk":[[0,-14,-6,-14,-1,-146,16,530,123,111,218,-16,566,-164,186,-364,-145],[0,-13,-6,-14,-1,-144,16,544,159,118,213,-35,565,-161,183,-358,-143],[0,-11,-6,-12,-1,-138,16,568,200,138,197,-63,563,-154,177,-341,-139],[0,-8,-5,-9,-1,-128,14,592,234,167,172,-91,560,-142,167,-316,-132],[0,-5,-5,-5,-1,-115,12,614,259,202,140,-118,556,-126,156,-283,-123],[0,-1,-4,-1,-1,-100,11,632,276,240,101,-141,552,-107,145,-244,-112],[0,3,-3,2,-1,-82,10,643,284,278,58,-158,549,-87,135,-200,-101],[0,6,-3,6,-1,-62,7,646,285,313,12,-168,546,-65,126,-153,-89],[0,9,-2,9,0,-40,5,639,275,342,-35,-172,544,-42,119,-105,-78],[0,11,-1,11,0,-18,2,625,257,362,-83,-172,543,-20,115,-58,-75],[0,11,0,10,0,4,0,605,231,369,-128,-171,540,1,111,-13,-78],[0,10,1,10,0,26,-2,587,201,368,-169,-169,539,19,109,28,-80],[0,10,2,9,0,46,-4,572,171,365,-205,-167,538,36,110,64,-83],[0,7,2,7,0,65,-6,559,142,359,-237,-167,537,50,110,95,-83],[0,5,3,4,-1,83,-8,549,116,350,-265,-167,535,62,110,122,-83],[0,2,4,1,-1,98,-10,541,91,339,-288,-169,534,73,110,145,-82],[0,-1,4,-2,-1,111,-11,535,68,325,-307,-170,532,81,110,164,-81],[0,-4,5,-4,-1,121,-13,531,46,309,-322,-171,530,87,111,178,-81],[0,-6,5,-7,-1,129,-13,528,26,291,-332,-172,529,92,111,188,-80],[0,-7,5,-8,-1,135,-14,527,7,272,-339,-173,529,94,111,194,-79],[0,-8,5,-9,-1,135,-15,527,-13,250,-341,-172,528,95,110,197,-78],[0,-7,5,-8,-1,135,-14,530,-33,227,-336,-169,537,124,113,193,-90],[0,-7,5,-7,-1,130,-13,533,-49,203,-323,-163,563,185,134,179,-114],[0,-4,5,-5,-1,123,-13,538,-65,179,-301,-152,589,225,165,157,-132],[0,-2,4,-2,-1,113,-12,547,-91,157,-272,-135,612,254,202,128,-146],[0,1,4,1,0,100,-11,553,-103,144,-235,-118,631,273,242,93,-158],[0,4,3,4,0,85,-9,549,-84,134,-194,-108,643,284,281,53,-166],[0,7,3,6,0,68,-7,546,-64,126,-151,-98,646,285,316,9,-170],[0,9,2,9,0,48,-4,544,-43,119,-106,-89,639,276,345,-36,-173],[0,11,1,11,1,27,-3,543,-21,115,-60,-82,625,257,363,-83,-172],[0,11,0,11,1,4,0,540,0,111,-15,-78,605,230,369,-129,-170],[0,11,-1,11,1,-19,2,539,19,110,27,-77,586,198,368,-171,-169],[0,9,-2,9,1,-41,5,538,37,109,66,-77,569,165,360,-210,-168],[0,6,-3,6,0,-62,6,536,52,109,101,-78,555,131,347,-245,-168],[0,3,-4,2,0,-82,9,533,66,109,131,-80,543,97,330,-276,-170],[0,-1,-4,-1,0,-100,11,531,78,109,157,-80,535,62,307,-302,-171],[0,-5,-5,-5,0,-116,13,529,87,110,178,-81,529,26,281,-324,-173],[0,-8,-6,-9,0,-128,15,527,94,110,195,-79,527,-14,250,-342,-172],[0,-11,-6,-12,-1,-138,15,526,100,110,208,-60,532,-63,217,-355,-167],[0,-13,-6,-14,-1,-144,16,525,103,110,215,-27,551,-130,190,-364,-154]],"Crouch":[[0,-6,0,-6,0,3,-2,505,409,96,288,-88,266,328,189,-86,-168],[0,-6,0,-5,0,3,-1,505,409,96,289,-88,266,328,189,-86,-168],[0,-5,0,-5,0,3,-1,505,409,96,289,-88,266,328,189,-86,-168],[0,-5,0,-5,0,4,-2,505,409,96,289,-88,266,328,189,-87,-168],[0,-5,0,-5,0,4,-2,505,409,96,289,-88,266,328,188,-87,-167],[0,-5,0,-5,0,4,-1,505,409,96,289,-88,266,328,188,-87,-168],[0,-5,0,-4,0,4,-1,505,409,96,289,-88,266,328,188,-87,-167],[0,-4,0,-4,0,4,-1,505,409,96,289,-88,266,328,188,-87,-167],[0,-4,0,-4,0,3,-1,505,410,96,289,-88,266,328,188,-87,-167],[0,-3,0,-3,0,3,-1,505,410,96,289,-88,266,328,188,-87,-168],[0,-3,0,-3,0,3,0,505,410,97,288,-89,266,328,188,-87,-168],[0,-2,0,-2,0,2,-1,505,410,97,288,-89,267,328,188,-87,-168],[0,-2,0,-2,0,2,-1,505,410,97,289,-88,267,328,187,-86,-167],[0,-1,0,-1,0,2,0,506,410,97,289,-88,267,328,187,-86,-168],[0,-1,0,-1,0,1,0,506,410,97,289,-88,267,328,187,-86,-168],[0,0,0,0,0,1,-1,506,410,97,289,-88,267,328,187,-86,-168],[0,0,0,1,0,1,-1,506,411,97,289,-88,267,328,186,-86,-167],[0,1,0,1,0,1,0,506,411,97,288,-88,267,328,186,-86,-167],[0,2,0,2,0,1,0,506,411,98,288,-89,267,328,186,-86,-168],[0,2,0,2,0,1,0,506,411,98,288,-89,268,328,186,-86,-168],[0,3,0,3,0,0,0,506,411,98,288,-89,268,328,186,-86,-168],[0,3,0,3,0,0,0,506,411,98,288,-89,268,328,185,-86,-167],[0,4,0,4,0,-1,1,506,411,98,289,-89,268,328,185,-86,-167],[0,4,0,4,0,-1,1,506,411,98,288,-89,268,328,185,-86,-168],[0,4,0,4,0,-1,0,506,412,98,288,-89,269,328,185,-86,-168],[0,5,0,5,0,-1,1,507,412,98,288,-89,269,328,185,-86,-167],[0,5,0,5,0,-1,1,507,412,99,287,-90,269,328,185,-86,-167],[0,5,0,5,0,-1,1,507,412,99,287,-90,269,328,186,-86,-168],[0,5,0,5,0,-2,1,506,412,99,287,-90,269,328,186,-86,-168],[0,5,0,5,0,-2,1,506,412,98,287,-89,269,328,186,-86,-168],[0,5,0,5,0,-2,1,506,412,98,287,-89,269,328,186,-86,-168],[0,5,0,5,0,-3,1,506,412,98,287,-89,269,329,186,-86,-168],[0,5,0,5,0,-3,1,506,412,98,287,-89,269,329,186,-86,-168],[0,5,0,5,0,-3,1,506,411,98,287,-89,269,329,186,-86,-168],[0,4,0,5,0,-3,2,506,411,99,287,-90,269,329,186,-86,-168],[0,4,0,5,0,-3,2,506,411,99,287,-90,269,329,186,-86,-167],[0,4,0,4,0,-4,2,507,411,99,287,-90,269,329,186,-86,-167],[0,4,0,4,0,-4,2,506,411,98,287,-89,269,329,186,-86,-168],[0,4,0,4,0,-4,2,506,411,98,287,-89,269,329,186,-86,-168],[0,3,0,3,0,-4,1,506,411,98,287,-89,269,328,186,-86,-168],[0,3,0,3,0,-4,2,506,411,98,288,-89,268,328,185,-86,-167],[0,2,0,2,0,-4,1,506,411,98,288,-89,268,328,186,-86,-168],[0,2,0,2,0,-3,1,506,411,98,288,-89,268,328,186,-86,-168],[0,1,0,1,0,-3,2,506,411,97,288,-88,268,328,186,-86,-167],[0,0,0,1,0,-3,1,506,411,97,289,-88,268,328,186,-86,-167],[0,0,0,0,0,-2,1,506,410,97,289,-88,267,328,187,-86,-168],[0,-1,0,-1,0,-2,1,506,410,97,289,-88,267,328,187,-86,-168],[0,-1,0,-1,0,-1,1,506,410,97,289,-88,267,328,187,-86,-168],[0,-2,0,-2,0,-1,1,505,410,97,289,-88,267,328,187,-86,-167],[0,-2,0,-2,0,-1,0,505,410,97,288,-89,267,328,188,-86,-168],[0,-3,0,-3,0,0,0,505,410,97,289,-89,266,328,188,-87,-168],[0,-3,0,-3,0,1,0,505,410,96,289,-88,266,328,188,-87,-168],[0,-4,0,-4,0,1,0,505,410,96,289,-88,266,328,188,-87,-167],[0,-4,0,-4,0,1,-1,505,409,96,289,-88,266,328,188,-87,-167],[0,-5,0,-4,0,2,-1,505,409,96,289,-88,266,328,188,-87,-167],[0,-5,0,-5,0,3,-2,505,409,96,288,-88,266,328,188,-86,-167],[0,-5,0,-5,0,3,-1,505,409,96,288,-88,266,328,189,-86,-168],[0,-5,0,-5,0,4,-2,505,409,96,288,-88,266,328,189,-86,-168],[0,-6,0,-5,0,4,-1,505,409,96,288,-88,266,328,189,-86,-168],[0,-6,0,-5,0,3,-1,505,409,96,289,-88,266,328,189,-86,-168]]};
// Burak Uzun, BasicCharacterAnimations. Millimetres, in-place, seam frame removed.
function motion17(){
 const crouch=clamp((1.46-P.y)/.755),walk=clamp(P.gait*1.16),run=P.run;
 function sample(key,t){
  let a=locomotion17[key],x=(t-floor(t))*a.length,j=floor(x);
  return a[j].map((v,i)=>mix(v,a[(j+1)%a.length][i],x-j)*.001)
 }
 const t=P.phase/TAU,a=sample('Idle',clock*.48),b=sample('Crouch',clock*.48);
 const w=sample('Walk',-t),r=sample('Run',.48-t);
 const m=a.map((v,i)=>mix(mix(v,b[i],crouch),mix(w[i],r[i],run),walk*(1-.44*crouch)));
 return {m,crouch,walk,run}
}
function elbowDepth17(){
 return -.056+.046*strikePose(P.strike)[1]-.173*ease01((-P.pitch-.71)/.72)
}
function playerPose(track=motion17()){
 let bones=new Float32Array(11*12);
 const {m,crouch,walk,run}=track;
 const hip=[m[0]*.53,.921-.51*crouch-.026*walk-.036*run+clamp(m[1]*.54,-.034,.034),-.268-.083*crouch];
 const set=(j,p,x,y,z)=>bones.set([x[0],y[0],z[0],p[0],x[1],y[1],z[1],p[1],x[2],y[2],z[2],p[2]],12*j);
 const thorax=basis(m[5]*.38,.08*crouch,m[6]*.55);
 set(1,hip,thorax[0],mul(thorax[1],1-.54*crouch),thorax[2]);
 const segment=(j,a,b)=>{
  const y=sub(b,a),x=unit(cross(y,[0,0,1])),z=unit(cross(x,y));
  set(j,a,x,mul(y,1/.42),z)
 };
 let yaw=P.bodyYaw,C=cos(yaw),S=sin(yaw),speed=max(.01,hypot(P.vx,P.vz));
 let lateral=(C*P.vx-S*P.vz)/speed,forward=(S*P.vx+C*P.vz)/speed;
 set(8,add(hip,[0,.618-.259*crouch,.06+.13*crouch]),...basis(0,P.pitch*.36,0));
 for(let side of [-1,1]){
  const i=side<0?7:12,k=side<0?2:5;
  let step=walk*(mix(m[i+3],m[i+3]+.08,run)+.055)*(.86-.41*crouch);
  let lift=max(0,m[i+2]-.111)*walk*(.63-.25*crouch);
  let joint=add(hip,[side*.098,0,0]);
  let foot=[side*(.136+.054*crouch)+step*lateral*.55,.094+lift,-.211+.056*side*(1-walk)+step*forward];
  let v=sub(foot,joint),len=hypot(...v),axis=unit(v),ref=[.19*side+lateral*walk*.34,0,1];
  let knee=add(mix3(joint,foot,.5),mul(unit(sub(ref,mul(axis,dot(axis,ref)))),sqrt(max(.002,.421**2-len*len*.25))));
  segment(k,knee,joint);segment(k+1,foot,knee);
  set(k+2,foot,...basis(side*.123,clamp((m[i+4]+.091)*3.3,-.52,.29)*walk,0));
  const shoulder=add(hip,[side*.19,.424-.182*crouch,.025+side*m[5]*.24]);
  const elbow=[side*.255,P.y-.304+.044*crouch,elbowDepth17()];
  segment(side<0?9:10,elbow,shoulder)
 }
 return bones
}
function strikePose(remaining){
 const t=clamp(1-remaining/.51);
 function pulse(a,b,c){return ease01((t-a)/(b-a))*(1-ease01((t-b)/(c-b)))}
 return [pulse(0,.21,.41),pulse(.19,.44,.94),pulse(.43,.59,1)]
}
function hands(scene){
 const {eye,axes}=scene,aim=P.aim,progress=1-P.load/1.24,raise=sin(progress*PI),[wind,hit,returning]=strikePose(P.strike);
 const low=ease01((-P.pitch-.68)/.69)*(1-aim)*(1-hit);
 const support=clamp(sin((progress-.09)*PI*1.17)*1.43);
 const dip=sin(P.phase+.83)*scene.bob*.58,run=P.run*(1-hit);
 // Recoil builds over the first 30 ms, followed by a longer return.
 const time=(1-P.kick)/5.8;
 const kick=34*time*exp(1-34*time)*(1-.29*aim)*clamp(P.kick*5);
 const tuck=(P.tuck||0)*(1-raise)*(1-.35*hit),float=(1-aim)*comfort;
 const lagX=(P.driftX||0)*float,lagY=(P.driftY||0)*float;
 let pos=[.113*(1-aim)+scene.sway-.09*raise+.064*wind-.102*hit-.055*returning+.125*low,-.127+.106*aim+dip+.044*kick+.055*raise-.034*run+.035*wind+.065*hit-.022*returning-.088*low,.277+.095*aim-.064*kick-.058*raise-.023*wind+.082*hit+.013*returning+.018*low];
 pos[0]+=.172*lagX+.052*tuck;
 pos[1]+=.144*lagY-.041*tuck+.0027*float*sin(clock*1.83+.49);
 pos[2]-=.115*tuck;
 let rot=basis(-.19*(1-aim)-raise*.45-run*.41+lagX-.52*tuck+.19*wind-.265*hit+.11*low,.031*(1-aim)+kick*.204+raise*.53-.27*run+.18*wind+.157*hit-.10*returning+lagY+.43*tuck,-.063*(1-aim)+raise*.91+.22*run-.21*wind+.15*hit+.12*returning+lagX*.69-.31*tuck+.037*kick);
 const aimSpace=basis(P.yaw,P.pitch,0);
 const turn=(v,a)=>[0,1,2].map(i=>a[0][i]*v[0]+a[1][i]*v[1]+a[2][i]*v[2]);
 let offset=add(eye,turn(pos,aimSpace)),orientation=rot.map(v=>turn(v,aimSpace));
 let mag=clamp(sin((progress-.15)*PI*1.54)*1.29);
 const slideBack=.043*clamp(P.kick*2-1)+.036*max(0,1-abs(progress-.86)*18);
 const bone=(x,y,z)=>[1,0,0,x, 0,1,0,y, 0,0,1,z];
 return {offset,orientation,bones:[...bone(0,0,0),...bone(-support*.031,-support*.051-mag*.213,mag*.027),...bone(0,0,-slideBack),...bone(-mag*.023,-mag*.212,mag*.034)]}
}
// 0.48: one authoritative visual pose for the authored pistol mesh.
// No re-targeted soldier hands or world-space free-arm translation.
function sub48pistolPose(scene,state,runBlend=0,fireBlend=0,time=0){
 const sat=x=>Math.max(0,Math.min(1,x));
 const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
 const pulse=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t));
 const aim=sat(state.aim||0),load=state.load>0,t=load?sat(1-state.load/1.24):0;
 const ready=pulse(0,.16,.85,1,t),reach=pulse(.05,.17,.78,.96,t);
 const mag=pulse(.19,.39,.49,.73,t),rack=pulse(.79,.85,.89,.96,t);
 const run=sat(runBlend)*(1-ready),phase=state.phase||0;
 const kick=sat(state.kick||0),recoil=kick*sat(fireBlend+.4);
 const tuck=sat(state.tuck||0)*(1-ready),strike=state.strike>0?Math.sin(Math.PI*sat(1-state.strike/.51)):0;
 const side=(scene.sway||0)*.40*(1-aim),bob=(scene.bob||0)*.38*Math.sin(phase+.5);
 const breath=.0015*Math.sin(time*1.8)*(1-aim);
 const crouch=sat((1.46-state.y)/.755);
 const p=[.135*(1-aim)+side+.045*run-.046*ready+.042*tuck-.075*strike,
          -.159+.124*aim+bob+breath-.045*run+.034*ready+.022*recoil-.030*tuck+.012*crouch,
          .352+.041*aim+.011*run-.023*ready-.027*recoil-.075*tuck+.017*crouch+.035*strike];
 const rot=basis(-.115*(1-aim)+.065*run-.21*ready-.30*tuck-.17*strike,
                  .016*(1-aim)+.17*run+.19*ready+.11*recoil+.23*tuck+.12*strike,
                  -.045*(1-aim)-.10*run+.25*ready-.14*tuck+.032*recoil);
 const a=basis(state.yaw,state.pitch,0);
 const turn=v=>[0,1,2].map(i=>a.reduce((sum,c,j)=>sum+c[i]*v[j],0));
 const offset=sub40add(scene.eye,turn(p)),orientation=rot.map(turn);
 const delta=[-.014*mag,-.151*mag,.018*mag];
 // At full reach the support hand shares the exact magazine translation.
 const left=[delta[0]-.024*reach-.085*run,
             delta[1]-.043*reach-.115*run+.012*Math.sin(phase)*run+.035*rack,
             delta[2]+.012*reach-.065*run-.026*rack];
 const angle=-.30*run,co=Math.cos(angle),si=Math.sin(angle);
 const bone=(x,y,z)=>[1,0,0,x,0,1,0,y,0,0,1,z];
 const bones=[...bone(0,0,0),1,0,0,left[0],0,co,-si,left[1],0,si,co,left[2],
              ...bone(0,0,-Math.max(.033*kick,.032*rack)),...bone(...delta)];
 return {offset,orientation,bones};
}

const actorVert=`#version 300 es
precision highp float;
layout(location=0) in vec3 P;
layout(location=1) in vec3 N;
layout(location=2) in vec2 tc;
layout(location=3) in vec2 oc;
layout(location=4) in vec4 joints;
layout(location=5) in vec4 weights;
uniform vec4 palette[159];
uniform mat3 orient,axes;
uniform float brace;
uniform vec3 elbowL,elbowR;
uniform bool gloves;
uniform highp int part;
uniform vec3 offset,eye;
uniform vec2 proj;
uniform highp int pass;
out vec3 pos,norm,restP;
out vec2 uv,aoUV;
out float arm;
void main(){
 vec4 r0=vec4(0),r1=r0,r2=r0;
 for(int k=0;k<4;k++){
 int a=3*int(joints[k]);float w=weights[k];
 r0+=palette[a]*w;r1+=palette[a+1]*w;r2+=palette[a+2]*w;}
 vec4 s=vec4(P,1);
 vec3 p=vec3(dot(r0,s),dot(r1,s),dot(r2,s));
 pos=offset+orient*p;
 // Authored first-person hand geometry must remain rigidly attached to its
 // own skinning. Elbow fitting is only a bounded world/shadow sleeve effect.
 if(gloves&&part==0&&pass!=2){
  float left=0.;
  for(int k=0;k<4;k++)if(int(joints[k])==1)left+=weights[k];
  left=clamp(left,0.,1.);
  vec3 end=mix(vec3(.156,-.163,-.221),vec3(-.218,-.117,-.321),left);
  vec3 target=mix(elbowR,elbowL,left);
  float u=smoothstep(.12,max(.121,-end.z),-P.z);
  vec3 delta=target-(offset+orient*end);
  pos+=delta*min(1.,.09/max(length(delta),.0001))*u;
 }
 norm=orient*vec3(dot(r0.xyz,N),dot(r1.xyz,N),dot(r2.xyz,N));
 restP=P;uv=tc;aoUV=oc;arm=P.z;
 if(pass==6){
  vec2 q=pos.xz-eye.xz+vec2(.54,-.35)*pos.y;
  gl_Position=vec4(q*.5,.94-pos.y*.85,1.);return;
 }
 if(pass==5){
  vec3 l=vec3((pos.x+pos.y*.54)/66.+.5,(pos.z-pos.y*.35-30.)/82.+.5,.96-pos.y*.027);
  gl_Position=vec4(l*2.-1.,1.);return;
 }
 vec3 v=pos;if(pass==1)v.y=-v.y;
 v=(v-eye)*axes;
 gl_Position=vec4(v.xy*proj,v.z*1.00029-.042,v.z);
}`;
const actorFrag=`#version 300 es
precision highp float;
uniform highp int pass;
uniform vec3 offset,eye,dir,lamps[28],tint;
uniform vec4 fx;
uniform highp int part;
uniform bool day,campMode,selfBody47;
uniform highp sampler2D sunMap;
uniform sampler2D albedo,detail,orm;
in vec3 pos,norm,restP;
uniform sampler2D grit;
uniform float drizzle;
uniform vec2 signalRG;
`+rainOptics+localLighting+`
in float arm;
in vec2 uv,aoUV;
out vec4 o;
// 0.49: bounded GGX reflection for the camera view. World lighting is unchanged.
vec3 spec49(vec3 n,vec3 v,vec3 l,vec3 base,float rough,float metal){
 float nv=max(.001,dot(n,v)),nl=max(0.,dot(n,l));
 if(nl<=0.)return vec3(0.);
 vec3 h=normalize(v+l+n*.00001);
 float nh=max(0.,dot(n,h)),vh=clamp(dot(v,h),0.,1.);
 float a2=pow(max(.32,rough),4.);
 float den=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159265*max(.000001,den*den));
 float k=pow(rough+1.,2.)*.125;
 float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 vec3 F0=mix(vec3(.04),base,metal);
 vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 return min(vec3(1.25),D*G*F/max(.004,4.*nv));
}
void main(){
 if(pass==3||pass>=5){o=vec4(1);return;}
 vec3 p=pos,e=eye;if(pass==1)e.y=-e.y;
 if(selfBody47&&pass==0&&(length(p-e)<.16||p.y>e.y-.18))discard;
 vec3 view=normalize(e-p),N=normalize(norm);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 vec3 a=dFdx(p),b=dFdy(p);
 float hand=pass==2?1.:0.;
 vec3 tex=texture(albedo,uv).rgb;
 vec3 map=texture(detail,uv).rgb*2.-1.;
 vec3 prop=texture(orm,uv).rgb;
 float ao=texture(orm,aoUV).r;
 vec3 T=cross(b,N)*dx.x+cross(N,a)*dy.x;
 vec3 B=cross(b,N)*dx.y+cross(N,a)*dy.y;
 float strength=inversesqrt(max(1e-19,max(dot(T,T),dot(B,B))));
 if(pass==2){
  // Preserve the source color, including painted steel and nonmetal grips.
  vec2 micro=restP.xz*76.+restP.y*vec2(23.,-31.);
  float grain=texture(grit,micro).r-.5;
  float footprint=max(length(dFdx(micro)),length(dFdy(micro)));
  float resolved=1.-smoothstep(.28,.95,footprint);
  tex=clamp(tex*(1.+grain*resolved*(part==0?.075:.045)),0.,1.);
 }
 if(pass!=2)map.y=-map.y;
 if(dot(N,view)<0.)N=-N;
 float relief=pass==2?(part==0?.64:.78):.83;
 N=normalize(N*max(.35,map.z)+(T*map.x+B*map.y)*strength*relief);
 float metallic=pass==2&&part!=0?clamp(prop.b,0.,.92):.035;
 float rough=clamp(prop.g,.31,.87);
 if(pass==2&&part==0){rough=clamp(rough,.63,.89);metallic=.015;}
 else if(pass==2){rough=clamp(rough,.39,.88);}
 if(part==5){
  float grain=texture(grit,restP.xz*38.+restP.y*vec2(7.,-9.)).r;
  tex=vec3(.105,.113,.121)*( .86+.30*grain);
  metallic=.48;rough=.68;ao=max(.65,ao);
 }
 if(pass!=2&&part==2){tex=vec3(.57,.478,.352);rough=.44;ao=.84;}
 if(pass!=2&&part==0)tex*=tint*vec3(.8,.92,.95);
 if(pass!=2&&part==1)tex=mix(tex,vec3(dot(tex,vec3(.3,.6,.1))),.26)*vec3(.84,.97,.93);
 if(pass!=2){
  vec2 texel=vec2(restP.x+restP.z*.62,restP.y-.38*restP.z);
  vec3 dirt=texture(grit,texel*2.5).rgb;
  vec3 pore=texture(grit,texel*8.7).rgb;
  if(part==4){
   vec2 thread=restP.xy*vec2(1040.,880.)+restP.z*190.;
   float weave=sin(thread.x)*cos(thread.y)*exp(-.26*length(fwidth(thread)));
   tex=vec3(uv,aoUV.x)*(.72+.27*dirt.r+.31*pore.g+.052*weave);
   ao=.91;rough=.68-.18*drizzle;metallic=aoUV.y>1.5?.64:.025;
   N=normalize(norm+.14*(pore-.5));if(dot(N,view)<0.)N=-N;
  }else if(part==3){
   vec3 dye=vec3(uv,aoUV.x);
   float rust=smoothstep(.41,.77,dirt.g*.68+pore.b*.35+dirt.r*.25);
   float stain=smoothstep(.54,.71,dirt.b*.62+pore.g*.34+pore.r*.12);
   tex=mix(dye,vec3(.205,.135,.068),rust*.8);
   tex=mix(tex,vec3(.22,.038,.024),stain*.93);
   tex*=.42+.65*pore.r+.24*dirt.r;
   ao=.86;rough=.69-.14*drizzle;metallic=.014;
   if(aoUV.y>1.5){metallic=.67;rough=.48;}
   else if(aoUV.y>.5){tex+=vec3(.21)*fx.y*smoothstep(.78,.96,dot(-view,dir));rough=.45;}
   N=normalize(norm+(pore-.5)*.26);if(dot(N,view)<0.)N=-N;
  }else if(part==1){
   tex=mix(tex,vec3(.315,.289,.246)*(.66+dirt.r),.32);
   tex*=.69+.49*pore.r+.16*dirt.g;
  }
 }
 if(day)rough=max(.22,rough-.18*drizzle);
 float sunVisibility50=0.;
 vec3 irradiance=vec3(.095,.123,.151)*(.78+.32*N.y);
 if(day){
  // Sample the player position for the near-camera model, not the moving animation.
  vec3 lp=pass==2?e:p;
  vec3 l=vec3((lp.x+lp.y*.54)/66.+.5,(lp.z-lp.y*.35-30.)/82.+.5,.96-lp.y*.027);
  float s=step(l.z-.0018,texture(sunMap,l.xy).r);
  sunVisibility50=s;
  irradiance=vec3(.41,.498,.523)*(.82+.35*N.y)+s*vec3(.72,.62,.44)*max(0.,dot(N,normalize(vec3(-.54,1.,.35))));
  irradiance*=mix(vec3(1.),vec3(.687,.754,.84),drizzle);if(signalRG.x>0.)irradiance+=rescueLight(p)*.61;
  if(pass!=2)irradiance+=vec3(.11,.115,.118);
  if(pass==2)irradiance*=.76;
 }
 if(day)irradiance=irradiance*vec3(.69,.82,.88)+(campMode?vec3(.14):pools(p,N,view,.09));
 irradiance+=flareLight(p,N);
 vec3 glint=vec3(0);
 float gloss=clamp(2./pow(rough,4.)-2.,6.,180.);
 vec3 base49=tex*tex;
 if(pass==2&&day){
  vec3 skyL=normalize(vec3(-.54,1.,.35));
  glint+=sunVisibility50*spec49(N,view,skyL,base49,rough,metallic)*vec3(.48,.44,.39);
 }
 float dist=length(e-p);
 for(int i=0;i<15;i++){
 if(day&&i<14)continue;
 vec3 light;vec3 rgb;
 if(i==14){
 light=eye-p;
 float cone=smoothstep(.81,.974,dot(-view,dir));
 rgb=(vec3(.93,.953,1.)*fx.y*cone*(2.6+7.*smoothstep(1.2,6.,dist))+vec3(1.,.46,.18)*fx.z*19.)/(1.+dist*dist);
 if(pass==2){
  // Avoid an unconditional head-on white light that makes the model look plastic.
  rgb=vec3(.023,.027,.033)+vec3(.77,.84,.92)*fx.y*cone*.37+
      vec3(1.,.48,.21)*fx.z*1.75;
 }
 }else{
 light=lamps[i*2]-p;
 rgb=lamps[i*2+1]*.73/(1.+dot(light,light));
 }
 vec3 L=normalize(light);
 float nl=max(.0,dot(N,L));
 irradiance+=rgb*(.038+nl);
 float nh=max(.0,dot(N,normalize(L+view)));
 if(pass==2)glint+=rgb*spec49(N,view,L,base49,rough,metallic);
 else glint+=rgb*nl*pow(nh,gloss)*(.024+.15*metallic)*(.38+gloss*.024);
 }
 float rim=pow(1.-max(0.,dot(N,view)),3.);
 vec3 c=(tex*tex*irradiance+glint+(.006+.03*metallic)*rim)*(.21+.79*ao);
 if(pass==2){
  // Approximate broad environment reflection, with a low energy floor for
  // dark metals. No new environment map or ray-tracing dependency.
  vec3 reflection50=reflect(-view,N);
  float sky50=mix(smoothstep(-.25,.65,reflection50.y),N.y*.5+.5,rough*rough);
  vec3 env=day?mix(vec3(.045,.043,.039),vec3(.24,.29,.34),sky50):vec3(.025,.030,.038);
  vec3 F0=mix(vec3(.04),base49,metallic);
  vec3 F=F0+(1.-F0)*rim*.40;
  vec3 diffuse=base49*irradiance*(1.-metallic*.58);
  c=(diffuse+glint+env*F*(.65+.35*(1.-rough)))*mix(.34,1.,clamp(ao,0.,1.));
 }
 if(pass!=2)c*=smoothstep(-.09,.25,p.y);
 else if(part==0)c*=.91+.09*smoothstep(-.15,.005,arm);
 c*=1.46;
 c=pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.48));
 if(pass!=2){
  if(day)c=mix(c,mix(vec3(.705,.764,.773),vec3(.552,.608,.606),drizzle),1.-exp(-.009*dist-.00022*dist*dist-.014*drizzle*dist));else c=mix(c,vec3(.271,.337,.36),1.-exp(-.036*max(0.,dist-1.)));
 }
 if(pass!=2){
  c+=flareScatter(e,view,dist);
  if(day&&!campMode)c+=streetHaze(e,view,dist);
 }
 o=vec4(c,1.);
}`;
// AK-47 original source animation; per-mesh palettes stay within the existing 53-joint shader.
function sub38samplePalette(out,frames,joints,clipTime){
 const stride=joints*12,n=frames.length/stride;
 const t=Math.max(0,Math.min(n-1,clipTime*30));
 const i=Math.floor(t),j=Math.min(n-1,i+1),f=t-i;
 for(let k=0;k<stride;k++)out[k]=frames[i*stride+k]*(1-f)+frames[j*stride+k]*f;
 return out;
}
function sub38pose(scene,viewOnly=false){
 const aim=clamp(P.aim||0),run=clamp(P.run||0)*(1-aim),load=P.load>0;
 const phase=P.phase||0,tuck=clamp(P.tuck||0),kick=load?0:clamp(P.kick||0);
 const bob=(scene.bob||0),sway=scene.sway||0;
 const aimSpace=viewOnly?scene.axes:basis(P.yaw,P.pitch,0);
 const turn=v=>[0,1,2].map(i=>aimSpace[0][i]*v[0]+aimSpace[1][i]*v[1]+aimSpace[2][i]*v[2]);
 const pos=[mix(.22,.004,aim)+sway*.48+.045*run,-.245+.128*aim+sin(phase)*bob*.32-.045*run+.018*kick,.515+.015*aim-.018*kick-.045*tuck];
 const rotation=basis(-.075*(1-aim)-.32*run-.35*tuck,.025+.13*kick-.31*run+.32*tuck,-.04*(1-aim)+.23*run);
 return {offset:add(scene.eye,turn(pos)),orientation:rotation.map(turn),bones:[],reloadTime:load?4-P.load:0};
}
// Optional city soldier, body-only first integration. Original arms and idle tracks retained in asset.
let sub39Promise=null;
function sub39load(){
 if(sub39Promise)return sub39Promise;
 sub39Promise=new Promise(resolve=>{
  if(globalThis.SUBSOLO_SOLDIER39){resolve(globalThis.SUBSOLO_SOLDIER39);return;}
  const s=document.createElement('script');s.src=new URL('../Assets/citysoldier39.js',document.baseURI).href;
  s.onload=()=>resolve(globalThis.SUBSOLO_SOLDIER39||null);s.onerror=()=>resolve(null);
  document.head.append(s);
 });
 return sub39Promise;
}
// Matrices are row-major 3x4; compose the game's motion with calibrated source references.
function sub39palette(out,pose,slots,refs){
 for(let j=0;j<slots.length;j++){
  const k=slots[j]*12,b=refs[slots[j]];
  for(let r=0;r<3;r++){
   const t=k+r*4,a=pose[t],c=pose[t+1],d=pose[t+2],q=j*12+r*4;
   for(let l=0;l<4;l++)out[q+l]=a*b[l]+c*b[4+l]+d*b[8+l]+(l===3?pose[t+3]:0);
  }
 }
 return out;
}

// 0.40: original soldier sleeves + skinned hands; two-bone IK in world space.
// All weapon-specific offsets are visual calibration in the game's converted model space.
const sub40profiles={
 pistol:{hip:[.165,-.185,.435],ads:[.002,-.066,.48],right:[0,-.055,-.025],left:[-.032,-.060,.010],run:.57,recoil:.20,duration:1.45,mag:[0,-.112,-.014]},
 trooper:{hip:[.18,-.188,.43],ads:[.002,-.043,.49],right:[-.008,-.062,-.010],left:[-.026,-.065,.030],run:.50,recoil:.27,duration:2.35,muzzle:[-.0066,.01665,.20766217]},
 ak12:{hip:[.205,-.235,.535],ads:[0,-.084,.535],right:[0,-.082,.007],left:[-.005,-.024,.310],run:.36,recoil:.12,duration:2.10,mag:[0,-.105,.18],muzzle:[0,.031,.67022]},
 akmn:{hip:[.216,-.245,.535],ads:[0,-.080,.535],right:[0,-.091,-.027],left:[-.006,-.023,.310],run:.40,recoil:.16,duration:2.25,mag:[0,-.105,.19],muzzle:[0,.032,.61826]},
 shotgun:{hip:[.205,-.235,.46],ads:[0,-.050,.48],right:[0,-.050,-.025],left:[0,-.030,.329],run:.38,recoil:.34,duration:2.65},
 knife:{hip:[.255,-.215,.405],ads:[.22,-.23,.43],right:[.018,-.032,-.015],left:[-.32,-.15,-.11],run:.44,recoil:0,duration:0}
};
// 0.43: the imported shotgun was authored with its barrel toward -Z.
function sub43weaponVertices(key,encoded){
 const src=packedArray(encoded,Float32Array);
 if(key!=='shotgun')return src;
 const v=new Float32Array(src);
 // Proper rotation (determinant +1): no mirror, index reversal or UV change.
 for(let i=0;i<v.length;i+=18){
  v[i]=.03252236-v[i];v[i+2]=.420-v[i+2];
  v[i+3]=-v[i+3];v[i+5]=-v[i+5];
 }
 return v;
}
// 0.42: calibrated hand closure, independent finger chains and grip frames.
const sub42fingers=[
 [38,39,40],[42,43,44],[46,47,48],[50,51,52],[54,55,56]
];
const sub42curl=[
 [.12,.32,.20], // thumb opposition
 [.26,.40,.27], // relaxed index, no over-flexion
 [.65,.83,.43],
 [.70,.88,.46],
 [.72,.86,.43]
];
function sub42digit(n,sign){
 const q=n-(sign<0?23:0);
 for(let i=0;i<sub42fingers.length;i++){const j=sub42fingers[i].indexOf(q);if(j>=0)return [i,j];}
 return null;
}
const sub40clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const sub40mix=(a,b,t)=>a+(b-a)*t;
const sub40v=(a,b,t)=>a.map((x,i)=>sub40mix(x,b[i],t));
const sub40dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const sub40add=(a,b)=>a.map((x,i)=>x+b[i]);
const sub40sub=(a,b)=>a.map((x,i)=>x-b[i]);
const sub40mul=(a,s)=>a.map(x=>x*s);
const sub40norm=a=>Math.hypot(...a);
const sub40unit=(a,f=[0,0,1])=>{const n=sub40norm(a);return n>1e-7?sub40mul(a,1/n):f.slice()};
const sub40cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub40smooth=x=>{x=sub40clamp(x);return x*x*(3-2*x)};
const sub40frame=(along,side)=>{
 const a=sub40unit(along);
 let b=sub40sub(side,sub40mul(a,sub40dot(side,a)));
 if(sub40norm(b)<1e-6)b=sub40cross(Math.abs(a[1])<.9?[0,1,0]:[1,0,0],a);
 b=sub40unit(b);return [a,b,sub40unit(sub40cross(a,b))];
};
const sub40rot=(from,to)=>[0,1,2].map(i=>[0,1,2].map(j=>to.reduce((v,c,k)=>v+c[i]*from[k][j],0)));
const sub40apply=(r,v)=>r.map(a=>sub40dot(a,v));
const sub40affine=(r,origin,dest)=>r.flatMap((row,i)=>[...row,dest[i]-sub40dot(row,origin)]);
const sub40point=(m,p)=>[0,4,8].map(k=>m[k]*p[0]+m[k+1]*p[1]+m[k+2]*p[2]+m[k+3]);
const sub40identity=[1,0,0,0,0,1,0,0,0,0,1,0];
// Solve elbow bend using actual upper-arm and forearm lengths from GLB.
function sub40ik(shoulder,wanted,pole,a,b){
 const diff=sub40sub(wanted,shoulder),axis=sub40unit(diff);
 const d=sub40clamp(sub40norm(diff),Math.abs(a-b)+.001,a+b-.001);
 const wrist=sub40add(shoulder,sub40mul(axis,d));
 let bend=sub40sub(pole,sub40mul(axis,sub40dot(pole,axis)));
 if(sub40norm(bend)<1e-5)bend=sub40cross(axis,Math.abs(axis[1])<.95?[0,1,0]:[1,0,0]);
 bend=sub40unit(bend);
 const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));
 return {shoulder,elbow:sub40add(shoulder,sub40add(sub40mul(axis,along),sub40mul(bend,height))),wrist};
}
function sub40prep(data){
 const nodes=new Map(data.joints.map(j=>[j.node,j]));
 const point=n=>nodes.get(n).world.slice(0,3).map(a=>a[3]);
 const sides=[{sign:1,clav:34,upper:35,lower:36,hand:37,index:42,pinky:54},{sign:-1,clav:57,upper:58,lower:59,hand:60,index:65,pinky:77}];
 for(const a of sides){
  a.s=point(a.upper);a.e=point(a.lower);a.w=point(a.hand);
  const middle=sub40mul(sub40add(point(a.index),point(a.pinky)),.5);
  // Both palms must point toward the gripping surface, despite mirrored anatomy.
  const along=sub40sub(middle,a.w),crossHand=sub40sub(point(a.index),point(a.pinky));
  a.palm=sub40frame(along,sub40mul(crossHand,a.sign));
  a.palmLength=sub40clamp(sub40norm(along),.040,.105);
  // Verify orientation from the natural bend of the middle finger in bind pose.
  const midBase=a.hand+9,midTip=a.hand+11;
  if(sub40dot(sub40sub(point(midTip),point(midBase)),a.palm[2])<0)
   a.palm=sub40frame(a.palm[0],sub40mul(a.palm[1],-1));
  a.l1=sub40norm(sub40sub(a.e,a.s));a.l2=sub40norm(sub40sub(a.w,a.e));
  // Process the actual hierarchy parent-first, independent of source array ordering.
  const descendants=data.joints.filter(j=>j.node>=a.hand&&j.node<=a.hand+19);
  const depth=j=>{let n=0;while(j&&j.node!==a.hand&&n<32){j=nodes.get(j.parent);n++;}return n;};
  a.desc=descendants.sort((x,y)=>depth(x)-depth(y)).map(j=>j.node);
 }
 const children=new Map();for(const j of data.joints)if(!children.has(j.parent))children.set(j.parent,j);
 return {nodes,sides,point,children};
}
function sub40armMatrices(rig,shoulders,targets,bodyAxes){
 const result=new Map();
 for(let i=0;i<2;i++){
  const a=rig.sides[i],target=targets[i],shoulder=shoulders[i],sign=a.sign;
  const pole=sub40add(sub40mul(bodyAxes[0],sign*.95),sub40mul(bodyAxes[1],-1.25));
  const ik=sub40ik(shoulder,target.wrist,pole,a.l1,a.l2);
  const targetPalm=sub40frame(target.along,target.across);
  const refSide=[0,0,1],targetSide=bodyAxes[2];
  const r1=sub40rot(sub40frame(sub40sub(a.e,a.s),refSide),sub40frame(sub40sub(ik.elbow,ik.shoulder),targetSide));
  // Keep the forearm roll aligned to the palm instead of twisting to camera forward.
  const r2=sub40rot(sub40frame(sub40sub(a.w,a.e),a.palm[1]),sub40frame(sub40sub(ik.wrist,ik.elbow),targetPalm[1]));
  const palm=sub40rot(a.palm,targetPalm);
  result.set(a.clav,sub40affine(sub40rot(sub40frame([0,1,0],[1,0,0]),sub40frame(bodyAxes[1],bodyAxes[0])),a.s,ik.shoulder));
  result.set(a.upper,sub40affine(r1,a.s,ik.shoulder));
  result.set(a.lower,sub40affine(r2,a.e,ik.elbow));
  const hand=sub40affine(palm,a.w,ik.wrist);
  // Source finger articulation retained: descendants use separate matrices with
  // small hierarchical flex rotations at original finger pivots (no mesh scaling).
  for(const n of a.desc){
   if(n===a.hand){result.set(n,hand);continue;}
   const j=rig.nodes.get(n),parent=result.get(j.parent)||hand,pivot=rig.point(n);
   const parentRot=[parent.slice(0,3),parent.slice(4,7),parent.slice(8,11)];
   const child=rig.children.get(n);
   const seg=child?sub40unit(sub40sub(rig.point(child.node),pivot)):sub40unit(sub40sub(pivot,rig.point(j.parent)),a.palm[0]);
   const digit=sub42digit(n,a.sign);
   // The curl axis lives in the original bind frame. Map the palm normal
   // toward the weapon, then bend each phalanx toward that normal.
   // Thumb opposes the other fingers, toward the pinky side in each mirrored hand.
   const inward=digit?.[0]===0?sub40unit(sub40add(a.palm[2],sub40mul(a.palm[1],-.50*a.sign))):a.palm[2];
   const axis=sub40unit(sub40cross(seg,inward),a.palm[1]);
   const grip=sub40clamp(target.flex||0);
   const angle=digit?sub42curl[digit[0]][digit[1]]*grip*(digit[0]===1?(target.trigger??1):1)*(digit[0]===0?.70:.88):0;
   const c=Math.cos(angle),sn=Math.sin(angle),t=1-c,[x,y,z]=axis;
   const local=[[c+x*x*t,x*y*t-z*sn,x*z*t+y*sn],[y*x*t+z*sn,c+y*y*t,y*z*t-x*sn],[z*x*t-y*sn,z*y*t+x*sn,c+z*z*t]];
   const r=parentRot.map(row=>[0,1,2].map(k=>sub40dot(row,local.map(v=>v[k]))));
   result.set(n,sub40affine(r,pivot,sub40point(parent,pivot)));
  }
 }
 return result;
}
// 0.44: rifle-specific visual reload tracks. The support hand and the
// detachable magazine share exactly the same animated local transform.
function sub44rifleTrack(key,t){
 const a=key==='ak12';
 const start=a?.23:.25, out=a?.41:.44, back=a?.62:.65, seat=a?.79:.82;
 const f=sub40smooth((t-start)/(out-start))*sub40smooth((seat-t)/(seat-back));
 const grip=sub40smooth((t-.06)/(start-.06))*sub40smooth((.98-t)/(.98-seat));
 const angle=(a?-.17:-.32)*f,c=Math.cos(angle),sn=Math.sin(angle);
 const pivot=sub40profiles[key].mag;
 const shift=[a?-.018*f:-.025*f,-(a?.17:.19)*f,(a?.022:.045)*f];
 const rot=[[1,0,0],[0,c,-sn],[0,sn,c]];
 const destination=sub40add(pivot,shift);
 const matrix=sub40affine(rot,pivot,destination);
 return {grip,travel:f,matrix,destination};
}
// 0.45: separate sidearm reload choreography, sharing the pistol's existing
// magazine and slide bones. Trooper remains a static model (no cylinder skin).
function sub45sidearmTrack(key,t){
 const pistol=key==='pistol',ease=(a,b)=>sub40smooth((t-a)/(b-a));
 const hold=(a,b,c,d)=>ease(a,b)*(1-ease(c,d));
 const cfg=sub40profiles[key];
 if(pistol){
  const carry=hold(.05,.19,.70,.78),travel=hold(.19,.42,.50,.70);
  const slide=hold(.79,.87,.91,.98),rack=hold(.84,.90,.91,.96);
  const shift=[-.035*travel,-.195*travel,.022*travel];
  const mag=sub40add(cfg.mag,shift);
  let point=sub40v(cfg.left,mag,carry);
  point=sub40v(point,[-.018,.035,.072-.037*rack],slide);
  return {point,mag,shift,carry,slide,rack,flex:sub40mix(.94,.62,Math.max(carry*.75,slide)),tilt:hold(.04,.22,.87,1)};
 }
 // Revolver: support the frame, move away toward spare ammunition, then
 // return toward the cylinder and re-establish the two-handed grip.
 const service=hold(.04,.22,.82,.99),away=hold(.25,.43,.51,.66);
 const point=sub40v(cfg.left,[-.032,-.005,.048],service);
 const hand=sub40v(point,[-.14,-.22,-.045],away);
 return {point:hand,carry:service,flex:sub40mix(.94,.54,service),tilt:hold(.04,.24,.82,1)};
}
function sub40weaponPose(key,scene,state,viewOnly=false){
 const cfg=sub40profiles[key],aim=sub40clamp(state.aim||0),rawRun=sub40clamp(state.run||0)*(1-aim);
 const tuck=sub40clamp(state.tuck||0),kick=sub40clamp(state.kick||0);
 const reload=state.load>0&&cfg.duration>0,progress=reload?sub40clamp(1-state.load/cfg.duration):0;
 const sidearm=key==='pistol'||key==='trooper',blade=key==='knife';
 const rifle=key==='ak12'||key==='akmn',longGrip=rifle||key==='shotgun';
 const run=reload&&sidearm?0:rawRun;
 const sideTrack=reload&&sidearm?sub45sidearmTrack(key,progress):null;
 const lift=sideTrack?sideTrack.tilt:reload?Math.sin(Math.PI*progress):0;
 const reach=reload?sub40smooth(progress/.21)*sub40smooth((1-progress)/.23):0;
 const swing=key==='knife'&&state.strike>0?Math.sin(Math.PI*sub40clamp(1-state.strike/.65)):0;
 const pos=sub40v(cfg.hip,cfg.ads,aim);
 pos[0]+=(scene.sway||0)*.5+.045*run+.055*tuck-.06*lift-.13*swing;
 pos[1]+=Math.sin(state.phase||0)*(scene.bob||0)*.34-.075*run-.05*tuck+.05*lift+.035*kick+.06*swing;
 pos[2]-=.045*tuck+.02*run+.018*kick+.025*lift-.10*swing;
 const orient=basis(-.10*(1-aim)-cfg.run*run-.38*tuck-.31*lift-.50*swing,.015+cfg.recoil*kick-.24*run+.32*lift+.22*tuck,.04+run*.20+lift*(key==='trooper'?.62:.30)+swing*.35);
 const camera=viewOnly?scene.axes:basis(state.yaw,state.pitch,0);
 const vector=(v,b)=>[0,1,2].map(i=>b.reduce((n,c,j)=>n+c[i]*v[j],0));
 const offset=sub40add(scene.eye,vector(pos,camera)),orientation=orient.map(v=>vector(v,camera));
 const rightDir=sub40unit(blade?[.05,.22,.98]:sidearm?[0,.70,.71]:rifle?(key==='ak12'?[0,.49,.87]:[0,.59,.81]):[0,.58,.81]);
 const rightNormal=sub40unit([-1,0,0]);
 const release=sidearm?sub40smooth((run-.20)/.65):0;
 // The supporting fingers wrap across the fore-end, not along the barrel.
 const supportDir=sidearm?sub40unit([.42,.56,.71]):sub40unit(longGrip?[.80,.10,.60]:[.07,.11,.99]);
 const supportNormal=sidearm?sub40unit([1,.20,0]):sub40unit([.08,.99,0]);
 let leftDir=sub40unit(sub40v(supportDir,[0,-.65,.76],release));
 let leftNormal=sub40unit(sub40v(supportNormal,[1,0,0],release));
 const magTravel=reload?sub40smooth((progress-.22)/.22)*sub40smooth((.79-progress)/.18):0;
 const handPoint=cfg.left.slice();
 const track=rifle&&reload?sub44rifleTrack(key,progress):null;
 if(sideTrack){for(let i=0;i<3;i++)handPoint[i]=sideTrack.point[i];}
 else if(track){
  for(let i=0;i<3;i++)handPoint[i]=sub40mix(handPoint[i],track.destination[i],track.grip);
  leftDir=sub40unit(sub40v(leftDir,[.56,.70,.44],track.grip));
  leftNormal=sub40unit(sub40v(leftNormal,[.87,-.45,.17],track.grip));
 }
 else if(cfg.mag&&reload){const dest=sub40add(cfg.mag,[0,-.16*magTravel,0]);for(let i=0;i<3;i++)handPoint[i]=sub40mix(handPoint[i],dest[i],reach);}
 else if(reload){handPoint[0]-=(key==='shotgun'?.035:.10)*reach;handPoint[1]-=(key==='shotgun'?.085:.16)*reach;handPoint[2]+=(key==='shotgun'?-.18:.025)*reach;}
 if(sidearm){
  handPoint[0]-=.18*release;handPoint[1]-=.19*release;handPoint[2]-=.12*release;
 }else if(blade){handPoint[0]-=.14*run;handPoint[1]-=.18*run;handPoint[2]-=.09*run;}
 const rightAcross=sub40unit(sub40cross(rightNormal,rightDir));
 const leftAcross=sub40unit(sub40cross(leftNormal,leftDir));
 // Orthonormal local grip frames and anatomical palm length. Contact point
 // is in weapon space and remains invariant during idle, aiming and recoil.
 const target=(p,d,across,flex,trigger,gap)=>{
  const normal=sub40unit(sub40cross(d,across));
  return {contact:sub40add(offset,vector(p,orientation)),along:vector(d,orientation),across:vector(across,orientation),normal:vector(normal,orientation),gap,flex,trigger};
 };
 const leftFlex=sidearm?(sideTrack?sideTrack.flex:sub40mix(.94,.32,release)):blade?.38:track?sub40mix(.94,.60,track.grip*(1-track.travel)):sub40mix(.94,.40,reach*(1-magTravel));
 const rightFlex=blade?.80:.78;
 const bones=new Float32Array(48);for(let k=0;k<4;k++)bones.set(sub40identity,k*12);
 bones[2*12+11]=key==='pistol'?-Math.max(kick*.035,(sideTrack?.rack||0)*.037):0;
 if(key==='pistol'&&sideTrack){
  for(let i=0;i<3;i++)bones[36+i*4+3]=sideTrack.shift[i];
 }else if(track)bones.set(track.matrix,3*12);
 else if(!sidearm)bones[3*12+7]=cfg.mag?-magTravel*.16:0;
 return {offset,orientation,bones,targets:[
  target(cfg.right,rightDir,rightAcross,rightFlex,blade?1:.52+.32*kick,.025),
  target(handPoint,leftDir,leftAcross,leftFlex*.80,.93,longGrip?.025:.029)
 ]};
}
// Keep both wrists reachable by translating the complete visual weapon pose,
// rather than stretching the sleeves or detaching the hands from the model.
function sub40fit(rig,shoulders,targets,pose){
 const shift=[0,0,0];
 for(let pass=0;pass<12;pass++){
  for(let i=0;i<2;i++){
   const a=rig.sides[i],p=sub40add(targets[i].wrist,shift),delta=sub40sub(p,shoulders[i]);
   const d=sub40norm(delta),reach=a.l1+a.l2-.006;
   if(d>reach)for(let k=0;k<3;k++)shift[k]-=delta[k]*(d-reach)/d;
  }
 }
 for(let i=0;i<3;i++)pose.offset[i]+=shift[i];
 for(const t of targets)t.wrist=sub40add(t.wrist,shift);
 return shift;
}
function sub40fill(out,sourceNodes,matrices,fallback){
 for(let k=0;k<sourceNodes.length;k++)out.set(matrices.get(sourceNodes[k])||fallback,k*12);
 return out;
}

function sub40akTargets(part,scene,pose,t){
 const palette=sub38samplePalette(part.scratch,part.frames,part.joints,t);
 const vector=v=>[0,1,2].map(i=>pose.orientation.reduce((n,c,j)=>n+c[i]*v[j],0));
 return [[0,[.119,-.085,-.085]],[21,[-.119,-.085,-.085]]].map(([joint,ref])=>{
  const m=palette.subarray(joint*12,joint*12+12);
  return {wrist:sub40add(pose.offset,vector(sub40point(m,ref))),along:vector([m[2],m[6],m[10]]),across:vector([m[0],m[4],m[8]]),flex:0};
 });
}

function sub40worldMatrix(matrix,axes,offset){
 const r=[matrix.slice(0,4),matrix.slice(4,8),matrix.slice(8,12)];
 return [0,1,2].flatMap(i=>[0,1,2,3].map(j=>axes.reduce((n,a,k)=>n+a[i]*r[k][j],j===3?offset[i]:0)));
}


// 0.41: isolate the first-person viewmodel from the body/shadow pose.
// Conservative bounds measured from the imported models (AK-47 across all 121 frames).
const sub41bounds={"ak12":[[-0.044,-0.183,-0.28],[0.025,0.1,0.671]],"akmn":[[-0.045,-0.171,-0.272],[0.03,0.089,0.8]],"trooper":[[-0.026,-0.109,-0.04],[0.013,0.035,0.208]],"shotgun":[[-0.020,-0.081,-0.062],[0.040,0.032,0.474]],"knife":[[-0.033,-0.09,-0.058],[0.076,0.036,0.228]],"pistol":[[-0.06,-0.16,-0.1],[0.06,0.09,0.23]],"ak47":[[-0.309,-0.923,-0.319],[0.13,0.199,0.704]]};
function sub41depth(pose,scene,bounds){
 const axis=scene.axes[2];
 const z=sub40dot(sub40sub(pose.offset,scene.eye),axis);
 const d=pose.orientation.map(v=>sub40dot(v,axis));
 return z+d.reduce((sum,v,i)=>sum+v*(v>=0?bounds[0][i]:bounds[1][i]),0);
}
// Bounds of the AK-47 receiver and stock at each original animation sample.
const sub42akReceiverBounds=[[-0.01686,-0.07285,-0.26239,0.03002,0.11924,0.61081],[-0.01704,-0.07288,-0.26234,0.02984,0.11785,0.61088],[-0.0173,-0.07292,-0.26228,0.02965,0.11636,0.61095],[-0.0176,-0.07295,-0.26221,0.02945,0.11537,0.61102],[-0.01859,-0.07299,-0.26213,0.02923,0.11478,0.61108],[-0.01972,-0.07303,-0.26205,0.029,0.11417,0.61114],[-0.02087,-0.07306,-0.26196,0.02876,0.11353,0.6112],[-0.02206,-0.07309,-0.26186,0.02852,0.11288,0.61124],[-0.02326,-0.07312,-0.26176,0.02826,0.11221,0.61128],[-0.02447,-0.07314,-0.26167,0.028,0.11154,0.61131],[-0.02568,-0.07317,-0.26157,0.02773,0.11086,0.61133],[-0.02688,-0.07318,-0.26146,0.02747,0.11018,0.61134],[-0.02806,-0.0732,-0.26135,0.0272,0.10951,0.61134],[-0.02922,-0.07321,-0.26124,0.02693,0.10885,0.61133],[-0.03034,-0.07323,-0.26114,0.02667,0.10821,0.61132],[-0.03142,-0.07323,-0.26104,0.02642,0.10759,0.6113],[-0.03244,-0.07324,-0.26094,0.02618,0.107,0.61127],[-0.03339,-0.07324,-0.26085,0.02595,0.10645,0.61124],[-0.03427,-0.07324,-0.26077,0.02574,0.10594,0.61121],[-0.03506,-0.07324,-0.2607,0.02555,0.10547,0.61117],[-0.03576,-0.07324,-0.26064,0.02595,0.10507,0.61114],[-0.03636,-0.07324,-0.26058,0.02631,0.10472,0.61111],[-0.03683,-0.07324,-0.26054,0.0266,0.10444,0.61109],[-0.03719,-0.07324,-0.26051,0.02682,0.10423,0.61107],[-0.03741,-0.07324,-0.26049,0.02695,0.1041,0.61105],[-0.03748,-0.07324,-0.26048,0.027,0.10406,0.61105],[-0.04152,-0.07363,-0.26033,0.02791,0.10499,0.61114],[-0.04322,-0.07409,-0.26056,0.02696,0.1081,0.6112],[-0.04381,-0.07465,-0.26084,0.02533,0.11162,0.61116],[-0.04491,-0.07535,-0.26081,0.02425,0.11471,0.61115],[-0.04828,-0.07619,-0.26025,0.02495,0.11613,0.61144],[-0.05368,-0.07713,-0.25927,0.02713,0.11249,0.61197],[-0.05954,-0.07809,-0.25817,0.02949,0.10919,0.61249],[-0.06583,-0.07901,-0.25705,0.03189,0.10634,0.61291],[-0.07221,-0.07984,-0.25598,0.03421,0.10364,0.61318],[-0.07825,-0.08054,-0.25508,0.03631,0.10148,0.61327],[-0.08358,-0.08111,-0.2543,0.03808,0.0998,0.61326],[-0.08796,-0.08159,-0.25362,0.03955,0.09834,0.61325],[-0.09122,-0.08195,-0.25305,0.04071,0.09719,0.61326],[-0.09321,-0.08218,-0.2528,0.0415,0.0964,0.61331],[-0.09377,-0.08227,-0.25264,0.0419,0.09607,0.61341],[-0.09074,-0.08207,-0.25258,0.04214,0.09639,0.61372],[-0.08451,-0.08122,-0.25288,0.04244,0.09797,0.61404],[-0.07862,-0.07933,-0.25374,0.04275,0.10146,0.61384],[-0.0736,-0.07616,-0.25987,0.04304,0.10727,0.60816],[-0.06844,-0.07218,-0.27208,0.04331,0.11981,0.59623],[-0.06428,-0.06806,-0.28434,0.04361,0.13313,0.58393],[-0.06234,-0.06448,-0.29063,0.04396,0.14465,0.5773],[-0.0618,-0.06123,-0.29173,0.04586,0.15444,0.57545],[-0.06113,-0.0578,-0.29248,0.05016,0.16363,0.5735],[-0.06047,-0.05438,-0.29283,0.05593,0.17151,0.5716],[-0.05996,-0.05116,-0.29275,0.06223,0.17755,0.5699],[-0.05969,-0.04832,-0.29233,0.06848,0.18154,0.56853],[-0.05959,-0.04739,-0.29171,0.07376,0.18363,0.56756],[-0.05949,-0.04827,-0.29111,0.07747,0.18423,0.56703],[-0.05912,-0.04871,-0.29077,0.07916,0.18386,0.56695],[-0.05866,-0.04893,-0.29045,0.07955,0.18136,0.56754],[-0.05843,-0.04921,-0.28989,0.07974,0.17642,0.5687],[-0.05832,-0.0495,-0.28927,0.07983,0.17071,0.57],[-0.05824,-0.04976,-0.28875,0.07989,0.16594,0.57106],[-0.0581,-0.05025,-0.28852,0.08001,0.1638,0.57152],[-0.05152,-0.05003,-0.28899,0.08051,0.16429,0.57178],[-0.04493,-0.05002,-0.28948,0.08102,0.16476,0.572],[-0.04511,-0.05011,-0.28939,0.08123,0.16441,0.57204],[-0.04592,-0.05022,-0.28923,0.08144,0.16388,0.57209],[-0.04707,-0.05036,-0.28902,0.08164,0.16311,0.57217],[-0.04826,-0.05052,-0.28878,0.0818,0.16204,0.57232],[-0.04919,-0.05076,-0.28854,0.08191,0.1606,0.57256],[-0.04957,-0.05133,-0.28831,0.08195,0.15872,0.57294],[-0.04948,-0.05249,-0.28795,0.08188,0.15507,0.57371],[-0.04845,-0.0543,-0.28746,0.08176,0.14945,0.57492],[-0.04533,-0.05623,-0.28709,0.08171,0.14344,0.57627],[-0.04315,-0.05776,-0.28706,0.08187,0.13864,0.57747],[-0.03983,-0.05838,-0.28763,0.08327,0.13668,0.5782],[-0.01903,-0.04953,-0.29819,0.11252,0.18564,0.56663],[-0.01556,-0.04923,-0.29992,0.11883,0.19272,0.56415],[-0.01435,-0.04898,-0.30063,0.12045,0.19597,0.56311],[-0.01433,-0.04855,-0.30092,0.11878,0.19819,0.56275],[-0.01661,-0.04835,-0.29906,0.11093,0.18656,0.56665],[-0.02113,-0.05311,-0.29499,0.09722,0.16058,0.57382],[-0.02517,-0.06015,-0.29192,0.08392,0.14223,0.57823],[-0.02808,-0.06278,-0.29082,0.07304,0.1379,0.57945],[-0.03088,-0.06429,-0.29031,0.06231,0.13726,0.57978],[-0.03344,-0.06496,-0.29019,0.05529,0.13846,0.57954],[-0.04152,-0.06513,-0.29024,0.05077,0.14005,0.57903],[-0.04858,-0.06512,-0.29021,0.04885,0.14085,0.57863],[-0.05298,-0.06484,-0.28978,0.04895,0.14164,0.5786],[-0.05695,-0.06406,-0.28889,0.04959,0.14378,0.5789],[-0.06046,-0.06291,-0.28766,0.05063,0.14692,0.57944],[-0.06353,-0.06152,-0.28618,0.05193,0.1507,0.58016],[-0.06616,-0.06001,-0.28458,0.05337,0.15476,0.58095],[-0.06834,-0.05849,-0.28297,0.0548,0.15877,0.58176],[-0.07005,-0.0571,-0.2815,0.05612,0.16241,0.5825],[-0.0713,-0.05596,-0.28028,0.0572,0.16538,0.58311],[-0.07206,-0.05518,-0.27945,0.05793,0.16738,0.58352],[-0.07231,-0.05489,-0.27914,0.0582,0.16811,0.58367],[-0.06779,-0.05673,-0.2787,0.05801,0.16243,0.58523],[-0.06326,-0.05857,-0.27825,0.05782,0.15673,0.58672],[-0.06326,-0.05857,-0.26493,0.05782,0.15673,0.60004],[-0.06326,-0.05857,-0.25161,0.05782,0.15673,0.61336],[-0.06517,-0.0594,-0.25143,0.05662,0.1548,0.61367],[-0.07027,-0.06144,-0.25101,0.05329,0.15006,0.61436],[-0.07765,-0.06407,-0.25054,0.04829,0.14397,0.61509],[-0.08662,-0.06662,-0.25021,0.04207,0.13802,0.61555],[-0.09625,-0.06847,-0.25025,0.03514,0.13383,0.61552],[-0.10517,-0.06897,-0.25086,0.0282,0.1332,0.61481],[-0.10974,-0.06794,-0.25361,0.01949,0.13668,0.61259],[-0.10832,-0.06611,-0.25852,0.00833,0.14122,0.60906],[-0.10684,-0.06526,-0.26361,0.00544,0.1454,0.60549],[-0.10309,-0.06447,-0.26731,0.00441,0.14754,0.60293],[-0.09641,-0.06413,-0.26855,0.00449,0.14816,0.60233],[-0.08754,-0.06437,-0.26813,0.00547,0.14751,0.60318],[-0.07715,-0.06503,-0.26749,0.00679,0.14566,0.60425],[-0.06579,-0.06601,-0.2667,0.00835,0.1428,0.60544],[-0.05407,-0.06719,-0.26584,0.01003,0.13916,0.60664],[-0.04414,-0.06849,-0.26498,0.01172,0.13498,0.60778],[-0.03515,-0.06978,-0.26416,0.01332,0.13058,0.60879],[-0.02724,-0.07096,-0.26346,0.01992,0.12634,0.60963],[-0.02171,-0.07194,-0.2629,0.02524,0.12272,0.61026],[-0.01811,-0.0726,-0.26253,0.02875,0.12018,0.61067],[-0.01686,-0.07285,-0.26239,0.03002,0.11924,0.61081]];
function sub42receiverBounds(time){
 const f=sub40clamp(time/4)*120,i=Math.floor(f),j=Math.min(120,i+1);
 const a=sub42akReceiverBounds[i],b=sub42akReceiverBounds[j];
 return [[0,1,2].map(k=>Math.min(a[k],b[k])-.002),[3,4,5].map(k=>Math.max(a[k],b[k])+.002)];
}
function sub41placeView(key,scene,pose,targets){
 const bounds=key==='ak47'?sub42receiverBounds(pose.reloadTime||0):sub41bounds[key];
 if(!bounds)return;
 const axes=scene.axes;
 const long=key==='ak12'||key==='akmn'||key==='ak47';
 // Keep the stock well ahead of the eye, with no automatic pull toward the torso.
 const minDepth=long?.19:.15;
 const move=Math.max(0,minDepth-sub41depth(pose,scene,bounds));
 const delta=sub40mul(axes[2],move);
 pose.offset=sub40add(pose.offset,delta);
 for(const t of targets)t.wrist=sub40add(t.wrist,delta);
}
function sub41viewShoulders(rig,scene,targets){
 const axes=scene.axes;
 return rig.sides.map((a,i)=>{
  const side=a.sign,base=[side*.29,-.46,i===0?.09:.15];
  let p=scene.eye.map((v,j)=>v+axes.reduce((sum,b,k)=>sum+b[j]*base[k],0));
  const d=sub40sub(targets[i].wrist,p),length=sub40norm(d),reach=a.l1+a.l2-.035;
  // Shift ONLY the invisible virtual shoulder if needed; weapon/wrist stays put.
  if(length>reach)p=sub40add(p,sub40mul(d,(length-reach)/length));
  return p;
 });
}
function sub41viewIndices(part){
 if(part.name.startsWith('hand '))return null; // preserve complete hands/fingers
 if(part.name.startsWith('body add '))return new Uint16Array(0); // upper-arm pads only in world pass
 const verts=packedArray(part.v,Float32Array),inds=packedArray(part.i,Uint16Array);
 const keep=new Uint8Array(verts.length/18);
 for(let i=0;i<keep.length;i++){
  let w=0;
  for(let j=0;j<4;j++){
   const node=part.sourceJoints[verts[i*18+10+j]];
   if(node===36||node===59||(node>=37&&node<=56)||(node>=60&&node<=79))w+=verts[i*18+14+j];
  }
  // Keep the complete forearm/wrist transition; do not cut each triangle
  // at an arbitrary absolute X coordinate from the source pose.
  keep[i]=w>.48?1:0;
 }
 const out=[];
 for(let i=0;i<inds.length;i+=3)if(keep[inds[i]]&&keep[inds[i+1]]&&keep[inds[i+2]])out.push(inds[i],inds[i+1],inds[i+2]);
 return new Uint16Array(out);
}

async function prepareActors(g,program,texture){
 const prog=program(actorVert,actorFrag),uniforms=new Map(),U=n=>{if(!uniforms.has(n))uniforms.set(n,g.getUniformLocation(prog,n));return uniforms.get(n)};
 async function mesh(data){
 let vao=g.createVertexArray();g.bindVertexArray(vao);
 let normalIndex=null,viewIndex=null;
 for(let [kind,array] of [[g.ARRAY_BUFFER,data.gear?data.v:(data.vertexData||packedArray(data.v,Float32Array))],[g.ELEMENT_ARRAY_BUFFER,data.gear?data.i:packedArray(data.i,Uint16Array)]]){
 const buffer=g.createBuffer();g.bindBuffer(kind,buffer);g.bufferData(kind,array,g.STATIC_DRAW);
 if(kind===g.ELEMENT_ARRAY_BUFFER)normalIndex=buffer;}
 if(data.viewIndices){viewIndex=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,viewIndex);
 g.bufferData(g.ELEMENT_ARRAY_BUFFER,data.viewIndices,g.STATIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,normalIndex);}
 ;[3,3,2,2,4,4].forEach((n,i)=>{g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,g.FLOAT,false,72,[0,12,24,32,40,56][i])});
 let sets=[];
 for(let set of data.tex){
 let textures=[];
 for(let [i,src] of set.entries()){
 let img=new Image();img.src=src;await img.decode();textures.push(texture(7+i));
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);g.generateMipmap(g.TEXTURE_2D)}
 sets.push(textures)}
 return (bones,offset,orientation,tint,viewOnly=false)=>{
 g.bindVertexArray(vao);if(viewIndex)g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,viewOnly?viewIndex:normalIndex);g.uniform4fv(U('palette[0]'),bones);g.uniform3fv(U('offset'),offset);g.uniformMatrix3fv(U('orient'),false,orientation.flat());g.uniform3fv(U('tint'),tint);
 let at=0;for(let k=0;k<data.ranges.length;k++){
 if(data.gear){
  g.uniform1i(U('part'),data.player?4:3);g.drawElements(g.TRIANGLES,data.ranges[0],g.UNSIGNED_SHORT,0);return
 }
 let set=sets[min(k,sets.length-1)];
 for(let i=0;i<3;i++){g.activeTexture(g.TEXTURE0+7+i);g.bindTexture(g.TEXTURE_2D,set[i])}
 g.uniform1i(U('part'),data.rigPart??k);g.drawElements(g.TRIANGLES,viewOnly&&viewIndex?data.viewIndices.length:data.ranges[k],g.UNSIGNED_SHORT,at);at+=data.ranges[k]*2
 }
 }
 }
 const sleeves=await mesh(tailoring('sleeves'));
 const silhouette=await mesh(tailoring('helmet'));
 const body=await mesh(tailoring('player'));
 let soldier39=null;
 try{
  const data=await sub39load();
  if(data?.version===1&&data.joints?.length===59&&Array.isArray(data.parts)){
   const mapping=new Map(data.joints.map(j=>[j.node,j.slot])),draws=[],armDraws=[];
   for(const part of data.parts){
    const slots=part.sourceJoints.map(n=>mapping.get(n));
    if(!slots.length||slots.length>53||slots.some(k=>!Number.isInteger(k)||!data.references[k]))throw Error('Paleta do soldado inválida');
    const viewIndices=part.group==='arms'?sub41viewIndices(part):null;
    const draw=await mesh({...part,viewIndices,tex:[data.materials[part.material]]}),scratch=new Float32Array(slots.length*12);
    (part.group==='arms'?armDraws:draws).push({head:part.head,draw,slots,scratch,nodes:part.sourceJoints,hands:part.name.startsWith('hand '),pad:part.name.startsWith('body add '),torso:/^(shir|bproof|body add) /.test(part.name)});
   }
   if(draws.length===7&&armDraws.length===3)soldier39={draws,armDraws,rig:sub40prep(data),refs:data.references};
  }
 }catch(err){console.warn('SUBSOLO: soldado opcional indisponível',err);}

 const gear={};for(let role of ['runner','hunter','echo'])gear[role]=await mesh(tailoring(role));
 const z=await mesh(infectadoDados);
 const h=await mesh(bracosDados);
 let akHand40=null;
 if(typeof sub40ready!=='undefined')sub40ready=!!soldier39;
 // Integrate optional resources directly. No Function/toString rewriting.
 const weapons=Object.create(null);
 let onlyHands=null;
 if(typeof sub24loadLocal==='function'){
  const pack=await sub24loadLocal();
  if(pack){
   try{onlyHands=await mesh({...bracosDados,ranges:[bracosDados.ranges[0]],tex:[bracosDados.tex[0]]});}
   catch(err){sub36packError('Mãos do jogador: '+(err?.message||String(err)));}
   if(onlyHands)for(const key of [...sub24slots.slice(1).filter(k=>k!=='ak47'),'silencer']){
    try{
     const item=pack[key];if(!item?.parts?.length){sub36weaponError(key,'Modelo ausente');continue;}
     const parts=[];
     for(const part of item.parts){
      if(typeof part.v!=='string'||typeof part.i!=='string'||!Array.isArray(part.ranges)||!part.tex?.[0]?.every(t=>typeof t==='string'))throw Error('Malha ou materiais inválidos');
      parts.push(await mesh({...part,rigPart:1,vertexData:sub43weaponVertices(key,part.v)}));
     }
     if(parts.length)weapons[key]=parts;
    }catch(err){sub36weaponError(key,err?.message||String(err));}
   }
  }
  // Independent optional pack. The AK-47 can work even if armas24.js is absent.
  try{
   const rig=typeof sub38loadRig==='function'?await sub38loadRig():null;
   if(rig?.version===1&&rig.fps===30&&rig.frames===121&&rig.parts?.length===4){
    const animated=[];
    for(const part of rig.parts){
     const n=part.joints;
     if(!Number.isInteger(n)||n<1||n>53)throw Error('Paleta AK-47 inválida');
     const frames=packedArray(part.palette,Float32Array);
     if(frames.length!==rig.frames*n*12)throw Error('Animação AK-47 incompleta');
     const draw=await mesh({...part,rigPart:part.name.startsWith('SM_hand')?0:5,tex:[rig.materials[part.material]]});
     const scratch=new Float32Array(n*12);
     if(part.name.startsWith('SM_hand')&&n===42)akHand40={scratch,frames,joints:n};
     animated.push((bones,offset,orientation,tint)=>{
      const t=P.load>0?4-P.load:0;
      if(part.name.startsWith('polySurface18')&&P.load<=0)return;
      draw(sub38samplePalette(scratch,frames,n,t),offset,orientation,tint);
     });
    }
    weapons.ak47=animated;
   }else sub36weaponError('ak47','Pacote animado opcional não instalado');
  }catch(err){sub36weaponError('ak47',err?.message||String(err));}
  sub36finishWeapons(weapons);
 }
 return (scene,pass)=>{
 g.useProgram(prog);g.uniform1i(U('rich'),+richer);setFlare(g,U,scene.flare);g.uniform1i(U('grit'),0);g.uniform1f(U('drizzle'),scene.weather||0);g.uniform2fv(U('signalRG'),scene.signals);g.uniform1i(U('day'),+exterior);g.uniform1i(U('campMode'),+military);g.uniform1i(U('sunMap'),exterior?14:0);
 for(let [i,n] of ['albedo','detail','orm'].entries())g.uniform1i(U(n),7+i);
 g.uniform3fv(U('eye'),scene.eye);g.uniform3fv(U('dir'),scene.torch[2]);g.uniform4fv(U('fx'),scene.fx);
 g.uniformMatrix3fv(U('axes'),false,(pass==3?scene.torch:scene.axes).flat());g.uniform2fv(U('proj'),pass==3?[1,1]:scene.projection);g.uniform1i(U('pass'),pass);
 g.uniform3fv(U('lamps[0]'),lights.flat());
 g.uniform1i(U('gloves'),0);g.uniform1i(U('selfBody47'),0);
 if(pass==6&&(film||mode=='menu'))return;
 if(pass==2||pass==6||pass==1&&!film&&mode!='menu'){
 const right=basis(P.bodyYaw,0,0)[0],front=basis(P.bodyYaw,0,0)[2];
 const center=add([P.x,P.y-.304+.044*clamp((1.46-P.y)/.755),P.z],mul(front,elbowDepth17()));
 g.uniform3fv(U('elbowL'),add(center,mul(right,-.255)));
 g.uniform3fv(U('elbowR'),add(center,mul(right,.255)));
 g.uniform1i(U('gloves'),1);
 const selected=typeof sub24current==='function'?sub24current():'pistol';
 const rigged=selected==='ak47'&&weapons.ak47?.length;
 // The pistol has an authored shared hand/weapon rig. Never mix it with
 // the experimental soldier wrist solver; preserve its original skinning.
 const use40=selected!=='pistol'&&!!soldier39&&(rigged?!!akHand40:!!sub40profiles[selected]);
 const viewOnly=pass===2;
 const weaponPose=rigged?sub38pose(scene,viewOnly):use40?sub40weaponPose(selected,scene,P,viewOnly):hands(scene);
 if(use40){
  const axes40=basis(P.bodyYaw,0,0),root40=[P.x,0,P.z],bodyPose=scene.pose||(scene.pose=playerPose(scene.track));
  const torso40=sub40worldMatrix(sub39palette(new Float32Array(12),bodyPose,[1],soldier39.refs),axes40,root40);
  const targets=rigged?sub40akTargets(akHand40,scene,weaponPose,P.load>0?4-P.load:0):weaponPose.targets;
  if(!rigged)for(let i=0;i<targets.length;i++){
   const t=targets[i],a=soldier39.rig.sides[i];
   t.wrist=sub40sub(sub40sub(t.contact,sub40mul(t.along,a.palmLength*.82)),sub40mul(t.normal,t.gap));
  }
  let shoulders;
  if(viewOnly){
   sub41placeView(selected,scene,weaponPose,targets);
   shoulders=sub41viewShoulders(soldier39.rig,scene,targets);
  }else{
   shoulders=soldier39.rig.sides.map(a=>sub40point(torso40,a.s));
   sub40fit(soldier39.rig,shoulders,targets,weaponPose);
  }
  const matrices=sub40armMatrices(soldier39.rig,shoulders,targets,viewOnly?scene.axes:axes40);
  g.uniform1i(U('gloves'),0);
  for(const part of soldier39.armDraws){
   if(rigged&&part.hands)continue;
   if(viewOnly&&part.pad)continue;
   sub39palette(part.scratch,bodyPose,part.slots,soldier39.refs);
   for(let i=0;i<part.nodes.length;i++){
    const m=matrices.get(part.nodes[i])||sub40worldMatrix(part.scratch.subarray(i*12,i*12+12),axes40,root40);
    part.scratch.set(m,i*12);
   }
   part.draw(part.scratch,[0,0,0],[[1,0,0],[0,1,0],[0,0,1]],[1,1,1],viewOnly);
  }
 }
 const {bones,offset,orientation}=weaponPose;
 const muzzle=sub40profiles[selected]?.muzzle;
 const tip=muzzle?muzzle.reduce((v,c,i)=>add(v,mul(orientation[i],c)),sub(offset,scene.eye)):add(sub(offset,scene.eye),add(mul(orientation[2],rigged?.611:({shotgun:.473,trooper:.208,knife:.227}[selected]||.209)),mul(orientation[1],rigged?.08:selected==='shotgun'?.016:-.002)));
 const z=max(.01,dot(tip,scene.axes[2]));
 if(pass==2)scene.flashUV=[0,1].map(i=>.5+.5*scene.projection[i]*dot(tip,scene.axes[i])/z);
 if(rigged){
  g.uniform1i(U('gloves'),0);
  for(const part of weapons.ak47)part(bones,offset,orientation,[1,1,1]);
 }else if(selected==='pistol'){
  h(bones,offset,orientation,[1,1,1]);
 }else if(!weapons[selected]||!onlyHands)h(bones,offset,orientation,[1,1,1]);
 else{
  if(!use40)onlyHands(bones,offset,orientation,[1,1,1]);
  g.uniform1i(U('gloves'),0);
  for(const part of weapons[selected])part(bones,offset,orientation,[1,1,1]);
  if(selected==='akmn'&&P.attachment24&&weapons.silencer){
   const accessory=add(offset,add(mul(orientation[2],.675),mul(orientation[1],.055)));
   for(const part of weapons.silencer)part(bones,accessory,orientation,[1,1,1]);
  }
 }
 g.uniform1i(U('gloves'),0);
 }
 if(pass!=2){
 if(!film&&mode!='menu'&&(pass==0||pass==1||pass==6)){
  const args=[scene.pose||(scene.pose=playerPose(scene.track)),[P.x,0,P.z],basis(P.bodyYaw,0,0),[1,1,1]];
  const bodyView=pass===0;
  const bodyRoot=bodyView?sub40sub(args[1],sub40mul(args[2][2],.085)):args[1];
  const bodyOrient=bodyView?args[2].map((v,i)=>v.map(x=>x*[.80,1,.84][i])):args[2];
  g.uniform1i(U('selfBody47'),+bodyView);
  if(soldier39){
   for(const part of soldier39.draws){
    if(pass===0&&(part.head||part.torso))continue; // full torso remains in shadows/reflections
    part.draw(sub39palette(part.scratch,args[0],part.slots,soldier39.refs),bodyRoot,bodyOrient,args[3]);
   }
   // New sleeves are drawn with the weapon and shared by reflection/shadow passes.
   const active=typeof sub24current==='function'?sub24current():'pistol';
   if(!bodyView&&(active==='pistol'||(!sub40profiles[active]&&active!=='ak47')))sleeves(...args);
  }else{
   if(bodyView){body(args[0],bodyRoot,bodyOrient,args[3]);}
   else{body(...args);sleeves(...args);silhouette(...args);}
  }
  g.uniform1i(U('selfBody47'),0);
 }
 if(pass==6)return;
 for(let e of mobs){
 if(!e.pose)animate(e,0);
 const rel=[e.x-scene.eye[0],.93-scene.eye[1],e.z-scene.eye[2]],ahead=dot(rel,pass==3?scene.torch[2]:scene.axes[2]);
 if(pass!=5&&(ahead< -1.3||ahead>53||pass!=3&&abs(dot(rel,scene.axes[0]))*scene.projection[0]>ahead+2.1))continue;
 z(e.pose.subarray(0,nFloats),[e.x,0,e.z],basis(e.look,0,0),e.role=='echo'?[.74,1.24,1.45]:e.role=='hunter'?[.82,1.04,.59]:[[1,1,1],[.67,1.13,1.31],[1.48,.89,.48]][e.i%3]);
 const suit=e.role||(e.i==1?'hunter':e.i==2?'runner':'');
 if(gear[suit])gear[suit](e.pose.subarray(0,nFloats),[e.x,0,e.z],basis(e.look,0,0),[1,1,1])
 }
 }
}

}
