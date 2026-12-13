import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const library=process.env.DD_THREE_ROOT ?? path.join(os.tmpdir(),'dd-model-bake-lib');
const three=path.join(library,'node_modules','three');
const downloads=path.join(os.homedir(),'Downloads');
const treeDir=path.join(library,'trees');
const models=[
  {id:'brick-house-3d',file:'brick house 3d model.glb',kind:'building',output:'extra',width:640},
  {id:'futuristic-tower-3d',file:'futuristic tower 3d model.glb',kind:'building',output:'extra',width:640},
  {id:'kit-tree-1',file:'Tree_1.obj',kind:'tree',output:'textures',width:320},
  {id:'kit-tree-2',file:'Tree_2.obj',kind:'tree',output:'textures',width:320},
  {id:'kit-tree-3',file:'Tree_3.obj',kind:'tree',output:'textures',width:320},
  {id:'kit-tree-pine',file:'Pine_1.obj',kind:'tree',output:'textures',width:320},
].filter(m=>fs.existsSync(path.join(m.kind==='tree'?treeDir:downloads,m.file))&&(!process.env.DD_BAKE_KIND||m.kind===process.env.DD_BAKE_KIND));
if(!models.length||!fs.existsSync(three))throw Error('Source models or Three.js installation not found');
const html=`<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as T from 'three';import{GLTFLoader}from'three/addons/loaders/GLTFLoader.js';import{OBJLoader}from'three/addons/loaders/OBJLoader.js';import{RoomEnvironment}from'three/addons/environments/RoomEnvironment.js';
const models=${JSON.stringify(models)},SZ=1024;
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setSize(SZ,SZ);renderer.setPixelRatio(1);renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new T.Scene();const pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.65;
scene.add(new T.HemisphereLight(0xe5f0fa,0x7e735a,1.45));const sun=new T.DirectionalLight(0xffefe0,2.3);sun.position.set(-3,8,5);scene.add(sun);const fill=new T.DirectionalLight(0xdcecff,.6);fill.position.set(5,4,-3);scene.add(fill);
const gltf=new GLTFLoader(),objLoader=new OBJLoader(),tl=new T.TextureLoader();const texCache={};
async function tex(name){if(!texCache[name]){const t=await tl.loadAsync('/tree/'+encodeURIComponent(name));t.colorSpace=T.SRGBColorSpace;texCache[name]=t;}return texCache[name];}
for(const m of models){try{
 const obj=m.kind==='tree'?await objLoader.loadAsync('/tree/'+encodeURIComponent(m.file)):(await gltf.loadAsync('/source/'+encodeURIComponent(m.file))).scene;
 if(m.kind==='tree'){const bark=await tex('Tree_Bark.jpg'),leaves=await tex(m.file.includes('Pine')?'Pine_Leaves.png':'Tree_Leaves.png');obj.traverse(c=>{if(c.isMesh){const materials=Array.isArray(c.material)?c.material:[c.material];const replace=materials.map(mat=>{const l=/leaf|leaves|pine/i.test(mat.name);return new T.MeshStandardMaterial({name:mat.name,map:l?leaves:bark,color:l?(m.file.includes('Pine')?0x39744a:0x4e9134):0xffffff,alphaTest:l?.38:0,side:l?T.DoubleSide:T.FrontSide,roughness:.9});});c.material=Array.isArray(c.material)?replace:replace[0];}});}
 const holder=new T.Group();holder.add(obj);scene.add(holder);holder.updateMatrixWorld(true);
 const b=new T.Box3().setFromObject(holder),sz=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3());const sc=.95/Math.max(sz.x,sz.z,.001);obj.scale.multiplyScalar(sc);obj.position.multiplyScalar(sc).add(new T.Vector3(-center.x*sc,-b.min.y*sc,-center.z*sc));holder.updateMatrixWorld(true);
 let pad=null;if(m.kind==='building'){pad=new T.Mesh(new T.BoxGeometry(1.06,.022,1.06),new T.MeshStandardMaterial({color:0x91a283,roughness:1}));pad.position.y=-.011;holder.add(pad);}
 const world=new T.Box3().setFromObject(holder),target=world.getCenter(new T.Vector3());const cam=new T.OrthographicCamera(-2,2,2,-2,.01,100);const dir=new T.Vector3(Math.SQRT1_2*Math.cos(Math.PI/6),Math.sin(Math.PI/6),Math.SQRT1_2*Math.cos(Math.PI/6));const d=Math.max(world.getSize(new T.Vector3()).length()+3,8);cam.position.copy(target).addScaledVector(dir,d);cam.lookAt(target);cam.updateMatrixWorld(true);
 let minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;for(const x of [world.min.x,world.max.x])for(const y of [world.min.y,world.max.y])for(const z of [world.min.z,world.max.z]){const v=new T.Vector3(x,y,z).applyMatrix4(cam.matrixWorldInverse);minx=Math.min(minx,v.x);maxx=Math.max(maxx,v.x);miny=Math.min(miny,v.y);maxy=Math.max(maxy,v.y);}
 const half=Math.max(maxx-minx,maxy-miny)*.54;const cx=(minx+maxx)/2,cy=(miny+maxy)/2;cam.left=cx-half;cam.right=cx+half;cam.bottom=cy-half;cam.top=cy+half;cam.updateProjectionMatrix();
 renderer.render(scene,cam);
 const point=m.kind==='building'?new T.Vector3(.53,-.022,.53):new T.Vector3(0,0,0);const projected=point.project(cam);const anchor={x:(projected.x+1)*SZ/2,y:(1-projected.y)*SZ/2};
 const east=new T.Vector3(.53,0,-.53).project(cam),west=new T.Vector3(-.53,0,.53).project(cam);const lotPx=Math.abs(east.x-west.x)*SZ/2;
 await fetch('/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,data:renderer.domElement.toDataURL('image/png'),anchor,lotPx})});
 scene.remove(holder);holder.traverse(c=>{if(c.geometry)c.geometry.dispose();if(c.material){for(const mat of(Array.isArray(c.material)?c.material:[c.material])){if(m.kind==='building')for(const prop of Object.keys(mat)){if(mat[prop]?.isTexture)mat[prop].dispose();}mat.dispose();}}});renderer.renderLists.dispose();
 }catch(e){await fetch('/fail',{method:'POST',body:JSON.stringify({id:m.id,error:String(e.stack||e)})});}}
 await fetch('/done',{method:'POST'});
</script>`;
let resolve;const done=new Promise(r=>resolve=r);let count=0;const errors=[];
const server=http.createServer(async(req,res)=>{
 try{
 if(req.method==='POST'){const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks).toString('utf8');
 if(req.url==='/save'){const raw=JSON.parse(body),m=models.find(x=>x.id===raw.id);if(!m)throw Error('Unknown output');const input=Buffer.from(raw.data.split(',')[1],'base64');const rgba=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});const {width,height}=rgba.info;let x0=width,x1=-1,y0=height,y1=-1;for(let y=0;y<height;y++)for(let x=0;x<width;x++){if(rgba.data[(y*width+x)*4+3]>10){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}}if(x1<x0)throw Error('Empty sprite '+m.id);x0=Math.max(0,x0-2);x1=Math.min(width-1,x1+2);y0=Math.max(0,y0-2);y1=Math.min(height-1,y1+2);const cw=x1-x0+1,ch=y1-y0+1;const dest=path.join(root,'public','sprites',m.output,m.id+'.webp');fs.mkdirSync(path.dirname(dest),{recursive:true});await sharp(input).extract({left:x0,top:y0,width:cw,height:ch}).resize({width:m.width,withoutEnlargement:true}).webp({quality:88,effort:5,alphaQuality:100}).toFile(dest);const image=await sharp(dest).metadata();const metric={anchorX:Math.max(0,Math.min(1,(raw.anchor.x-x0)/cw)),anchorY:Math.max(0,Math.min(1,(raw.anchor.y-y0)/ch)),lotRatio:Math.max(0,Math.min(1,raw.lotPx/cw))};for(const k in metric)metric[k]=Number(metric[k].toFixed(4));console.log(JSON.stringify({id:m.id,path:dest,width:image.width,height:image.height,bytes:fs.statSync(dest).size,metric}));count++;}
 else if(req.url==='/fail'){errors.push(JSON.parse(body));console.error(body);}
 else if(req.url==='/done')resolve();res.end('ok');return;}
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 const prefixes=[['/three/',three],['/source/',downloads],['/tree/',treeDir]];for(const[p,b]of prefixes){if(req.url?.startsWith(p)){const rel=decodeURIComponent(req.url.slice(p.length));const file=path.resolve(b,rel);if(!file.startsWith(path.resolve(b)+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())break;const ext=path.extname(file);res.setHeader('Content-Type',ext==='.js'?'application/javascript':ext==='.png'?'image/png':ext==='.jpg'?'image/jpeg':'application/octet-stream');fs.createReadStream(file).pipe(res);return;}}
 res.statusCode=404;res.end('not found');
 }catch(e){console.error(e);res.statusCode=500;res.end('failed');errors.push({error:String(e)});}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const profile=fs.mkdtempSync(path.join(os.tmpdir(),'dd-sprite-bake-'));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--window-size=1024,1024','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:'ignore'});
const timeout=setTimeout(()=>resolve(),90000);
try{await done;}finally{clearTimeout(timeout);chrome.kill();server.close();}
if(count!==models.length){console.error('Finished '+count+'/'+models.length+' models. Errors:',errors);process.exitCode=1;}

