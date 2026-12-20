'use strict';
// Static directional shadow projection for the exterior, bounded in world space.
const solar=`
vec3 lightCoord(vec3 p){
 return vec3((p.x+p.y*.54)/66.+.5,(p.z-p.y*.35-30.)/82.+.5,.96-p.y*.027);
}
vec4 plant(vec2 u,int m,sampler2D atlas){
 if(m==40){
  vec4 v=texture(atlas,vec2(.004)+u*vec2(.492,.242));
  v.a=min(1.,v.a*1.32);
  return v;
 }
 if(m>=61&&m<=64)return texture(atlas,vec2(float((m-61)%2)*.125,.25+float((m-61)/2)*.125)+u*.125);
 vec2 a=vec2((m-40)%2,(m-40)/2);
 return texture(atlas,(clamp(u,.003,.997)+a)*.5);
}`;
const surfaces=`
uniform highp sampler2DArray relief;
vec3 worn(vec2 q,float layer,inout vec3 n,float depth){
 vec3 color=texture(relief,vec3(q,layer)).rgb;
 vec2 bump=(texture(relief,vec3(q,layer+1.)).rg-.5)*depth;
 vec3 a=abs(n);
 n=normalize(n+(a.y>.72?vec3(bump.x,0.,-bump.y):a.x>a.z?vec3(0.,bump.y,bump.x):vec3(bump,0.)));
 return color;
}

vec3 tile(int m,vec2 u){
 vec2 a=vec2((m-20)%4,(m-20)/4);
 return textureGrad(cityTex,(clamp(fract(u),.002,.998)+a)*.25,dFdx(u)*.25,dFdy(u)*.25).rgb;
}
vec3 ink(int m,vec2 u){
 return texture(printTex,vec2(u.x,(float(m-50)+u.y)*.125)).rgb;
}
float sat(float a){return clamp(a,0.,1.);}
`;
const shadeSun=`#version 300 es
precision highp float;
flat in highp int mt;
in vec2 uv;
uniform sampler2D flora;
`+solar+`
void main(){if(((mt>=40&&mt<=43)||mt>=61&&mt<=64)&&plant(uv,mt,flora).a<.4)discard;}`;
const outdoorFrag=`#version 300 es
precision highp float;
in vec3 pos,norm,col;
in vec2 uv;
flat in highp int mt;
uniform vec3 eye,dir,feet[11];
uniform vec2 size,signalRG;
uniform float rain;
uniform bool campMode;
uniform float truckZ;
uniform highp int pass;
uniform vec4 fx;
uniform sampler2D grit,bump,letter,mirror,cityTex,flora,printTex,sky,aoTex;
uniform highp sampler2D sunMap;
out vec4 o;
uniform highp sampler2D depthTex,peopleMap;
uniform mat3 torchMat;
`+solar+surfaces+rainOptics+localLighting+scannedMaterial+`
float actorShade(vec3 p){
 vec3 l=lightCoord(p);
 if(!rich||any(lessThan(l.xy,vec2(0.)))||any(greaterThan(l.xy,vec2(1.))))return 1.;
 float a=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  a+=step(l.z-.00165,texture(peopleMap,l.xy+vec2(x,y)*.00054).r);
 }
 return a/9.;
}
float beamVisibility(vec3 p){
 vec3 q=(p-eye)*torchMat;
 if(q.z<.03)return 0.;
 vec2 a=.5+q.xy/q.z*.5;
 float light=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  light+=step(1.000145-.021/q.z-.000014,texture(depthTex,a+vec2(i,j)/1024.).r);
 }
 return light/9.;
}
float sunlight(vec3 p,vec3 normal){
 float slope=1.-max(0.,dot(normal,normalize(vec3(-.54,1.,.35))));
 vec3 l=lightCoord(p+normal*mix(.018,.05,slope));
 if(any(lessThan(l.xy,vec2(0.)))||any(greaterThan(l.xy,vec2(1.))))return .5;
 vec2 texel=1./vec2(textureSize(sunMap,0));
 float bias=mix(.00060,.00130,slope);
 float s=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  float w=float((2-abs(x))*(2-abs(y)));
  float z=texture(sunMap,clamp(l.xy+vec2(x,y)*texel*1.6,texel*.5,1.-texel*.5)).r;
  s+=w*smoothstep(l.z-bias-.00025,l.z-bias+.00025,z);
 }
 return s/16.;
}
vec3 clouds(vec3 r){
 vec3 cloudsTex=texture(sky,vec2(atan(r.x,r.z)/6.283185+.5,.5-asin(clamp(r.y,.012,1.))*.31831)).rgb;
 float breakLight=pow(max(0.,dot(r,normalize(vec3(-.31,.48,.88)))),8.);
 return cloudsTex*vec3(.733,.805,.848)+breakLight*vec3(.43,.249,.081)*(1.26-rain*.35);
}
void main(){
 if(pass==1&&pos.y<.008)discard;
 vec3 view=eye*vec3(1,pass==1?-1:1,1)-pos;
 float d=length(view);view/=d;
 if(mt==39){o=vec4(clouds(-view),1);return;}
 vec3 n=normalize(norm);if(dot(n,view)<0.)n=-n;
 vec3 an=abs(n);
 vec2 q=an.y>.72?pos.xz:(an.x>an.z?pos.zy:pos.xy);
 vec2 t=q*vec2(.24,-.24);
 vec3 g=texture(grit,t*.43).rgb;
 vec3 f=texture(grit,t*1.62).rgb;
 vec3 b=texture(bump,t*1.31).rgb;
 vec3 c=col;
 float wet=0.,ao=1.,spec=0.,propRough=1.,propMetal=0.;
 bool shop=!campMode&&abs(pos.x)>8.46&&abs(pos.x)<15.9&&pos.z>4.6&&pos.z<19.45&&pos.y<3.73;
 bool leaf=((mt>=40&&mt<=43)||mt>=61&&mt<=64);
 if(mt==67){
  float ripple=sin(q.x*31.+2.1*sin(q.y*3.3)+f.g*.8);
  c=col*(.72+.32*f.g+.18*g.r+.046*ripple);
  c=mix(c,vec3(.194,.191,.139),smoothstep(.56,.92,b.r*.47+f.r*.38+.36*(1.-smoothstep(.02,.42,pos.y))));
 }else if(mt==68||mt==69){
  vec3 weather=worn(t*(mt==68?1.82:1.26),mt==68?2.:0.,n,mt==68?.43:.7);
  float eroded=smoothstep(.46,.86,g.r*.61+f.g*.34+.21*(1.-smoothstep(.04,1.06,pos.y)));
  c=col*(.74+.31*f.r+.12*g.r);
  c=mix(c,weather*(mt==68?.92:.65),.13+.59*eroded);
  if(mt==68)spec=.062;
 }else if(mt>=70&&mt<78){
  vec4 signTex=texture(relief,vec3(uv.x,(float(mt-70)+uv.y)*.125,8.));
  if(signTex.a<.48||f.r<.204)discard;
  c=signTex.rgb*(.82+.31*g.r);
 }else if(mt==66){
   vec3 reflected=reflect(-view,n);
   float streak=texture(grit,q*vec2(1.72,.19)).g;
   float fresnel=pow(1.-abs(dot(view,n)),3.);
   c=col*(.65+.46*streak)+clouds(reflected)*(.26+.37*fresnel)*smoothstep(-.38,.49,reflected.y+streak*.21);
   c*=.77+.23*f.g;spec=.16;
 }else if(mt==65){
  vec3 corrosion=worn(q*vec2(.51,-.48),2.,n,.38);
  float wear=smoothstep(.45,.76,f.g*.45+g.g*.39+b.b*.19+.18*(1.-smoothstep(.15,1.14,pos.y)));
  c=mix(col*(.87+.22*f.r),corrosion,wear*.47);spec=.09;
 }else if(mt==60){c=col*scanned(pos,uv,n,propRough,propMetal);}else if(mt==20){
  if(pass==1)discard;
  vec2 s=pos.xz;
  float x=abs(s.x),z=s.y;
  if(s.x>4.15&&abs(z-41.94)<2.54)x=mix(x,2.5,1.-smoothstep(1.98,2.54,abs(z-41.94)));
  float outer=smoothstep(3.65,5.64,x+g.r*1.75-.77);
  // The blue grit channel stores runoff for upright walls. Wet road deposits
  // instead follow isotropic, rotated masks in surface space.
  vec2 grainUV=mat2(.79,.613,-.613,.79)*s;
  vec2 pool=texture(grit,grainUV*.177+g.rg*.093).rg;
  float verge=smoothstep(.545,.769,pool.g*.61+f.r*.27+.396*outer);
  float paving=step(4.78,x);
  vec3 road=mix(tile(32,s*.27),tile(20,s*.145)*1.55,smoothstep(.29,.65,g.r));
  road=mix(road,tile(25,s*.36)*.89,paving);
  float stripe=max(1.-step(.049,abs(x-.115)),1.-step(.073,abs(x-3.76)));
  if(!campMode&&z>18.&&z<21.&&x<4.2)stripe=max(stripe,step(.45,fract(s.x)));
  road=mix(road,z>18.&&z<21.?vec3(.84,.83,.72):vec3(.88,.64,.235),stripe*smoothstep(.37,.63,f.r+.23*b.b)*(1.-paving));
  if(campMode&&z>5.){
   vec3 cement=worn(s*.135,6.,n,1.08);
   vec3 growth=worn(s*.22,4.,n,.56);
   float joint=min(abs(fract(s.x/4.)-.5),abs(fract(s.y/5.)-.5));
   road=mix(cement*1.33,growth*.78,smoothstep(.55,.84,pool.g*.69+outer*.32+.22*f.g));
   road*=.66+.34*smoothstep(.0006,.004,joint);
   float lane=1.-smoothstep(.052,.065,abs(x-3.42));
   road=mix(road,vec3(.7,.56,.28),lane*smoothstep(.32,.66,f.g)*step(.21,fract(z*.24)));
  }
  c=mix(road,tile(26,s*.34)*.83,verge);
  c=mix(c,tile(35,s*.46)*.91,smoothstep(.54,.81,g.g*.56+f.r*.22+.19*outer));
  wet=smoothstep(.49,.615,g.g*.76+f.g*.23+.09*g.r)*(1.-verge*.94)*(1.-paving*.77);
  wet=mix(wet,max(wet,smoothstep(.315,.55,g.g*.78+f.g*.18)*(1.-.78*verge)),rain);
  c*=mix(.83,.37,wet);
  vec3 speck=texture(grit,q*1.48).rgb;
  c*=mix(1.,.57+.89*speck.r,(1.-wet)*.87);
  c*=1.-.29*smoothstep(.32,.59,pool.r*b.r+.067*pool.g);
  if(campMode){
   if((abs(pos.x)>25.5||pos.z>62.||pos.z<4.6)&&abs(pos.x)>4.7||pos.z>62.){
    c=mix(tile(26,s*.11),tile(35,s*.062),smoothstep(.23,.81,g.r))*(.65+.26*f.g);
    wet=0.;
   }
   vec2 rel=abs(pos.xz-vec2(-1.95,truckZ));
   vec2 dx=max(rel-vec2(.93,2.41),0.);
   ao*=1.-.91*exp(-dot(dx,dx)*3.7);
   vec2 contact=rel-vec2(1.,1.98);
   ao*=1.-.97*exp(-dot(contact,contact)*7.);
  }
  if(shop){
   c=mix(tile(21,s*.44)*.81,tile(27,s*.38)*.93,smoothstep(.45,.77,g.b));
   if(min(abs(fract(pos.x*1.71)-.5),abs(fract(pos.z*1.71)-.5))<.009)c*=.47;
   wet*=.38;
  }
  for(int i=0;i<11;i++){
   vec2 delta=s-feet[i].xz;
   float fall=sat(dot(delta,vec2(.54,-.35))/.67);
   vec2 h=delta-vec2(.89,-.58)*fall*feet[i].y;
   ao*=(1.-.73*exp(-dot(delta,delta)*5.3))*(1.-(rich?0.:.43)*exp(-dot(h,h)*14.));
  }
 }else if(leaf){
  vec4 a=plant(uv,mt,flora);
  if(a.a<.36)discard;
  c*=min(a.rgb/max(.73,a.a),vec3(.94))*(mt==40?1.04:mt>=61?1.01:1.12);
  c*=mix(vec3(.69,.72,.69),vec3(1.13,1.,.91),smoothstep(.27,.81,g.r));
  if(mt==40)c*=vec3(.94,.98,1.07);
  if(mt==43)c*=1.63;
  n=mt>=61?normalize(n*.76+vec3(.01,.44,0.)):normalize(n*.39+vec3(.01,1.,0.));
 }else if(mt>=50){
  c*=ink(mt,uv)*(.58+.8*f.r);if(f.r<.22)c*=.23;
 }else if(mt==30||mt==31){
  c*=tile(mt,uv)*1.28;spec=.085;
  if(mt==30){
   // Weathered canvas, dirt splashed along the hem and streaks below the roof.
   float streak=texture(grit,vec2((pos.x+pos.z)*1.73,pos.y*.32)).r;
   float rot=smoothstep(.46,.78,.55*g.g+.28*f.b+.29*streak+.16*max(n.y,0.));
   c=mix(c,tile(26,q*.84)*vec3(.39,.49,.31),rot*.68);
   c*=.54+.43*streak+.23*f.r;
   c=mix(c,tile(24,q*.78)*vec3(.54,.46,.37),.66*(1.-smoothstep(.04,.45,pos.y+f.g*.23)));
   spec=.065+rain*max(0.,n.y)*.085;
  }
 }else if(mt==36||mt==37||mt==44){
  vec3 env=clouds(reflect(-view,n));
  float edge=pow(1.-abs(dot(view,n)),3.);
  float soil=smoothstep(.395,.78,g.r*.55+b.b*.35+f.g*.26+.28*exp(-pos.y*4.6));
  float grime=texture(grit,q*vec2(.87,.22)).b;
  if(mt==36){
   float peel=smoothstep(.645,.82,.48*soil+.37*b.b+.23*f.r);
   c=mix(c,tile(20,q*.64)*1.31,peel);
   c*=.57+.34*grime+.31*f.r;
   c+=env*(.058+.22*edge)*(1.-peel);
   c=mix(c,tile(26,t*2.4)*.69,smoothstep(.67,.92,g.g*.77+f.r*.36+.08*n.y));
   spec=.16*(1.-peel);
  }else if(mt==37){
   c+=env*(.225+.65*edge+.19*max(0.,n.y));
   c=mix(c,tile(21,q*.8)*.49,smoothstep(.58,.86,soil*.49+grime*.49));
   c*=.71+.48*g.g;spec=.39;
  }else{c*=.79+.36*f.r;spec=.31;}
 }else if(mt==38){
  c+=clouds(reflect(-view,n))*(.051+.19*pow(1.-abs(dot(n,view)),2.));
  c*=.42+g.g*.84+f.r*.37;
 }else if(mt>=21&&mt<=35){
  vec2 st=mt==28?t*vec2(1.8,1.02):t;
  if(mt==22)st=t*1.99;
  if(mt==29)st=t*vec2(1.,1.39);
  c*=tile(mt,st);
  if(mt!=28&&mt!=24){
   float dirt=smoothstep(.45,.81,f.b*.55+g.g*.75+.11*b.b);
   c=mix(c,tile(21,t*.72)*vec3(.52,.62,.45),dirt*.84);
   c*=.71+.51*g.r+.15*f.r;
  }
  if(mt==21||mt==22){
    vec3 plaster=worn(t*1.43,0.,n,.96);
    vec3 moss=worn(t*1.72,4.,n,.63);
    c=mix(c,plaster*vec3(.72,.75,.73),campMode?.73:.47);
    c=mix(c,moss*.8,smoothstep(.49,.77,g.g*.52+f.g*.24+.39*(1.-smoothstep(.03,2.4,pos.y))));
   }
   if(mt==24){spec=.08;c=mix(c,worn(t*1.57,2.,n,.94),campMode?.79:.55);}
 }else if(mt>=10){
  if(texture(letter,vec2(uv.y,(float(mt-10)+1.-uv.x)*.125)).r<.5)discard;
 }else{
  if(!campMode&&mt==7&&pos.x>9.4&&abs(pos.z-41.94)<1.34){
   float grime=smoothstep(.43,.74,g.r*.45+f.g*.54+b.b*.24);
   c=mix(c,tile(24,q*.64)*.52,.51*grime);
   c*=mix(.58,.94,smoothstep(.22,1.83,pos.y));
   spec=.046;
  }
  if(mt==2){c=mix(c,tile(24,t),smoothstep(.49,.68,g.r));spec=.052;}
  if(mt==0){
   vec3 concrete=tile(21,t*1.47);
   c=mix(c*concrete*1.48,tile(27,t*.91)*.69,smoothstep(.34,.76,b.b*.66+g.r*.32));
   float moss=smoothstep(.38,.66,g.g*.82+f.r*.22-.32*pos.y);
   c=mix(c,tile(35,t*1.66)*.73,moss*.78);
   spec=.052*rain;
  }
  c*=.55+.66*f.r+.24*g.r;
 }
 // Local weathering only on architectural materials, not decals, glass or imported props.
 if((mt==21||mt==22||mt==69)&&an.y<.72){
  float distanceFade=1.-smoothstep(14.,32.,d);
  vec2 dripUV=vec2(q.x*.91+g.r*.045,q.y*.095);
  float streak=texture(grit,dripUV).b;
  float runoff=smoothstep(.49,.82,streak*.76+g.g*.24);
  float damp=(1.-smoothstep(.06,1.35,pos.y+.34*g.r))*smoothstep(.30,.72,f.g);
  float stain=clamp(.23*runoff+.34*damp,0.,.42)*distanceFade;
  c=mix(c,c*vec3(.65,.72,.58),stain);
  spec+=rain*damp*.038*distanceFade;
 }
 if(mt==20&&!shop){
  // Warped fine fractures, with derivative-aware width and sparse coverage.
  vec2 crackUV=mat2(.93,.368,-.368,.93)*pos.xz*.83;
  crackUV+=vec2(g.r,g.g)*.31+vec2(f.r,f.b)*.072;
  vec2 cell=abs(fract(crackUV)-.5);
  float field=min(cell.x,cell.y);
  float footprint=max(.0015,length(fwidth(pos.xz))*.83);
  float seam=1.-smoothstep(.004,.004+min(.032,footprint),field);
  float broken=smoothstep(.48,.72,g.r*.45+f.g*.55);
  float detailFade=1.-smoothstep(8.,24.,d);
  c*=1.-.25*seam*broken*detailFade*(1.-wet*.65);
 }
 if(!leaf&&mt<60){
  vec2 a=(b.rg-.5)*(mt==37?.019:mt==36?.109:.52)*(1.-wet*.97);
  n=normalize(n+(an.y>.72?vec3(a.x,0.,a.y):an.x>an.z?vec3(0,a.y,a.x):vec3(a,0.)));
 }
 float occlusion=texture(aoTex,vec2(.5+pos.x/(campMode?56.:40.),(pos.z+5.)/70.)).r;
 ao*=mix(occlusion,1.,smoothstep(.0,mt==20?1.:3.1,pos.y));
 if(mt!=20)ao*=mix(.49,1.,smoothstep(-.05,.53,pos.y));
 vec3 light=normalize(vec3(-.54,1.,.35));
 float visibility=actorShade(pos+n*.018)*closeShadow(pos+n*.018,eye);
 float s=sunlight(pos,n)*visibility;
 // Dynamic direct shadow should not extinguish all indirect illumination.
 ao*=mix(.86,1.,visibility);
 float lambert=max(0.,dot(n,light));
 // Approximate diffuse environment bounce, not traced global illumination.
 float skyFacing=clamp(n.y*.5+.5,0.,1.);
 vec3 groundBounce=mix(vec3(.19,.156,.113),vec3(.12,.147,.159),rain);
 vec3 skyBounce=mix(vec3(.58,.65,.70),vec3(.43,.53,.63),rain);
 float groundReach=mix(.42,1.,exp(-max(0.,pos.y)*.19));
 vec3 hemi=mix(groundBounce*groundReach,skyBounce,skyFacing);
 // Existing ground AO remains in rad; avoid multiplying dynamic shadow twice.
 vec3 illumination=hemi*.92+vec3(2.09,1.495,.86)*(.075+.925*lambert)*s;
 illumination*=mix(vec3(1.),vec3(.54,.636,.727),rain);
 if(signalRG.x>0.)illumination+=rescueLight(pos)*(mt==7?.11:.55+.21*max(0.,n.y));
 if(shop){
  vec3 l=vec3(sign(pos.x)*12.15,3.18,7.4)-pos;
  illumination+=vec3(1.51,2.95,3.4)*(.19+.81*max(0.,dot(normalize(l),n)))/(1.+dot(l,l)*.49);
 }
 illumination*=vec3(.66,.753,.786);
 if(leaf){
  float backlight=pow(max(0.,dot(-view,light)),2.);
  illumination+=vec3(.61,.719,.175)*backlight*(.21+.79*s);
  c*=vec3(1.02,.953,.794);
 }
 if(campMode){
  vec2 hangar=pos.z<27.?vec2(-9.,14.):pos.z<43.?vec2(9.,29.):vec2(0.,48.);
  vec2 q=pos.xz-hangar;
  if(abs(q.x)<4.1&&q.y>0.&&q.y<11.&&pos.y<5.){
   illumination*=.34;
   for(int i=0;i<2;i++){
    vec3 d=vec3(-q.x,4.12-pos.y,3.+float(i)*5.-q.y);
    illumination+=vec3(.58,.87,.98)*12.*(.17+max(0.,dot(n,normalize(d))))/(1.+dot(d,d));
   }
  }
  illumination+=vec3(1.,.38,.057)*6./(1.+dot(q,q)+pow(abs(3.2-pos.y),2.));
 }else illumination+=(mt==30?.34:1.)*pools(pos,n,view,wet*.81+spec);
 illumination+=flareLight(pos,n);
 float beam=fx.y*smoothstep(.83,.984,dot(-view,dir));
 if(beam>.001)beam*=beamVisibility(pos+n*.028);
 illumination+=(vec3(.91,.968,1.)*beam*14.+vec3(1.,.56,.28)*fx.z*25.)/(1.+d*d);
 if(mt==6){
  c*=mix(vec3(.44,.47,.26),vec3(.92,1.,.82),smoothstep(.01,.63,pos.y+g.r*.14));
  illumination+=vec3(.09,.131,.027)*smoothstep(.2,1.,pos.y);
 }
 if(mt==6||leaf)c=mix(c,vec3(dot(c,vec3(.28,.63,.09))),.14);
 vec3 rad=c*c*(1.-propMetal*.82)*illumination*ao;
 if(mt>=70&&mt<78){rad=c*c*clamp(illumination*ao,vec3(.24),vec3(1.45));}
 rad+=spec*s*pow(max(0.,dot(n,normalize(light+view))),57.);
 if(mt==60){
  vec3 F0=mix(vec3(.04),c*c,propMetal);
  vec3 F=F0+(1.-F0)*pow(1.-max(0.,dot(n,view)),5.);
  rad+=propSpec30(n,view,light,c,propRough,propMetal)*s*vec3(1.65,1.28,.96);
  rad+=clouds(reflect(-view,n))*F*mix(.10,.34,1.-propRough)*ao;
 }
 if(mt==20){
  vec2 st=gl_FragCoord.xy/size;
  vec2 ripple=texture(bump,t*3.4+fx.x*.009).rg-.5;
  vec2 delta=(b.rg-.5)*(.058-.053*wet)+ripple*.0047;
  if(!shop&&d<18.&&rain>.01){
   vec2 waves=ring(pos.xz*1.96,fx.x)+ring(pos.zx*2.75+.27,fx.x*1.25).yx;
   delta+=waves*.027*rain*wet;
   rad+=wet*rain*dot(waves,waves)*.125;
  }
  vec3 ref=texture(mirror,clamp(st+delta,.002,.998)).rgb;
  rad+=ref*ref*(.018+.69*wet)*(.085+.68*pow(1.-sat(dot(n,view)),3.))*ao;
 }
 if(mt==4||mt==9)rad=col*col*2.;
 if(mt==37||mt==36){
  float angle=pow(1.-abs(dot(n,view)),3.);
  vec3 r=reflect(-view,n);
  float tree=texture(grit,vec2(r.x+r.z,r.y)*.49).g;
  rad+=clouds(r)*smoothstep(.32,.61,tree)*(mt==37?.066:.026)*(.5+angle*3.);
 }
 rad*=1.15;
 vec3 color=pow(clamp((rad*(2.51*rad+.03))/(rad*(2.43*rad+.59)+.14),0.,1.),vec3(.48));
 float mist=texture(grit,pos.xz*.032+vec2(.008,-.004)*fx.x).g;
 float fog=1.-exp((campMode?.33:1.)*(-.009*d-.00023*d*d-.014*rain*d-.027*d*smoothstep(.27,.81,mist)*exp(-max(0.,pos.y)*1.66)));
 if(pass==0&&signalRG.x>0.){
  vec3 a=vec3(9.82,2.58,40.96)-eye,b=vec3(9.82,2.58,42.93)-eye;
  a+=view*clamp(dot(-view,a),0.,d);b+=view*clamp(dot(-view,b),0.,d);
  color+=vec3(1.,.11,.03)*signalRG.x*.44*exp(-dot(a,a)*1.93)+vec3(.05,.32,1.)*signalRG.y*.58*exp(-dot(b,b)*1.93);
 }
 color*=mix(vec3(1.),vec3(.94,.976,1.),rain);

 o=vec4(mix(color,mix(vec3(.705,.764,.773),vec3(.552,.608,.606),rain)+max(0.,-view.y)*.115,fog)+(campMode?vec3(0.):streetHaze(eye,view,d))+flareScatter(eye,view,d),mt==20&&pass==0?1.-.75*clamp(wet,0.,1.):1.);
}`;
function streetAO(map=district){
 const w=640,h=1120,m=new Uint8Array(w*h);m.fill(255);
 const span=map===district?40:56;
 function shade(x,z,X,Z,r,strength){
  for(let j=max(0,floor((z-r+5)*16));j<min(h,(Z+r+5)*16);j++){
   for(let i=max(0,floor((x-r+span/2)*640/span));i<min(w,(X+r+span/2)*640/span);i++){
    let a=i*span/640-span/2,b=j/16-5,d=hypot(max(x-a,a-X,0),max(z-b,b-Z,0))/r;
    if(d<1)m[j*w+i]*=1-strength*(1-d)**2
   }
  }
 }
 for(let [x,z,X,Z,y] of map.blocks){shade(x,z,X,Z,min(2.6,y*1.16),.67);if(y>3)shade(x,z,X,Z,7,.27)}
 for(let [k,x,y,z,s,a] of map.instances.concat(map===district?wrecks:[]))if(k==30){
  let u=abs(sin(a))>.7?1.78:.738,v=abs(sin(a))>.7?.738:1.78;
  shade(x-u,z-v,x+u,z+v,.59,.83);
  for(let f of [-1,1])for(let side of [-1,1]){
   let cx=x+f*.69*cos(a)+side*1.33*sin(a),cz=z-f*.69*sin(a)+side*1.33*cos(a);
   shade(cx,cz,cx,cz,.47,.91)
  }
 }else shade(x,z,x,z,s*(k==43?.14:.68),k==43?.32:.63);
 return m
}
