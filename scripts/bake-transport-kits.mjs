import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

// Render the source OBJ meshes directly, without a browser, external renderer, or installing packages.
// Archive paths are fixed; no whole ZIP extraction. Both the materials and indexed geometry are used.
const downloads = process.argv[2] || path.join(os.homedir(), 'Downloads');
const exportRoot = path.resolve('public/sprites/kits');
fs.mkdirSync(exportRoot, { recursive: true });
const packs = {
  train: 'Train Pack - April 2019-20261213T011330Z-1-001.zip',
  roads: 'kenney_city-kit-roads.zip',
  blocks: 'kenney_road-block-kit_2.0.zip',
};
const request = [
  ['train','HighSpeed_Front'],
  ['train','HighSpeed_Wagon'],
  ['roads','light-square'], ['roads','traffic-light'], ['roads','construction-cone'], ['roads','construction-barrier'], ['roads','road-straight'], ['roads','road-bend'],
  ['blocks','bridge-long-low-railing'], ['blocks','bridge-high'], ['blocks','pavement-river-bridge'],
];
const json = execFileSync('python', ['-c', `
import zipfile,sys,json,base64,os
root,packs,request=sys.argv[1:];packs=json.loads(packs);request=json.loads(request)
out={}
for pack,model in request:
 with zipfile.ZipFile(os.path.join(root,packs[pack])) as z:
  matches=[n for n in z.namelist() if n.endswith('/'+model+'.obj') and ('/OBJ/' in n or '/OBJ format/' in n)]
  if len(matches)!=1:raise ValueError('Expected one OBJ '+model)
  obj=matches[0];folder=obj.rsplit('/',1)[0];mtl=folder+'/'+model+'.mtl';texture=folder+'/Textures/colormap.png'
  out[pack+'/'+model]={'obj':z.read(obj).decode('utf-8'),'mtl':z.read(mtl).decode('utf-8'),'atlas':base64.b64encode(z.read(texture)).decode('ascii') if texture in z.namelist() else None}
print(json.dumps(out))`, downloads, JSON.stringify(packs), JSON.stringify(request)], { maxBuffer: 64 * 1024 * 1024 });
const sources = JSON.parse(json);
const normalize = v => { const l=Math.hypot(...v)||1; return v.map(a=>a/l); };
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const srgb = x=>x<=0.0031308 ? x*12.92 : 1.055*Math.pow(x,1/2.4)-.055;
function parse({obj,mtl}) {
  const mats={}, verts=[], uvs=[], norms=[], triangles=[];
  let mat='default';
  for(const line of mtl.split(/\r?\n/)) {
    const [tag,...s]=line.trim().split(/\s+/); if(tag==='newmtl'){mat=s.join(' ');mats[mat]={kd:[1,1,1]};}
    else if(tag==='Kd'&&mats[mat])mats[mat].kd=s.slice(0,3).map(Number);
  }
  for(const line of obj.split(/\r?\n/)) {
    const [tag,...s]=line.trim().split(/\s+/);
    if(tag==='v')verts.push(s.slice(0,3).map(Number)); else if(tag==='vt')uvs.push(s.slice(0,2).map(Number)); else if(tag==='vn')norms.push(s.slice(0,3).map(Number));
    else if(tag==='usemtl')mat=s.join(' '); else if(tag==='f') {const f=s.map(v=>v.split('/').map(Number).map((n,i)=>n<0?[verts,uvs,norms][i].length+n:n-1));for(let i=1;i<f.length-1;i++)triangles.push({vs:[f[0],f[i],f[i+1]],mat});}
  }
  const min=verts[0].slice(), max=verts[0].slice();for(const p of verts)for(let i=0;i<3;i++) {min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}
  for(const p of verts){p[0]-=(min[0]+max[0])/2;p[1]-=min[1];p[2]-=(min[2]+max[2])/2;}
  return {mats,verts,uvs,norms,triangles,extent:max.map((x,i)=>x-min[i])};
}
const W=512,H=512, A=[256,352];
const sun=normalize([-.45,1,.36]);
const rot=(p,yaw)=>[p[0]*Math.cos(yaw)+p[2]*Math.sin(yaw),p[1],-p[0]*Math.sin(yaw)+p[2]*Math.cos(yaw)];
const project = p=>[(p[0]-p[2])*.70710678118,(p[0]+p[2])*.35355339059-p[1]*.8660254,(p[0]+p[2])*.6123724357+p[1]*.5];
function render(mesh,yaw,atlas,fixedScale) {
  const pts=mesh.verts.map(p=>project(rot(p,yaw))), maxX=Math.max(...pts.map(p=>Math.abs(p[0]))), maxUp=Math.max(...pts.map(p=>-p[1])), maxDown=Math.max(...pts.map(p=>p[1]));
  const scale=fixedScale??Math.min(240/maxX,340/maxUp,150/(maxDown||1));
  const v=pts.map(p=>[A[0]+p[0]*scale,A[1]+p[1]*scale,p[2]]);
  const color=Buffer.alloc(W*H*4),z=new Float32Array(W*H);z.fill(-Infinity);
  for(const tri of mesh.triangles) {
    const [a,b,c]=tri.vs.map(f=>v[f[0]]),det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]); if(Math.abs(det)<1e-9)continue;
    const trianglePoints=tri.vs.map(f=>mesh.verts[f[0]]), faceNormal=normalize(cross(trianglePoints[1].map((n,i)=>n-trianglePoints[0][i]),trianglePoints[2].map((n,i)=>n-trianglePoints[0][i])));
    const norm=tri.vs.map(f=>mesh.norms[f[2]]).filter(Boolean); const n=norm.length===3?normalize([0,1,2].map(i=>norm.reduce((s,q)=>s+q[i],0))):faceNormal;
    const illum=.55+.45*Math.max(0,dot(rot(n,yaw),sun)); const kd=mesh.mats[tri.mat]?.kd||[.5,.5,.5];
    const texUv=tri.vs.map(f=>mesh.uvs[f[1]]);const textured=atlas&&texUv.every(Boolean);
    const xMin=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),xMax=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0]))),yMin=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),yMax=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++) {
      const px=x+.5,py=y+.5, w0=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/det,w1=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/det,w2=1-w0-w1;
      if(Math.min(w0,w1,w2)<-.0001)continue;const d=w0*a[2]+w1*b[2]+w2*c[2],idx=y*W+x;if(d<=z[idx])continue;
      let rgb;
      if(textured){const tx=Math.min(atlas.info.width-1,Math.max(0,Math.floor((w0*texUv[0][0]+w1*texUv[1][0]+w2*texUv[2][0])*atlas.info.width))),ty=Math.min(atlas.info.height-1,Math.max(0,Math.floor((1-w0*texUv[0][1]-w1*texUv[1][1]-w2*texUv[2][1])*atlas.info.height))),k=(ty*atlas.info.width+tx)*4;if(atlas.data[k+3]<120)continue;rgb=[0,1,2].map(i=>atlas.data[k+i]*illum);}
      else rgb=kd.map(k=>255*srgb(k*illum));
      z[idx]=d;for(let k=0;k<3;k++)color[idx*4+k]=Math.round(Math.min(255,Math.max(0,rgb[k])));color[idx*4+3]=255;
    }
  }
  return {color,scale};
}
const metrics={};
for(const [pack,model] of request){
  const source=sources[pack+'/'+model],mesh=parse(source),atlas=source.atlas?await sharp(Buffer.from(source.atlas,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true}):null;
  const angles=pack==='train'?[0,90,180,270]:[0];
  // Preserve exactly matching projected ground positions throughout all train headings.
  const scale=pack==='train'?Math.min(...angles.map(a=>{const p=mesh.verts.map(v=>project(rot(v,a*Math.PI/180)));return Math.min(235/Math.max(...p.map(x=>Math.abs(x[0]))),330/Math.max(...p.map(x=>-x[1])),148/Math.max(...p.map(x=>x[1])));})):undefined;
  for(const a of angles){const r=render(mesh,a*Math.PI/180,atlas,scale);let x0=W,y0=H,x1=0,y1=0;
    if(pack==='train'){x0=0;y0=0;x1=W-1;y1=H-1;}else for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(r.color[(y*W+x)*4+3]>0){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    if(x0>x1||y0>y1) throw Error('Empty render: '+model);
    const width=x1-x0+1,height=y1-y0+1,prefix=pack==='train'?`quat-${model.toLowerCase().replaceAll('_','-')}-${a}`:`kenney-${pack}-${model}`;
    const target=pack==='train'?256:Math.min(384,width), filename=prefix+'.webp';
    await sharp(r.color,{raw:{width:W,height:H,channels:4}}).extract({left:x0,top:y0,width,height}).resize({width:target}).webp({quality:91,alphaQuality:100}).toFile(path.join(exportRoot,filename));
    metrics['/sprites/kits/'+filename]={anchorX:(A[0]-x0)/width,anchorY:(A[1]-y0)/height,width:target,height:Math.round(height*target/width),lengthPixels:mesh.extent[0]*r.scale*.70710678*target/width};
    console.log(filename,metrics['/sprites/kits/'+filename], fs.statSync(path.join(exportRoot,filename)).size+' bytes');
  }
}
fs.writeFileSync(path.join(exportRoot,'metrics.json'),JSON.stringify(metrics,null,2));
fs.writeFileSync(path.join(exportRoot,'CREDITS.txt'),'Quaternius - Train Pack (April 2019), CC0 1.0, https://quaternius.com/\nKenney - City Kit Roads 2.2 and Road Block Kit 2.0, CC0 1.0, https://kenney.nl/\nOriginal OBJ models adapted into isometric 2D sprites.\n');
