'use strict';
let richer=true,msaa=true;
const localLighting=`
uniform vec4 flarePoint;
uniform bool rich;
uniform vec4 polar[96];
uniform float smokeHeight;
// Two angular samples in each vec4. The pair at either side softens the penumbra.
float obstruction(int k,float d,float h){
 vec4 ab=polar[k>>1];
 vec2 edge=(k&1)==0?ab.xy:ab.zw;
 return smoothstep(edge.x+.02,edge.x+.25,d)*(1.-smoothstep(edge.y-.15,edge.y+.12,flarePoint.y+h*edge.x/max(.01,d)));
}
float smoke(vec3 f,vec3 v,float maximum){
 if(smokeHeight<.01||!rich)return 0.;
 vec3 center=f+vec3(.25,.78,0.);
 float t=clamp(dot(-v,center),0.,maximum);
 vec3 offset=center+v*t;
 if(dot(offset,offset)>2.9)return 0.;
 float density=0.;
 for(int k=0;k<9;k++){
  float along=t+(float(k)-4.)*.188;
  if(along>maximum||along<0.)continue;
  vec3 a=-f-v*along;
  if(a.y<0.||a.y>smokeHeight)continue;
  vec2 wind=vec2(.28*a.y+.074*sin(a.y*5.-fx.x*2.1),.086*sin(a.y*3.7-fx.x));
  float width=.064+.235*a.y;
  vec2 radial=(a.xz-wind)/width;
  float r2=dot(radial,radial);
  if(r2>4.)continue;
  vec2 q=vec2(a.x+a.z*.67,a.y-fx.x*.97);
  float w=textureLod(grit,q*.42,1.).r*.74+textureLod(grit,q*1.08,1.).b*.26;
  density+=exp(-r2*1.22)*smoothstep(.23,.76,w)*(1.-smoothstep(smokeHeight*.47,smokeHeight,a.y));
 }
 return density;
}
vec3 flareScatter(vec3 p,vec3 v,float maximum){
 if(flarePoint.w<.001)return vec3(0.);
 vec3 f=flarePoint.xyz-p;
 vec3 s=f+v*clamp(dot(-v,f),0.,maximum);
 float r=dot(s,s);
 return vec3(.34,.084,.052)*flarePoint.w*smoke(f,v,maximum)+vec3(1.,.092,.019)*flarePoint.w*(.28*exp(-r*1.75)+.94*exp(-r*68.));
}
vec3 flareLight(vec3 p,vec3 n){
 if(flarePoint.w<.001)return vec3(0.);
 vec3 s=flarePoint.xyz-p;
 float power=flarePoint.w;
 if(smokeHeight>0.){
  float a=fract(atan(-s.x,-s.z)*.1591549431)*192.;
  int i=int(floor(a))%192;
  float d=length(s.xz);
  float shade=mix(obstruction(i,d,-s.y),obstruction((i+1)%192,d,-s.y),fract(a));
  power*=1.-.937*shade;
 }
 return vec3(1.,.054,.008)*power*(.29+.71*max(0.,dot(normalize(s),n)))*17./(.18+dot(s,s));
}
vec3 poolSource(int k){
 if(k==0)return vec3(-4.62,5.98,1.);
 if(k==1)return vec3(4.62,5.98,20.88);
 if(k==2)return vec3(-4.62,5.98,40.82);
 if(k==3)return vec3(4.62,5.98,57.9);
 if(k==4)return vec3(-7.78,2.41,7.16);
 if(k==5)return vec3(7.78,2.41,7.16);
 return vec3(0.,2.72,58.19);
}
vec3 poolHue(int k){
 if(k==5)return vec3(.22,.86,1.);
 if(k==6)return vec3(.98,.14,.044);
 return vec3(1.,.398,.097);
}
vec3 pools(vec3 p,vec3 n,vec3 view,float shine){
 vec3 light=vec3(0.);
 for(int k=0;k<7;k++){
  vec3 s=poolSource(k)-p;
  float d=dot(s,s);
  if(d>120.)continue;
  vec3 l=s*inversesqrt(max(.00001,d));
  float cone=smoothstep(.38,.92,l.y);
  float hot=pow(max(0.,dot(n,normalize(view+l))),51.);
  float power=k<4?64.:12.;
  light+=poolHue(k)*power*(.09+.91*cone)*(.14+.86*max(0.,dot(n,l))+hot*shine*2.2)/(1.+d);
 }
 return light;
}
vec3 streetHaze(vec3 cam,vec3 v,float len){
 vec3 light=vec3(0.);
 for(int k=0;k<7;k++){
  vec3 f=poolSource(k)-cam;
  float range=dot(-v,f);
  if(range<0.||range>len+6.)continue;
  vec3 offset=f+v*min(len,range);
  float r=dot(offset,offset);
  float core=.49*exp(-r*4.5)+.182*exp(-r*.65);
  float t=clamp(-dot(v.xz,f.xz)/max(.004,dot(v.xz,v.xz)),0.,len);
  vec3 diff=f+v*t;
  float cone=exp(-dot(diff.xz,diff.xz)/(.055+.19*diff.y*diff.y))*smoothstep(.0,.41,diff.y)*exp(-abs(diff.y)*.26);
  light+=poolHue(k)*(core+cone*.182)*exp(-range*.023);
 }
 return light;
}
`;
const ambientContact=`
uniform highp sampler2D cameraDepth;
uniform vec2 invProj;
uniform bool rich;
// Reconstruct all samples in the undistorted source grid. Differentiating
// a warped, nearest-filtered depth map duplicates texels and creates bands.
// Depth range [0,.073] is reserved for the first-person model. World
// geometry closer than .11 m is already outside the AO sampling domain.
vec3 positionFromDepth51(ivec2 i,ivec2 sz,float d){
 float z=.021/max(.000145,1.000145-d);
 return vec3((2.*(vec2(i)+.5)/vec2(sz)-1.)*invProj,1.)*z;
}
vec3 samplePosition(ivec2 i,ivec2 sz){
 i=clamp(i,ivec2(0),sz-1);
 return positionFromDepth51(i,sz,texelFetch(cameraDepth,i,0).r);
}
bool worldDepth51(ivec2 i,ivec2 sz,out vec3 p){
 if(any(lessThan(i,ivec2(0)))||any(greaterThanEqual(i,sz)))return false;
 float d=texelFetch(cameraDepth,i,0).r;
 if(d<=.07301||d>=.999999)return false;
 p=positionFromDepth51(i,sz,d);
 return p.z>=.11;
}
float contact(vec2 uv){
 ivec2 sz=textureSize(cameraDepth,0);
 ivec2 i=clamp(ivec2(uv*vec2(sz)),ivec2(0),sz-1);
 vec3 p;
 if(!worldDepth51(i,sz,p)||p.z>29.)return 1.;
 vec3 lp,rp,bp,tp;
 bool vl=worldDepth51(i-ivec2(1,0),sz,lp),vr=worldDepth51(i+ivec2(1,0),sz,rp);
 bool vb=worldDepth51(i-ivec2(0,1),sz,bp),vt=worldDepth51(i+ivec2(0,1),sz,tp);
 if((!vl&&!vr)||(!vb&&!vt))return 1.;
 vec3 l=vl?p-lp:vec3(0.),r=vr?rp-p:vec3(0.);
 vec3 b=vb?p-bp:vec3(0.),t=vt?tp-p:vec3(0.);
 vec3 dx=vl&&(!vr||abs(l.z)<abs(r.z))?l:r;
 vec3 dy=vt&&(!vb||abs(t.z)<abs(b.z))?t:b;
 vec3 n=cross(dy,dx);
 if(dot(n,n)<1.e-17||abs(dx.z)+abs(dy.z)>.10*p.z)return 1.;
 n=normalize(n);
 float radius=clamp(.15+.043*p.z,.16,.65);
 vec2 span=clamp(.5*radius*vec2(sz)/(p.z*invProj),vec2(2.),vec2(75.));
 float occ=0.,weight=0.;
 // Six directions, two ranges; fixed in screen space to avoid temporal noise.
 vec2 d=vec2(.941,.338);
 for(int j=0;j<6;j++){
  d=mat2(.5,.8660254,-.8660254,.5)*d;
  for(int k=0;k<2;k++){
   float range=k==0?.38:1.;
   ivec2 at=i+ivec2(round(span*d*range));
   if(any(lessThan(at,ivec2(0)))||any(greaterThanEqual(at,sz))||all(equal(at,i)))continue;
   vec3 sampleP;
   if(!worldDepth51(at,sz,sampleP))continue;
   vec3 v=sampleP-p;
   float len=length(v);
   if(len<.003||len>radius)continue;
   float w=(k==0?1.25:1.)*(1.-smoothstep(.55*radius,radius,len));
   float horizon=max(0.,(dot(n,v)-max(.002,.0008*p.z))/len-.085);
   occ+=horizon*w;
   weight+=k==0?1.25:1.;
  }
 }
 // Fade uncertain silhouettes instead of amplifying the few surviving taps.
 float confidence=smoothstep(3.,8.,weight);
 float ao=clamp(occ/max(7.,weight)*1.55,0.,.32)*confidence;
 return 1.-ao*(1.-smoothstep(16.,29.,p.z));
}
`;

const scannedMaterial=`
uniform sampler2D propBase;
uniform highp sampler2DArray propDetails;
vec3 scanned(vec3 p,vec2 u,inout vec3 n,out float roughness,out float metallic){
 vec3 x=dFdx(p),y=dFdy(p),a=cross(y,n),b=cross(n,x);
 vec2 s=dFdx(u),t=dFdy(u);
 vec3 T=a*s.x+b*t.x,B=a*s.y+b*t.y;
 float k=inversesqrt(max(1.e-18,max(dot(T,T),dot(B,B))));
 vec3 h=texture(propDetails,vec3(u,0.)).xyz*2.-1.;
 n=normalize(n*max(.3,h.z)+k*(T*h.x+B*h.y));
 vec3 arm=texture(propDetails,vec3(u,1.)).rgb;
 roughness=clamp(arm.g,.08,1.);
 metallic=clamp(arm.b,0.,1.);
 return texture(propBase,u).rgb*mix(.54,1.,arm.r);
}
vec3 propSpec30(vec3 n,vec3 v,vec3 l,vec3 base,float rough,float metallic){
 float nv=max(.001,dot(n,v)),nl=max(0.,dot(n,l));
 if(nl<=0.)return vec3(0.);
 vec3 h=normalize(v+l+n*.00001);
 float nh=max(0.,dot(n,h)),vh=max(0.,dot(v,h));
 float a2=pow(max(.12,rough),4.);
 float den=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159265*max(.000001,den*den));
 float k=pow(rough+1.,2.)*.125;
 float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 vec3 F0=mix(vec3(.04),base*base,metallic);
 vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 return min(vec3(2.),D*G*F/max(.004,4.*nv));
}
`;
