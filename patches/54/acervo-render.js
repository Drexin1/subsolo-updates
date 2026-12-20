async function loadAcervo(g,texture){
 const assets={};
 for(const [key,data] of Object.entries(acervo)){
  let parts=assets[key]=[];
  for(const [partIndex,part] of data.parts.entries()){
   let vao=g.createVertexArray();g.bindVertexArray(vao);
   let idx=packedArray(part.i,Uint32Array),wheel=key==='ambulance27'&&partIndex===5?new Float32Array(packedArray(part.v,Float32Array)):null,wheelBuffer=null;
   for(let [target,value] of [[g.ARRAY_BUFFER,packedArray(part.v,Float32Array)],[g.ELEMENT_ARRAY_BUFFER,idx]]){
    const buffer=g.createBuffer();g.bindBuffer(target,buffer);g.bufferData(target,value,wheel&&target===g.ARRAY_BUFFER?g.DYNAMIC_DRAW:g.STATIC_DRAW);if(wheel&&target===g.ARRAY_BUFFER)wheelBuffer=buffer;
   }
   for(let [a,n,o] of [[0,3,0],[1,3,12],[3,2,24]]){
    g.enableVertexAttribArray(a);g.vertexAttribPointer(a,n,g.FLOAT,false,32,o)
   }
   // Keep both maps in one sampler; promote smaller layers to the larger dimensions.
   const images=await Promise.all(part.tex.map(async src=>{const im=new Image();im.src=src;await im.decode();return im}));
   const [base,normal,arm]=images;
   const w=Math.max(normal.naturalWidth,arm.naturalWidth),h=Math.max(normal.naturalHeight,arm.naturalHeight);
   function layer(im){
    if(im.naturalWidth===w&&im.naturalHeight===h)return im;
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(im,0,0,w,h);return canvas;
   }
   const baseMap=texture(18);
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,base);g.generateMipmap(g.TEXTURE_2D);
   const detailMap=g.createTexture();g.activeTexture(g.TEXTURE0+19);g.bindTexture(g.TEXTURE_2D_ARRAY,detailMap);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_S,g.REPEAT);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_T,g.REPEAT);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MAG_FILTER,g.LINEAR);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
   g.texStorage3D(g.TEXTURE_2D_ARRAY,1+Math.floor(Math.log2(Math.max(w,h))),g.RGBA8,w,h,2);
   [normal,arm].forEach((im,i)=>g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,i,w,h,1,g.RGBA,g.UNSIGNED_BYTE,layer(im)));
   g.generateMipmap(g.TEXTURE_2D_ARRAY);
   parts.push({vao,baseMap,detailMap,count:idx.length,wheel,wheelBuffer,lastAngle:null})
  }
 }
 g.bindVertexArray(null);
 return function(stationary){
  let list=props.filter(p=>p[0]===solids);
  if(!stationary)for(let i of items)if(!i.gone&&['ammo','med'].includes(i.kind)){
   let a=i.kind==='ammo';
   list.push([solids,a?'ammo_box':'medical_box',i.x,i.y-.065,i.z,a?1.41:-.18,a?[.13,.21,.3]:[.37,.105,.25],1.85])
  }
  g.vertexAttrib1f(4,60);
  for(let [key,parts] of Object.entries(assets)){
   let instances=list.filter(p=>p[1]===key);if(!instances.length)continue;
   for(const part of parts){const {vao,baseMap,detailMap,count,wheel,wheelBuffer}=part;
    g.bindVertexArray(vao);
    g.activeTexture(g.TEXTURE0+18);g.bindTexture(g.TEXTURE_2D,baseMap);
    g.activeTexture(g.TEXTURE0+19);g.bindTexture(g.TEXTURE_2D_ARRAY,detailMap);
    for(let [,,x,y,z,a=0,size=acervo[key].size,tint=1] of instances){
     const scale=size.map((v,j)=>v/acervo[key].size[j]);
     if(wheel&&wheelBuffer){
      const angle=military&&exterior?-(vanZ()+27)/(.35*scale[1]):0;
      if(angle!==part.lastAngle){
       const v=new Float32Array(wheel),c=Math.cos(angle),s=Math.sin(angle),sx=scale[0],sy=scale[1];
       for(let j=0;j<v.length;j+=8){
        const cx=wheel[j]<.2685?-1.299:1.836,cy=.35;
        const px=(wheel[j]-cx)*sx,py=(wheel[j+1]-cy)*sy;
        v[j]=cx+(c*px-s*py)/sx;v[j+1]=cy+(s*px+c*py)/sy;
        const nx=wheel[j+3]/sx,ny=wheel[j+4]/sy;
        v[j+3]=(c*nx-s*ny)*sx;v[j+4]=(s*nx+c*ny)*sy;
       }
       g.bindBuffer(g.ARRAY_BUFFER,wheelBuffer);g.bufferSubData(g.ARRAY_BUFFER,0,v);part.lastAngle=angle;
      }
     }
     g.vertexAttrib3fv(2,scale);
     g.vertexAttrib4f(5,x,y,z,1);g.vertexAttrib3f(6,Math.cos(a),Math.sin(a),tint);
     g.drawElements(g.TRIANGLES,count,g.UNSIGNED_INT,0)
    }
   }
  }
  g.bindVertexArray(null);g.vertexAttrib3f(6,0,0,0);g.vertexAttrib1f(4,0);g.activeTexture(g.TEXTURE0)
 }
}
