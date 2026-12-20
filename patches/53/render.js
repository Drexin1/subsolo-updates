'use strict';
const vert=`#version 300 es
precision highp float;
layout(location=0) in vec3 P;
layout(location=1) in vec3 N;
layout(location=2) in vec3 C;
layout(location=3) in vec2 UV;
layout(location=4) in float M;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 proj;
uniform highp int pass;
layout(location=5) in vec4 translation;
layout(location=6) in vec3 rotation;
uniform float seconds;
uniform vec3 vehicleShift;
out vec3 pos,norm,col;
out vec2 uv;
flat out int mt;
`+solar+`
void main(){
 mt=int(M+.5);norm=N;col=C;uv=UV;pos=P+vehicleShift;
 if(mt==47){
  mt=7;
  float t=vehicleShift.z/.427;
  vec2 pivot=vec2(.422,P.z<0.?-1.93:2.04);
  mat2 rot=mat2(cos(t),sin(t),-sin(t),cos(t));
  pos.yz=pivot+rot*(P.yz-pivot)+vehicleShift.yz;
  norm.yz=rot*N.yz;
 }
 if(rotation.z>0.){
  mat3 rot=mat3(rotation.x,0.,-rotation.y,0.,1.,0.,rotation.y,0.,rotation.x);
  vec3 size=mt==60?C:vec3(1.);
  norm=rot*(N/size);pos=translation.xyz+rot*(P*size)*translation.w;col=mt==60?vec3(rotation.z):col*rotation.z;
 }
 if(mt==39)pos+=eye*vec3(1.,pass==1?-1.:1.,1.);
 if(((mt>=40&&mt<=43)||mt>=61&&mt<=64)&&pass!=4){
  float w=seconds*1.4+pos.z*.84+pos.x*.64;
  if(mt>=61&&mt<=64){
   float flex=UV.y*UV.y;
   pos.x+=flex*.012*sin(w+UV.x*.8);
   pos.z+=flex*.009*cos(w*1.73);
  }else pos.x+=(sin(w)+.32*sin(w*3.))*(mt==40?.062*UV.x:.021)*smoothstep(.02,.63,pos.y);
 }
 vec3 p=pos;
 if(pass==4){gl_Position=vec4(lightCoord(p)*2.-1.,1.);return;}
 if(pass==1)p.y=-p.y;
 vec3 v=(p-eye)*axes;
 gl_Position=vec4(v.xy*proj,v.z*1.00029-.042,v.z);
}`;
const playerLight=`
uniform highp sampler2D closeMap;
float closeShadow(vec3 p,vec3 origin){
 vec2 st=(p.xz-origin.xz+vec2(.54,-.35)*p.y)*.25+.5;
 if(any(greaterThan(abs(st-.5),vec2(.485))))return 1.;
 float z=.97-.425*p.y-.009;
 float d=max(0.,z-texture(closeMap,st).r);
 float radius=mix(.0017,.0054,smoothstep(.01,.56,d));
 float sum=0.;
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
  sum+=step(z,texture(closeMap,st+vec2(i,j)*radius).r);
 }
 return sum*.04;
}`;
const frag=`#version 300 es
precision highp float;
`+playerLight+`
in vec3 pos,norm,col;
in vec2 uv;
flat in highp int mt;
out vec4 o;
uniform vec3 eye,dir;
uniform vec2 size;
uniform highp int pass;
uniform vec4 fx;
uniform sampler2D grit,bump,lm,letter,mirror;
uniform highp sampler2D depthTex;
uniform mat3 torchMat;
uniform vec3 lamps[28];
uniform vec3 feet[3];
uniform sampler2D cityTex,flora,printTex;
`+solar+surfaces+localLighting+scannedMaterial+`
vec3 compress(vec3 c){
 c*=1.58;
 return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.48));}
float shadow(vec3 p){
 vec3 q=(p-eye)*torchMat;
 if(q.z<.06)return 1.;
 vec2 a=q.xy/q.z*.5+.5;
 float r=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 float z=texture(depthTex,a+vec2(i,j)/1024.).r;
 r+=step(1.000145-.021/q.z-.000014,z);}
 return r/9.;}
void main(){
 if(pass==1&&pos.y<.002)discard;
 vec3 view=(eye*vec3(1,pass==1?-1:1,1))-pos;
 float dist=length(view);view/=dist;
 vec3 n=normalize(norm);if(dot(view,n)<0.)n=-n;
 vec3 an=abs(n);bool ground=an.y>.72;
 vec2 q=ground?pos.xz:(an.x>an.z?pos.zy:pos.xy);
 float t=fx.x;
 vec2 u=q*.31;
 if(mt==3)u*=vec2(.6,3.5);
 if(pass==2)u*=5.5;
 vec3 a=texture(grit,u).rgb,b=texture(bump,u).rgb;
 vec3 grain=texture(grit,u*2.81+.25).rgb;
 vec3 base=col;
 float dirt=a.r*.85+grain.r*.32+.29;
 if(ground) a.b=mix(a.g,grain.r,.45);
 float metal=0.,propRough=1.,propMetal=0.;
 float wet=0.;
 if(mt==60){base=col*scanned(pos,uv,n,propRough,propMetal);metal=.04+propMetal*.6;dirt=1.;}else if(((mt>=40&&mt<=43)||mt>=61&&mt<=64)){
   vec4 h=plant(uv,mt,flora);if(h.a<.35)discard;base*=min(vec3(.89),h.rgb/max(.68,h.a))*(mt>=61?vec3(.91,.94,1.01):vec3(1.245,1.026,.825));dirt=1.;
 }else if(mt>=50){base*=ink(mt,uv);if(grain.r<.235)discard;}
 else if(mt>=20){base*=tile(mt,(mt==31?uv:q*vec2(.45,-.45)))*(mt==31?2.2:1.06);}
 else if(mt==5){
   base=mix(base,tile(27,q*.27)*.67,smoothstep(.39,.81,a.b*.76+grain.g*.48));
   if(pass==1)discard;
   base=mix(base,worn(q*.158,6.,n,.87)*1.09,.54);
   float w=a.g*.68+grain.g*.25+.08*a.r;
   wet=smoothstep(.44,.56,w);
   float l=abs(abs(pos.x)-1.98);
   if((l<.055||abs(mod(pos.z+1.,4.)-2.)<.042&&abs(pos.x)>2.)&&b.b<.69&&a.r>.32) base=vec3(.81,.65,.32);
   if((abs(mod(pos.x+.1,3.)-1.5)<.009||abs(mod(pos.z,3.)-1.5)<.008)&&wet<.5)base*=.41;
   base*=mix(1.,.43,wet);
 }else if(mt==1||mt==0){
   float y=pos.y;
   if(mt==1&&!ground){
    if(y<1.38+a.r*.012&&b.b<.8)base=vec3(.09,.31,.30);
    if(y>1.38&&y<1.46&&a.r>.32)base=vec3(.86,.76,.54);
    if(abs(fract(q.x/1.56)-.5)<.003||abs(fract(y/1.1)-.5)<.005)dirt*=.45;
    float pits=length((fract(q/vec2(.78,.55))-.5)*vec2(.78,.55));
    if(pits<.017)dirt*=.44;
   }
   base=mix(base,tile(21,q*vec2(.26,-.26))*.66,smoothstep(.35,.72,b.b*.33+a.g*.79+(y<.4?.21:0.)));
   if(!ground)base=mix(base,tile(23,q*vec2(.36,-.36))*.88,smoothstep(.58,.76,a.r*.82+grain.b*.46));
   vec3 paint=worn(q*vec2(.38,-.38),0.,n,1.13);
   base=mix(base,paint*.71,.23+.47*smoothstep(.34,.65,grain.r*.35+a.g*.74));
   base=mix(base,worn(q*vec2(.27,-.31),4.,n,.52)*.63,smoothstep(.51,.78,a.g*.6+grain.r*.21+.33*(1.-smoothstep(.01,1.57,y))));
   dirt*=.48+.34*a.b+.31*grain.g+.22*b.b;
   dirt*=.54+.46*smoothstep(.0,.41,y+a.g*.28-.16);
   base=mix(base,vec3(.21,.225,.099),.52*smoothstep(.55,.86,a.g+.15*b.b)*smoothstep(.35,.61,b.b));
 }else if(mt==2){
   metal=.68;base=mix(base,tile(24,q*vec2(.4,-.4)),smoothstep(.38,.67,b.b*.73+a.b*.43));
 }else if(mt>=10){
   float mask=texture(letter,vec2(uv.y,(float(mt-10)+1.-uv.x)*.125)).r;
   if(mask<.5||a.r<.27||grain.r<.19)discard;
 }else if(mt==7){metal=.78;dirt=.77+.32*grain.r+.06*a.r;}
 else if(mt==8){dirt=.66+.37*a.r+.18*grain.r;}
 base*=dirt;
 vec2 slope=mt>=60?vec2(0.):(b.rg-.5)*(mt==7?.07:mt==8?.23:.65)*(1.-wet*.95);
 vec3 du=ground?vec3(slope.x,0,slope.y):(an.x>an.z?vec3(0,slope.y,slope.x):vec3(slope,0));
 n=normalize(n+du);
 vec3 irradiance;
 if(uv.x<-.5||pass==2||mt>=10){
 irradiance=vec3(.076,.107,.123)*(.79+n.y*.39);
 for(int i=0;i<14;i++){
 vec3 l=lamps[2*i]-pos;
 irradiance+=lamps[2*i+1]*(.12+.67*max(0.,dot(normalize(l),n)))/(1.+dot(l,l));}
 }else{irradiance=texture(lm,uv).rgb*2.2973;irradiance*=irradiance;}
 vec3 spec=vec3(0);
 if(metal>0.||ground){
 for(int i=0;i<14;i++){
 vec3 l=lamps[2*i]-pos;
 float gloss=pow(max(0.,dot(n,normalize(normalize(l)+view))),mix(28.,134.,metal));
 spec+=lamps[2*i+1]*(mt==60?propSpec30(n,view,normalize(l),base,propRough,propMetal):vec3((.048+.37*metal)*gloss))/(1.+dot(l,l));}}
 float flash=fx.z;
 float d=dot(-view,dir);
 float beam=smoothstep(.785,.978,d)*.33+smoothstep(.939,.971,d)*.46+.26*smoothstep(.96,1.,d);
 float torch=0.;
 if(pass!=2&&beam>.001&&fx.y>0.)torch=fx.y*beam*(.72+.24*smoothstep(.917,.929,d))*shadow(pos+n*.02);
 float nv=sat(dot(n,view));
 vec3 extra=(vec3(.92,.967,1.)*torch*19.+vec3(1,.47,.18)*flash*19.)/(1.+dist*dist);
 if(pass==2)extra=vec3(.15,.16,.18)+vec3(2.,.98,.46)*flash;
 irradiance+=flareLight(pos,n);
 vec3 rad=base*base*(1.-propMetal*.82)*(irradiance*.76+extra*(.19+.81*nv))+spec+pow(nv,42.)*(metal+.07)*extra*.41;
 if(mt>=10&&mt<20)rad*=.64; if(mt>=20)rad*=.48+.52*smoothstep(-.02,.24,pos.y);
 if(mt==4)rad=col*col*6.;
 if(mt==9)rad=col*col*2.;
 if(mt==5){
 vec2 st=gl_FragCoord.xy/size;
 vec2 wav=texture(grit,q*.77+vec2(t*.037,t*.026)).rg-.5;
 vec2 delta=(b.rg-.5)*(.095-.079*wet)+vec2(wav*.006);
 vec3 refl=texture(mirror,clamp(st+delta,vec2(.001),vec2(.999))).rgb;
 float fres=.14+.78*pow(1.-nv,3.);
 rad+=refl*refl*mix(.078,.91,wet)*fres*1.55;
 for(int i=0;i<3;i++){
 vec2 d=pos.xz-feet[i].xz;
 rad*=1.-.84*exp(-dot(d,d)*5.2);
 }
 }
 if(pos.y<.2)rad*=mix(.54,1.,closeShadow(pos,eye));
 vec3 c=compress(rad);
 float fog=1.-exp(-.036*max(0.,dist-1.));
 vec3 air=vec3(.271,.337,.36);
 if(pass!=2){
 c=mix(c,air,fog);
 c*=vec3(.88,.926,.95);
 for(int i=0;i<14;i++){
 vec3 lp=lamps[i*2]-eye;
 float s=clamp(dot(lp,-view),0.,dist);
 vec3 off=lp+s*view;
 float h=dot(off,off);
 vec3 rgb=lamps[i*2+1];
 if(i<3){
 vec2 horiz=view.xz;
 float along=clamp(dot(lp.xz,-horiz)/max(.001,dot(horiz,horiz)),0.,dist);
 vec3 m=lp+along*view;
 c+=vec3(.049,.072,.084)*exp(-dot(m.xz,m.xz)*.37)*smoothstep(-.9,1.,m.y)*min(1.,dist*.3);
 }
 else c+=rgb*.049*exp(-2.75*h)/(1.+dist*.027);
 }
 c+=vec3(.023,.028,.032)*torch*smoothstep(.5,8.,dist);
 }
 o=vec4(c+flareScatter(eye,view,dist),mt==5&&pass==0?1.-.75*clamp(wet,0.,1.):1.);
}`;
const postV=`#version 300 es
out vec2 st;
void main(){st=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(st*2.-1.,0,1);}`;
const postF=`#version 300 es
precision highp float;
in vec2 st;
uniform sampler2D screenTex;
uniform vec4 fx;
uniform vec2 size,flashUV;
uniform float comfort,sensorNoise;
`+ambientContact+`
out vec4 o;
float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
uniform vec3 cameraOrigin;
uniform mat3 cameraAxes;
uniform highp sampler2D sunDepth;
uniform bool street;
// Integrate scattering along the eye ray only up to the nearest opaque surface.
vec3 haze(vec2 q){
 vec3 p=samplePosition(ivec2(q*size),ivec2(size));
 if(p.z<.1)return vec3(0.);
 float farEnd=min(length(p),street?34.:19.);
 vec3 ray=cameraAxes*normalize(p);
 const int samples=30;
 float h=farEnd/float(samples),jitter=mix(.5,hash(floor(gl_FragCoord.xy)),.35);
 float sum=0.;
 for(int i=0;i<samples;i++){
  float t=(float(i)+jitter)*h;
  vec3 at=cameraOrigin+t*ray;
  if(at.y<0.||at.y>(street?14.:4.52))break;
  vec2 v=at.xz+vec2(.54,-.35)*at.y;
  float scatter;
  if(street){
   vec2 map=v/vec2(66.,82.)+vec2(.5,.13414634);
   float z=textureLod(sunDepth,map,0.).r;
   scatter=smoothstep(-.001,.002,z-(.96-.027*at.y));
   scatter*=.49+.51*smoothstep(3.,12.,t);
  }else{
   vec2 uv=v-vec2(.54,-.35)*4.5;
   vec2 window=uv.y<11.?vec2(-5.32,8.):uv.y<20.?vec2(0.,14.):vec2(5.32,26.);
   vec2 gap=abs(uv-window);
   float width=window.x==0.?1.8:3.52;
   scatter=(1.-smoothstep(width-.39,width+.2,gap.x))*(1.-smoothstep(2.32,2.98,gap.y));
   float grate=abs(fract((uv.x-window.x+width)/.48)-.5);
   scatter*=1.-.69*smoothstep(.22,.5,grate);
   scatter*=.72+.28*sin(uv.y*5.7+sin(uv.x*7.2));
  }
  sum+=scatter*exp(-t*.043)*(.82+.18*sin(at.z*1.74+at.x*.84-fx.x*.48));
 }
 return h*sum*(street?vec3(.019,.015,.009):vec3(.065,.08,.083));
}

 uniform float exposure30;
 vec2 project30(vec3 p){return .5+.5*p.xy/(max(.021,p.z)*invProj);}
 float depth30(vec2 q){return samplePosition(ivec2(q*size),ivec2(size)).z;}
 // Limited opaque-ground SSR. Planar reflections remain as the fallback.
 vec3 groundReflection30(vec2 uv,vec3 base){
  float wet=clamp((1.-texture(screenTex,uv).a)/.75,0.,1.);
  if(wet<.18)return base;
  vec3 p=samplePosition(ivec2(uv*size),ivec2(size));
  if(p.z<.8||p.z>20.)return base;
  vec3 world=cameraOrigin+cameraAxes*p;
  if(world.y<-.15||world.y>.26)return base;
  vec3 n=normalize(transpose(cameraAxes)*vec3(0.,1.,0.));
  vec3 incident=normalize(p),ray=reflect(incident,n);
  float grazing=clamp(-dot(incident,n),0.,1.);
  if(grazing<.025||dot(ray,n)<.025)return base;
  vec3 origin=p+n*.065;
  float prevT=0.;bool valid=false;
  for(int j=1;j<=14;j++){
   float fraction=float(j)/14.;
   float t=.18+13.5*fraction*fraction;
   vec3 at=origin+ray*t;
   if(at.z<.14)break;
   vec2 q=project30(at);
   if(any(lessThan(q,vec2(.008)))||any(greaterThan(q,vec2(.992))))break;
   float z=depth30(q),gap=at.z-z;
   if(z<.8||z>80.){valid=false;continue;}
   if(gap<-.025){valid=true;prevT=t;continue;}
   if(valid&&gap>=0.){
    float lo=prevT,hi=t;
    for(int k=0;k<4;k++){
     float mid=(lo+hi)*.5;
     vec3 a=origin+ray*mid;
     if(a.z>depth30(project30(a)))hi=mid;else lo=mid;
    }
    vec3 hit=origin+ray*hi;
    vec2 h=project30(hit);
    float hz=depth30(h),err=hit.z-hz;
    if(hz<.8||hz>80.||err<-.025||err>clamp(.03+.009*hz,.04,.22))return base;
    vec3 hitWorld=cameraOrigin+cameraAxes*samplePosition(ivec2(h*size),ivec2(size));
    if(hitWorld.y<world.y+.12)return base;
    float edge=smoothstep(.008,.095,min(min(h.x,h.y),min(1.-h.x,1.-h.y)));
    float fade=edge*(1.-smoothstep(7.,13.7,hi))*(1.-smoothstep(13.,20.,p.z));
    float strength=.28*wet*fade*pow(1.-grazing,2.);
    return mix(base,texture(screenTex,h).rgb,strength);
   }
  }
  return base;
 }
float brightness(vec3 c){return dot(c,vec3(.26,.61,.13));}
// Subpixel edge smoothing along the local contour. Keep small texture detail.
vec3 filtered(vec2 uv,vec2 px){
 vec3 c=texture(screenTex,uv).rgb;
 float m=brightness(c);
 float a=brightness(texture(screenTex,uv+vec2(-px.x,px.y)).rgb);
 float b=brightness(texture(screenTex,uv+px).rgb);
 float d=brightness(texture(screenTex,uv-px).rgb);
 float e=brightness(texture(screenTex,uv+vec2(px.x,-px.y)).rgb);
 float lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
 float contrast=hi-lo;
 if(contrast<max(.038,hi*.103))return c;
 vec2 v=vec2((a+b)-(d+e),(a+d)-(b+e));
 v=clamp(v/(min(abs(v.x),abs(v.y))+.024*(a+b+d+e)+.009),vec2(-6.),vec2(6.))*px;
 vec3 s=.5*(textureLod(screenTex,uv-v/6.,0.).rgb+textureLod(screenTex,uv+v/6.,0.).rgb);
 vec3 w=.5*s+.25*(textureLod(screenTex,uv-v*.5,0.).rgb+textureLod(screenTex,uv+v*.5,0.).rgb);
 float lit=brightness(w);
 return mix(c,lit<lo||lit>hi?s:w,.87*smoothstep(.035,.156,contrast));
}
void main(){
 vec2 p=st*2.-1.;float r=dot(p,p);
 float aspect=size.x/size.y;
 vec2 isotropic=p*vec2(aspect,1.);
 float r2=dot(isotropic,isotropic)/(1.+aspect*aspect);
 // Less central magnification; retain bounded radial bodycam distortion.
 float warp=(1.+comfort*(.092*r2+.024*r2*r2))/(1.+.116*comfort);
 vec2 lens=.5*p*warp;
 vec2 q=.5+lens;
 vec2 ca=lens*(.0017*r2*r2*comfort+fx.w*.0035*r2);
 vec3 c=filtered(q,1./size);
 vec3 center=texture(screenTex,q).rgb;
 c.rb+=.71*vec2(texture(screenTex,q+ca).r-center.r,texture(screenTex,q-ca).b-center.b);
 if(rich){
  c=groundReflection30(q,c);
  float ao51=contact(q);
  // AO approximates diffuse visibility; retain some energy in bright highlights.
  c*=mix(ao51,1.,.24*smoothstep(.52,.94,dot(c,vec3(.2126,.7152,.0722))));
 }
 vec3 glow=vec3(0.);
 for(int i=0;i<10;i++){
 float a=float(i)*2.4;
 vec3 s=texture(screenTex,q+vec2(cos(a),sin(a))*float(i)*.0029*vec2(.59,1)).rgb;
 glow+=max(vec3(0.),s-.69)*.065;}
 vec2 px=1./size;
 vec3 soft=(texture(screenTex,q+vec2(px.x,0)).rgb+texture(screenTex,q-vec2(px.x,0)).rgb+texture(screenTex,q+vec2(0,px.y)).rgb+texture(screenTex,q-vec2(0,px.y)).rgb)*.25;
 float edge=smoothstep(.048,.17,length(center-soft));
 c+=clamp((center-soft)*.135,-.017,.017)*(1.-edge)+glow*.76;
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.91);
 float luminance=dot(c,vec3(.2126,.7152,.0722));
 c=mix(c,c*vec3(.983,1.,1.019),1.-smoothstep(.045,.40,luminance));
 c=(c-.28)*1.025+.28;
 if(rich)c+=haze(q)*max(vec3(0.),1.-c);
 float level=dot(c,vec3(.2126,.7152,.0722));
 c*=mix(vec3(.97,.99,1.015),vec3(1.025,1.01,.976),smoothstep(.14,.79,level));
 c+=.020*sin(clamp(c,0.,1.)*3.14159)*(2.*smoothstep(.06,.59,level)-1.);
  // Scene texture is already display-referred; adapt luminance without re-tonemapping.
  c=max(c,vec3(0.));
  c=c*exposure30/(1.+max(0.,exposure30-1.)*c);
  c=max(c,vec3(.004,.005,.006));
 c*=1.-(.14+.12*comfort)*smoothstep(.45,1.85,r);
 c*=1.-.09*comfort*smoothstep(.58,1.02,r2);
 if(fx.z>.001){
  vec2 a=(q-flashUV)*vec2(aspect,1.);
  float t=atan(a.y,a.x)+fx.x*13.;
  float f=length(a)/(fx.z*.75+.25);
  float jet=.016+.006*sin(t*5.)+.003*cos(t*11.+3.);
  float core=1.-smoothstep(.001,jet,f);
  c+=fx.z*(core*vec3(1.4,1.09,.64)+vec3(1.,.48,.14)*(.5*exp(-41.*f)+.21*exp(-13.*f)));
 }
 c+=vec3(.47,-.12,-.13)*fx.w*min(1.,r);
 if(sensorNoise>0.)c+=(hash(gl_FragCoord.xy+fract(fx.x)*570.)-.5)*.015*sensorNoise;
 c*=1.-smoothstep(1.55,1.98,r)*min(1.,comfort);
 o=vec4(c,1.);
}`;
function pack(arr,stat=false){
 let out=new Float32Array(arr.length*72),j=0;
 for(let i=0;i<arr.length;i++){
 let f=arr[i],rect=stat?UV[i]:null;if(f.hide)continue;
 for(let k of [0,1,2,0,2,3]){
 let u=k==1||k==2?1:0,v=k>1?1:0;
 if(f.half!==undefined)u=(f.half+u)*.5;
 if(f.m<10){if(rect){u=(rect[0]+1+u*(rect[2]-2))/4096;v=(rect[1]+1+v*(rect[3]-2))/4096}else u=v=-1}
 out.set(f.p[k],j);out.set(f.n[k],j+3);out.set(f.col,j+6);out[j+9]=u;out[j+10]=v;out[j+11]=f.m;j+=12}}
 return out.subarray(0,j)
}
function basis(yaw,pitch,roll){
 let r=[cos(yaw),0,-sin(yaw)],f=[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)],u=cross(f,r);
 return [add(mul(r,cos(roll)),mul(u,sin(roll))),add(mul(u,cos(roll)),mul(r,-sin(roll))),f]}
function transform(arr,o,axes){
 const turn=p=>[0,1,2].map(i=>axes[0][i]*p[0]+axes[1][i]*p[1]+axes[2][i]*p[2]);
 return arr.map(f=>({...f,p:f.p.map(p=>add(o,turn(p))),n:f.n.map(turn)}))
}
// Conservative main-pass culling: retain full geometry in shadow and reflection passes.
function chunkBounds35(faces,cell=16){
 const groups=new Map();
 for(const f of faces){
  if(f.hide)continue;
  const x=f.p.reduce((n,v)=>n+v[0],0)/f.p.length,z=f.p.reduce((n,v)=>n+v[2],0)/f.p.length;
  const detail=!!f.detail37,step=detail?8:cell;
  const key=(detail?'d:':'s:')+Math.floor(x/step)+','+Math.floor(z/step);
  let group=groups.get(key);
  if(!group){group={faces:[],detail,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};groups.set(key,group);}
  group.faces.push(f);
  for(const v of f.p)for(let j=0;j<3;j++){group.lo[j]=Math.min(group.lo[j],v[j]);group.hi[j]=Math.max(group.hi[j],v[j]);}
 }
 const ranges=[],data=new Float32Array([...groups.values()].reduce((n,g)=>n+g.faces.length*72,0));
 let offset=0;
 for(const group of groups.values()){
  const vertices=pack(group.faces);data.set(vertices,offset);
  ranges.push({first:offset/12,count:vertices.length/12,detail:group.detail,
   center:group.lo.map((v,i)=>(v+group.hi[i])*.5),
   extent:group.lo.map((v,i)=>(group.hi[i]-v)*.5+.20)});
  offset+=vertices.length;
 }
 return {data:data.subarray(0,offset),ranges};
}
function frustum35(eye,axes,projection){
 const [r,u,f]=axes,[px,py]=projection;
 const combine=(a,b,k)=>a.map((v,i)=>v+b[i]*k);
 return {eye,planes:[[f,-.02],[f.map(v=>-v),145.0],
  [combine(f,r,px),0],[combine(f,r,-px),0],
  [combine(f,u,py),0],[combine(f,u,-py),0]]};
}
function visibleChunk35(chunk,view){
 const d=chunk.center.map((v,i)=>v-view.eye[i]);
 for(const [n,bias] of view.planes){
  const distance=n[0]*d[0]+n[1]*d[1]+n[2]*d[2]+bias;
  const radius=Math.abs(n[0])*chunk.extent[0]+Math.abs(n[1])*chunk.extent[1]+Math.abs(n[2])*chunk.extent[2];
  if(distance+radius<0)return false;
 }
 return true;
}
function visibleRanges35(ranges,view){
 if(!view)return ranges.length?[{first:0,count:ranges.reduce((n,r)=>n+r.count,0)}]:[];
 const out=[];
 for(const r of ranges)if(visibleChunk35(r,view)){
  const last=out[out.length-1];
  if(last&&last.first+last.count===r.first)last.count+=r.count;
  else out.push({first:r.first,count:r.count});
 }
 return out;
}

// Only real, opaque, axis-aligned rectangular wall faces can occlude a chunk.
// A chunk is rejected only when all eight expanded AABB corners project inside
// the SAME rectangle. No collision boxes or estimated depth are used.
function walls37(faces){
 const walls=[],allowed=new Set([21,22,23,29]);
 for(const f of faces){
  if(f.hide||!allowed.has(f.m)||f.p.length!==4)continue;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of f.p)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j]);}
  const axis=hi[0]-lo[0]<1e-6?0:hi[2]-lo[2]<1e-6?2:-1;
  if(axis<0)continue;
  const u=axis===0?2:0,w=hi[u]-lo[u],h=hi[1]-lo[1];
  if(w<2||h<2||w*h<9)continue;
  const corners=new Set();
  for(const v of f.p){
   const x=Math.abs(v[u]-lo[u])<1e-6?0:Math.abs(v[u]-hi[u])<1e-6?1:-1;
   const y=Math.abs(v[1]-lo[1])<1e-6?0:Math.abs(v[1]-hi[1])<1e-6?1:-1;
   if(x>=0&&y>=0)corners.add(x+2*y);
  }
  if(corners.size!==4)continue;
  // The actual two triangles (0,1,2 and 0,2,3) must cover the rectangle.
  if(Math.abs(f.p[0][u]-f.p[2][u])<1e-6||Math.abs(f.p[0][1]-f.p[2][1])<1e-6)continue;
  const pad=.06;
  walls.push({axis,u,plane:lo[axis],l:lo[u]+pad,r:hi[u]-pad,b:lo[1]+pad,t:hi[1]-pad,area:w*h});
 }
 return walls;
}
function candidates37(walls,eye){
 const list=[];
 for(const w of walls){
  const d=w.plane-eye[w.axis];
  if(Math.abs(d)<.3||Math.abs(d)>80)continue;
  const horizontal=Math.max(0,w.l-eye[w.u],eye[w.u]-w.r);
  const vertical=Math.max(0,w.b-eye[1],eye[1]-w.t);
  const score=w.area/(d*d+horizontal*horizontal+vertical*vertical+1);
  list.push({w,d,score});
 }
 list.sort((a,b)=>b.score-a.score);
 return list.slice(0,40);
}
function behindWall37(chunk,eye,candidate){
 const {w,d}=candidate,axis=w.axis,u=w.u,c=chunk.center,e=chunk.extent;
 // Entire expanded bound is behind the wall, including the near corner.
 if(Math.sign(d)*(c[axis]-w.plane)<=e[axis]+.06)return false;
 for(let a of [-1,1]){
  const denom=c[axis]+a*e[axis]-eye[axis],t=d/denom;
  if(!(t>0&&t<1))return false;
  const l=eye[u]+t*(c[u]-e[u]-eye[u]),r=eye[u]+t*(c[u]+e[u]-eye[u]);
  const b=eye[1]+t*(c[1]-e[1]-eye[1]),h=eye[1]+t*(c[1]+e[1]-eye[1]);
  if(l<w.l||r>w.r||b<w.b||h>w.t)return false;
 }
 return true;
}
function detailDistance37(chunk,eye){
 // Decorative shoots and dry leaves only; keep full geometry in other passes.
 const dx=Math.max(0,Math.abs(chunk.center[0]-eye[0])-chunk.extent[0]);
 const dz=Math.max(0,Math.abs(chunk.center[2]-eye[2])-chunk.extent[2]);
 return dx*dx+dz*dz<=40*40;
}
function visibleRanges37(ranges,view,walls){
 if(!view)return visibleRanges35(ranges,null);
 const candidates=candidates37(walls,view.eye),out=[];
 for(const r of ranges){
  if(!visibleChunk35(r,view)||r.detail&&!detailDistance37(r,view.eye))continue;
  if(candidates.some(w=>behindWall37(r,view.eye,w)))continue;
  const last=out[out.length-1];
  if(last&&last.first+last.count===r.first)last.count+=r.count;
  else out.push({first:r.first,count:r.count});
 }
 return out;
}

async function engine(cv){
 const g=cv.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});if(!g)throw Error('Ative WebGL 2 e a aceleração de hardware no navegador.');
 function program(v,f){
 const p=g.createProgram(),shaders=[];let linked=false;
 try{
  for(const [kind,source] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){
   const s=g.createShader(kind);shaders.push(s);g.shaderSource(s,source);g.compileShader(s);
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
   g.attachShader(p,s);
  }
  g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  linked=true;for(const s of shaders)g.detachShader(p,s);return p;
 }finally{for(const s of shaders)g.deleteShader(s);if(!linked)g.deleteProgram(p);}
 }
 const drawRain=rainDraw(g,program);
 let day=program(vert,outdoorFrag.replace('float actorShade',playerLight+'\nfloat actorShade')),sun=program(vert,shadeSun),stage=program(vert,frag),shade=program(vert,'#version 300 es\nprecision highp float;void main(){}'),post=program(postV,postF);
 function texture(i,edge=false,depth=false){
 let t=g.createTexture();g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t);
 for(let a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,a,edge?g.CLAMP_TO_EDGE:g.REPEAT);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,depth?g.NEAREST:g.LINEAR);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,depth?g.NEAREST:edge?g.LINEAR:g.LINEAR_MIPMAP_LINEAR);return t}
 for(let [i,src] of [gritData,bumpData,lightData,decalData].entries()){
 let a=new Image();a.src=src;await a.decode();texture(i,i==2);
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,a);if(i!=2)g.generateMipmap(g.TEXTURE_2D)}
 const aniso=g.getExtension("EXT_texture_filter_anisotropic");
 for(let [i,src] of [urbanData,plantData,boardData,skyData].entries()){
 let a=new Image();a.src=src;await a.decode();texture(10+i);if(aniso&&i<=1)g.texParameterf(g.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8);
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,a);g.generateMipmap(g.TEXTURE_2D)
 }
 const surf=g.createTexture();g.activeTexture(g.TEXTURE0+21);g.bindTexture(g.TEXTURE_2D_ARRAY,surf);
 g.texStorage3D(g.TEXTURE_2D_ARRAY,11,g.RGBA8,1280,1280,surface14.length);
 for(let i=0;i<surface14.length;i++){
  let im=new Image();im.src=surface14[i];await im.decode();
  g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,i,1280,1280,1,g.RGBA,g.UNSIGNED_BYTE,im)
 }
 g.generateMipmap(g.TEXTURE_2D_ARRAY);
 if(aniso)g.texParameterf(g.TEXTURE_2D_ARRAY,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4);
 const realProps=await loadAcervo(g,texture);
 const aoMap=texture(15,true);g.texImage2D(g.TEXTURE_2D,0,g.R8,640,1120,0,g.RED,g.UNSIGNED_BYTE,streetAO());
 const sceneDepth=texture(16,true,true);
 function target(slot,depth=false){
 let tw,th,tex=texture(slot,true,depth),f=g.createFramebuffer(),rb=g.createRenderbuffer();
 return (w,h)=>{
 g.activeTexture(g.TEXTURE0+slot);g.bindTexture(g.TEXTURE_2D,tex);g.bindFramebuffer(g.FRAMEBUFFER,f);
 if(tw!=w||th!=h){
 tw=w;th=h;
 g.texImage2D(g.TEXTURE_2D,0,depth?g.DEPTH_COMPONENT24:g.RGBA,w,h,0,depth?g.DEPTH_COMPONENT:g.RGBA,depth?g.UNSIGNED_INT:g.UNSIGNED_BYTE,null);
 g.framebufferTexture2D(g.FRAMEBUFFER,depth?g.DEPTH_ATTACHMENT:g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
 if(slot==6){
  g.activeTexture(g.TEXTURE0+16);g.bindTexture(g.TEXTURE_2D,sceneDepth);
  g.texImage2D(g.TEXTURE_2D,0,g.DEPTH_COMPONENT24,w,h,0,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,sceneDepth,0)
 }
 else if(!depth){g.bindRenderbuffer(g.RENDERBUFFER,rb);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,w,h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,rb)}
 else{g.drawBuffers([g.NONE]);g.readBuffer(g.NONE)}
 if(g.checkFramebufferStatus(g.FRAMEBUFFER)!=g.FRAMEBUFFER_COMPLETE)throw Error('Falha no framebuffer')}
 g.viewport(0,0,w,h);g.clearColor(.27,.35,.39,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
 }}
 let localDepth=target(22,true),mirror=target(4),shadow=target(5,true),screen=target(6);
 // Resolve geometry and depth together before applying the bodycam lens.
 const samples=[4,2].find(n=>[g.RGBA8,g.DEPTH_COMPONENT24].every(fmt=>
  g.getInternalformatParameter(g.RENDERBUFFER,fmt,g.SAMPLES).includes(n)));
 let multi=null;
 function unavailable(){
  msaa=false;$('aa').checked=false;$('aa').disabled=true;
  $('aaLabel').firstChild.nodeValue='MSAA indisponível nesta GPU'
 }
 if(!samples)unavailable();
 else $('aaLabel').firstChild.nodeValue='Suavizar contornos (MSAA '+samples+'×)';
 function releaseMulti(){
  if(!multi)return;
  g.deleteFramebuffer(multi.fbo);g.deleteRenderbuffer(multi.col);g.deleteRenderbuffer(multi.z);multi=null
 }
 function startWorld(w,h){
  screen(w,h);
  if(multi&&(!msaa||multi.w!=w||multi.h!=h))releaseMulti();
  if(!msaa)return;
  if(!multi){
   const destination=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING);
   const fbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fbo);
   function surfaceBuffer(fmt,attachment){
    const b=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,b);
    g.renderbufferStorageMultisample(g.RENDERBUFFER,samples,fmt,w,h);
    g.framebufferRenderbuffer(g.FRAMEBUFFER,attachment,g.RENDERBUFFER,b);return b
   }
   multi={w,h,fbo,destination,col:surfaceBuffer(g.RGBA8,g.COLOR_ATTACHMENT0),z:surfaceBuffer(g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT)};
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!=g.FRAMEBUFFER_COMPLETE){
    g.bindFramebuffer(g.FRAMEBUFFER,destination);releaseMulti();unavailable();return
   }
  }else g.bindFramebuffer(g.FRAMEBUFFER,multi.fbo);
  g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
 }
 function resolveWorld(w,h){
  if(!multi)return;
  g.bindFramebuffer(g.DRAW_FRAMEBUFFER,multi.destination);
  g.blitFramebuffer(0,0,w,h,0,0,w,h,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST)
 }
 let cullView35=null;
 function batch(data,attrs,ranges=null,walls=[]){
  const buf=g.createBuffer(),vao=g.createVertexArray(),staticMesh=!!data,instanceCount=attrs?attrs.length/7:0;
  let count=0,capacity=0;
  g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buf);
  [3,3,3,2,1].forEach((s,i)=>{g.enableVertexAttribArray(i);g.vertexAttribPointer(i,s,g.FLOAT,false,48,[0,12,24,36,44][i])});
  function upload(a){
   count=a.length/12;g.bindBuffer(g.ARRAY_BUFFER,buf);
   if(staticMesh){g.bufferData(g.ARRAY_BUFFER,a,g.STATIC_DRAW);return;}
   if(a.byteLength>capacity){
    capacity=Math.max(4096,capacity);while(capacity<a.byteLength)capacity*=2;
    g.bufferData(g.ARRAY_BUFFER,capacity,g.DYNAMIC_DRAW);
   }
   if(a.byteLength)g.bufferSubData(g.ARRAY_BUFFER,0,a);
  }
  if(attrs){
   g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,attrs,g.STATIC_DRAW);
   for(let i=5;i<=6;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,10-i-1,g.FLOAT,false,28,(i-5)*16);g.vertexAttribDivisor(i,1)}
  }
  if(data)upload(data);
  // GPU owns immutable geometry; do not retain the source arrays in draw closures.
  data=null;attrs=null;
  return a=>{if(a)upload(a);else{g.bindVertexArray(vao);if(instanceCount)g.drawArraysInstanced(g.TRIANGLES,0,count,instanceCount);else if(ranges&&cullView35){for(const r of visibleRanges37(ranges,cullView35,walls))g.drawArrays(g.TRIANGLES,r.first,r.count);}else g.drawArrays(g.TRIANGLES,0,count)}};
 }
 function chunkBatch35(faces){const {data,ranges}=chunkBounds35(faces);return batch(data,null,ranges,walls37(faces));}
 function props(arr){
  const calls=[];
  for(let k of [30,31,41,42,43]){
   let rows=arr.filter(a=>a[0]==k);if(!rows.length)continue;
   const src=packedArray(urbanModels[k],Float32Array),dest=new Float32Array(src.length/8*12);
   for(let i=0,j=0;i<src.length;i+=8,j+=12){
    for(let v=0;v<6;v++)dest[j+v]=src[i+v];
    dest[j+6]=dest[j+7]=dest[j+8]=1;
    dest[j+9]=src[i+6];dest[j+10]=src[i+7];dest[j+11]=k
   }
   const attrs=new Float32Array(rows.flatMap(([k,x,y,z,r,a,t])=>[x,y,z,r,cos(a),sin(a),t]));
   calls.push(batch(dest,attrs))
  }
  return ()=>{for(let f of calls)f()}
 }
 const locations=new Map([stage,shade,post,sun,day].map(k=>[k,new Map()]));
 let lab=batch(pack(fixed,true)),extras=batch(pack(stationExtras.faces)),debris=props(stationExtras.instances);
 let city=chunkBatch35(district.faces),plants=props(district.instances),actors=batch(),person=await prepareActors(g,program,texture);
 box(0,0,0,222,222,222,white,39);const skyBox=batch(pack(faces));faces=[];
 const sunTarget=target(14,true),movingTarget=target(17,true);
 let baked=false,lastBase=false;
 const yard=chunkBatch35(camp.faces),grass=props(camp.instances),van=batch(camp.van);
 camp.faces.length=0;
 function terrain(U,stationary=false){realProps(stationary);
  if(!military){city();plants();return}
  yard();grass();if(stationary)return;g.uniform3f(U('vehicleShift'),-1.95,0,vanZ());van();g.uniform3f(U('vehicleShift'),0,0,0)
 }
 function world(U){if(exterior){terrain(U);skyBox()}else{lab();extras();debris();realProps(false)}}
 // The uploaded vertex buffers own the static data from this point.
 district.faces.length=stationExtras.faces.length=fixed.length=0;
 

 // Asynchronous, bounded exposure metering. No synchronous full-frame readback.
 let exposure30=1,exposureTarget30=1,meter30=null,nextMeter30=0,lastMeter30=0,exteriorMeter30=null,militaryMeter30=null;
 function meterExposure30(w,h,flash=0){
  const now=performance.now(),dt=lastMeter30?Math.min(.1,Math.max(0,(now-lastMeter30)*.001)):0;
  lastMeter30=now;
  if(exteriorMeter30!==exterior||militaryMeter30!==military){
   exteriorMeter30=exterior;militaryMeter30=military;exposureTarget30=1;exposure30=1;
   if(meter30?.sync){g.deleteSync(meter30.sync);meter30.sync=null;}
   nextMeter30=0;
  }
  exposure30+=(exposureTarget30-exposure30)*(1-Math.exp(-dt*(exposureTarget30<exposure30?2.8:1.15)));
  if(meter30===false)return exposure30;
  if(!meter30){
   const oldRead=g.getParameter(g.READ_FRAMEBUFFER_BINDING),oldDraw=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING),oldActive=g.getParameter(g.ACTIVE_TEXTURE);
   const oldTex=g.getParameter(g.TEXTURE_BINDING_2D);
   const tex=g.createTexture(),fb=g.createFramebuffer(),buf=g.createBuffer();
   g.bindTexture(g.TEXTURE_2D,tex);
   g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,8,8);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
   g.bindFramebuffer(g.DRAW_FRAMEBUFFER,fb);
   g.framebufferTexture2D(g.DRAW_FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
   const ok=g.checkFramebufferStatus(g.DRAW_FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;
   g.bindFramebuffer(g.DRAW_FRAMEBUFFER,oldDraw);g.bindFramebuffer(g.READ_FRAMEBUFFER,oldRead);
   g.activeTexture(oldActive);g.bindTexture(g.TEXTURE_2D,oldTex);
   if(!ok){g.deleteTexture(tex);g.deleteFramebuffer(fb);g.deleteBuffer(buf);meter30=false;return exposure30;}
   meter30={tex,fb,buf,sync:null,bytes:new Uint8Array(256),issued:0};
  }
  const m=meter30;
  if(m.sync){
   const ready=g.clientWaitSync(m.sync,0,0);
   if(ready===g.ALREADY_SIGNALED||ready===g.CONDITION_SATISFIED){
    const previous=g.getParameter(g.PIXEL_PACK_BUFFER_BINDING);
    g.bindBuffer(g.PIXEL_PACK_BUFFER,m.buf);g.getBufferSubData(g.PIXEL_PACK_BUFFER,0,m.bytes);g.bindBuffer(g.PIXEL_PACK_BUFFER,previous);
    // Ignore bottom three rows, trim extreme samples, and meter the scene rather than the weapon.
    const samples=[];
    for(let y=3;y<8;y++)for(let x=0;x<8;x++){
     const i=4*(y*8+x),lum=(.2126*m.bytes[i]+.7152*m.bytes[i+1]+.0722*m.bytes[i+2])/255;
     samples.push([lum,(y===3?.45:1)/(1+.19*((x-3.5)**2+(y-4.5)**2))]);
    }
    samples.sort((a,b)=>a[0]-b[0]);
    let sum=0,weight=0;
    for(let i=4;i<samples.length-4;i++){const [lum,wt]=samples[i];sum+=Math.log(Math.max(.055,Math.min(.85,lum)))*wt;weight+=wt;}
    const average=Math.exp(sum/Math.max(weight,.001));
    exposureTarget30=Math.max(.77,Math.min(1.42,Math.pow(.37/average,.46)));
    g.deleteSync(m.sync);m.sync=null;
   }else if(ready===g.WAIT_FAILED||now-m.issued>1000){g.deleteSync(m.sync);m.sync=null;nextMeter30=now+1000;}
  }
  // Do not sample a frame lit by the muzzle flash; retain normal adaptation.
  if(flash>.015)nextMeter30=Math.max(nextMeter30,now+180);
  if(!m.sync&&now>=nextMeter30){
   const oldDraw=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING),oldRead=g.getParameter(g.READ_FRAMEBUFFER_BINDING),oldPack=g.getParameter(g.PIXEL_PACK_BUFFER_BINDING);
   // Read from resolved single-sample world color, even when MSAA is enabled.
   g.bindFramebuffer(g.READ_FRAMEBUFFER,oldDraw);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,m.fb);
   g.blitFramebuffer(0,0,w,h,0,0,8,8,g.COLOR_BUFFER_BIT,g.LINEAR);
   g.bindFramebuffer(g.READ_FRAMEBUFFER,m.fb);g.bindBuffer(g.PIXEL_PACK_BUFFER,m.buf);
   g.bufferData(g.PIXEL_PACK_BUFFER,256,g.STREAM_READ);g.readPixels(0,0,8,8,g.RGBA,g.UNSIGNED_BYTE,0);
   m.sync=g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0);m.issued=now;g.flush();
   g.bindBuffer(g.PIXEL_PACK_BUFFER,oldPack);g.bindFramebuffer(g.READ_FRAMEBUFFER,oldRead);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,oldDraw);
   nextMeter30=now+250;
  }
  return exposure30;
 }

  return function draw(scene){
 let {eye,axes,torch,projection,fx,people,hand,comfort}=scene,scale35=typeof renderScale35==="number"?renderScale35:1,w=Math.max(4,Math.round(cv.width*scale35)),h=Math.max(4,Math.round(cv.height*scale35));
 actors(people);
 let p;function use(k){p=k;g.useProgram(k)}function U(n){const m=locations.get(p);if(!m.has(n))m.set(n,g.getUniformLocation(p,n));return m.get(n)}
 function cam(a,pr,mode){g.uniform3fv(U('eye'),eye);g.uniformMatrix3fv(U('axes'),false,a.flat());g.uniform2fv(U('proj'),pr);g.uniform1i(U('pass'),mode)}
 g.enable(g.DEPTH_TEST);
 if(exterior&&lastBase!==military){
  lastBase=military;baked=false;
  g.activeTexture(g.TEXTURE0+15);g.bindTexture(g.TEXTURE_2D,aoMap);g.texSubImage2D(g.TEXTURE_2D,0,0,0,640,1120,g.RED,g.UNSIGNED_BYTE,streetAO(military?camp:district))
 }
 if(exterior&&!baked){
  const size=min(3072,g.getParameter(g.MAX_TEXTURE_SIZE));sunTarget(size,size);use(sun);cam(axes,projection,4);g.uniform1i(U('flora'),11);g.uniform1i(U('propBase'),18);terrain(U,true);baked=true
 }
 if(exterior&&richer){movingTarget(2048,2048);
  if(military){use(sun);cam(axes,projection,4);g.uniform1i(U('flora'),11);g.uniform1i(U('propBase'),18);g.uniform3f(U('vehicleShift'),-1.95,0,vanZ());van();g.uniform3f(U('vehicleShift'),0,0,0)}
  person(scene,5)}
 else if(exterior) movingTarget(1,1);
 if(fx[1]){shadow(1024,1024);use(sun);g.uniform1i(U("flora"),11);g.uniform1i(U('propBase'),18);g.uniform1f(U("seconds"),fx[0]);cam(torch,[1,1],0);if(exterior){terrain(U)}else world(U);actors();person(scene,3)}
 else shadow(1,1);
 localDepth(512,512);person(scene,6);
 let material=exterior?day:stage;
 use(material);g.uniform1i(U('closeMap'),22);
 g.uniform1i(U('relief'),21);
 g.uniform1i(U('propBase'),18);g.uniform1i(U('propDetails'),19);
 g.uniform1i(U('rich'),+richer);setFlare(g,U,scene.flare);
 if(exterior){g.uniform1i(U('peopleMap'),17);g.uniform1i(U('campMode'),+military);g.uniform1f(U('truckZ'),vanZ())}
 if(exterior){g.uniform1f(U('rain'),scene.weather);g.uniform2fv(U('signalRG'),scene.signals)}
 g.uniform1f(U('seconds'),fx[0]);
 ['cityTex','flora','printTex','sky','sunMap','aoTex'].forEach((n,i)=>g.uniform1i(U(n),10+i));
 g.uniform4fv(U('fx'),fx);g.uniform3fv(U('dir'),torch[2]);g.uniformMatrix3fv(U('torchMat'),false,torch.flat());g.uniform3fv(U('lamps[0]'),lights.flat());g.uniform3fv(U('feet[0]'),Array.from({length:exterior?11:3},(_,i)=>mobs[i]?[mobs[i].x,1-mobs[i].dead,mobs[i].z]:[99,0,99]).flat());
 ['grit','bump','lm','letter','mirror','depthTex'].forEach((n,i)=>g.uniform1i(U(n),i));
 g.uniform2f(U('size'),w,h);
 mirror(w>>(richer?1:2),h>>(richer?1:2));g.uniform1i(U('mirror'),0);cam(axes,projection,1);world(U);actors();person(scene,1);use(material);
 startWorld(w,h);g.uniform1i(U('mirror'),4);cam(axes,projection,0);
 cullView35=frustum35(eye,axes,projection);
 try{world(U)}finally{cullView35=null;}
 actors();person(scene,0);
 drawRain(scene);g.depthRange(0,.073);if(!film)person(scene,2);else scene.flashUV=[0,0];g.depthRange(0,1);resolveWorld(w,h);
  const exposureValue30=meterExposure30(w,h,fx[2]);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,cv.width,cv.height);g.disable(g.DEPTH_TEST);use(post);g.uniform1f(U("exposure30"),exposureValue30);g.uniform1i(U('cameraDepth'),16);g.uniform1i(U('rich'),+richer);
 g.uniform3fv(U('cameraOrigin'),eye);g.uniformMatrix3fv(U('cameraAxes'),false,axes.flat());
 g.uniform1i(U('street'),+exterior);g.uniform1i(U('sunDepth'),exterior?14:16);
 g.uniform2fv(U('flashUV'),scene.flashUV);
 g.uniform2f(U('invProj'),1/projection[0],1/projection[1]);g.uniform1i(U('screenTex'),6);g.uniform4fv(U('fx'),fx);g.uniform1f(U('comfort'),comfort);g.uniform1f(U('sensorNoise'),sensorGrain);g.uniform2f(U('size'),w,h);
 g.bindVertexArray(null);g.drawArrays(g.TRIANGLES,0,3)
 }
}
