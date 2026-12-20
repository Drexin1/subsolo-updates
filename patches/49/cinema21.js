'use strict';
// Cinematic lighting, atmospheric depth and wet-surface response; no new samplers.
function cinema21(src){
 const edit=(a,b)=>{if(src.includes(a))src=src.replace(a,b);};
 if(src.includes('vec3 clouds(vec3 r)')&&/float\s+sunlight\s*\(\s*vec3\s+p\b/.test(src)){
  edit('return cloudsTex*vec3(.733,.805,.848)+breakLight*vec3(.43,.249,.081)*(1.26-rain*.35);',`float l=dot(cloudsTex,vec3(.2126,.7152,.0722));
 return mix(cloudsTex,vec3(l),.48)*vec3(.69,.76,.81)+breakLight*vec3(.37,.29,.19)*(1.-rain*.67);`);
  edit('vec3 illumination=hemi*(.79+.32*s)+vec3(2.09,1.495,.86)*(.075+.925*lambert)*s;',`vec3 illumination=hemi*(.84+.21*s)+mix(vec3(1.65,1.28,.96),vec3(.83,.90,.99),rain)*(.11+.89*lambert)*s;`);
  edit('illumination*=mix(vec3(1.),vec3(.54,.636,.727),rain);','illumination*=mix(vec3(1.),vec3(.73,.79,.84),rain);');
  edit('illumination+=vec3(.61,.719,.175)*backlight*(.21+.79*s);','illumination+=vec3(.32,.39,.17)*backlight*(.21+.79*s)*(1.-rain*.43);');
  edit('if(mt==6||leaf)c=mix(c,vec3(dot(c,vec3(.28,.63,.09))),.14);','if(mt==6||leaf)c=mix(c,vec3(dot(c,vec3(.28,.63,.09))),.31);');
  edit('rad+=spec*s*pow(max(0.,dot(n,normalize(light+view))),57.);',`float nv=max(.015,dot(n,view)),nl=max(.0,dot(n,light));
 vec3 hv=normalize(light+view);
 float nh=max(0.,dot(n,hv)),vh=max(0.,dot(view,hv));
 float rough=clamp(.83-spec*1.48-.38*wet,.19,.85),a2=pow(rough,4.);
 float ggx=a2/(3.14159*pow(max(.0001,nh*nh*(a2-1.)+1.),2.));
 float k=pow(rough+1.,2.)*.125;
 float geom=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 float fres=.04+(.96)*pow(1.-vh,5.);
 rad+=vec3(1.,.94,.84)*min(.8,ggx*geom*fres*spec*s/(4.*nv+.001));`);
  edit('float fog=1.-exp((campMode?.33:1.)*(-.009*d-.00023*d*d-.014*rain*d-.027*d*smoothstep(.27,.81,mist)*exp(-max(0.,pos.y)*1.66)));',`float farD=max(0.,d-4.);
 float low=exp(-max(0.,pos.y)*.36);
 float fog=1.-exp(-farD*(.008+.012*rain+.006*low*mist)-.000105*farD*farD);`);
  edit('mix(vec3(.705,.764,.773),vec3(.552,.608,.606),rain)+max(0.,-view.y)*.115','mix(vec3(.55,.62,.65),vec3(.43,.50,.54),rain)+max(0.,-view.y)*.075');
 }
 if(src.includes('vec3 haze(vec2 q)')&&src.includes('vec3 filtered(vec2 uv,vec2 px)')){
  edit('return h*sum*(street?vec3(.019,.015,.009):vec3(.065,.08,.083));','return h*sum*(street?vec3(.014,.016,.018):vec3(.077,.084,.088));');
  edit('c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,.83);','c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.79);');
  edit('c=(c-.28)*1.052+.272;',`c=max(vec3(0.),c);
 float mid=dot(c,vec3(.2126,.7152,.0722));
 c*=mix(.92,1.035,smoothstep(.07,.67,mid));`);
  edit('c*=1.-(.25+.16*comfort)*smoothstep(.31,1.85,r);','c*=1.-(.19+.13*comfort)*smoothstep(.36,1.85,r);');
 }
 if(src.includes('vec3 irradiance=vec3(.095,.123,.151)')&&src.includes('float hand=pass==2')){
  edit('vec3(2.09,1.495,.86)*(.075+.925*max(0.,dot(N,normalize(vec3(-.54,1.,.35)))))','mix(vec3(1.65,1.28,.96),vec3(.83,.90,.99),drizzle)*(.11+.89*max(0.,dot(N,normalize(vec3(-.54,1.,.35)))))');
  edit('vec3(.687,.754,.84),drizzle','vec3(.73,.79,.84),drizzle');
 }
 return src;
}
(()=>{
 const previous=engine;
 engine=async function(canvas){
  const g=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
  if(!g)return previous(canvas);
  const source=g.shaderSource;
  g.shaderSource=function(shader,src){return source.call(this,shader,cinema21(src));};
  try{return await previous(canvas);}finally{g.shaderSource=source;}
 };
})();
