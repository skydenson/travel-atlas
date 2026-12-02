import fs from 'fs'; import * as tc from 'topojson-client'; import * as ts from 'topojson-server'; import * as tsi from 'topojson-simplify';
const SRC=JSON.parse(fs.readFileSync('a0_10.geojson'));
const K=process.argv[2], TH=+process.argv[3]||1e-7;
const old=JSON.parse(fs.readFileSync('../ne0/'+K+'.topo.json')); const [bx0,by0,bx1,by1]=old.bbox;
const want=tc.feature(old,old.objects[K]).features.map(f=>f.properties);
const iso=f=>{const p=f.properties; let a=p.ISO_A2_EH; if(a==='-99'||!a)a=p.ISO_A2; return a};
const EXTRA={SO:['Somaliland'],CY:['N. Cyprus','Northern Cyprus'],RS:[],};
const inB=ring=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const[x,y]of ring){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}const cx=(x0+x1)/2,cy=(y0+y1)/2;return cx>=bx0-.5&&cx<=bx1+.5&&cy>=by0-.5&&cy<=by1+.5};
const parts=f=>f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
const feats=[];
for(const w of want){
  let src=SRC.features.filter(f=>iso(f)===w.iso);
  for(const n of (EXTRA[w.iso]||[])) src=src.concat(SRC.features.filter(f=>f.properties.NAME===n||f.properties.ADMIN===n));
  if(!src.length && w.iso==='GF') src=SRC.features.filter(f=>iso(f)==='FR');
  if(!src.length){console.error('MISSING',w.name);continue}
  let polys=src.flatMap(parts).filter(p=>inB(p[0]));
  // drop far flung islands (Azores, Prince Edward Is.) so the stamp frames the mainland
  const bb=r=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const[x,y]of r){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}return[x0,y0,x1,y1]};
  const ar=r=>{let s=0;for(let i=0;i<r.length-1;i++)s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];return Math.abs(s/2)};
  const main=polys.reduce((m,p)=>ar(p[0])>ar(m[0])?p:m,polys[0]); const M=bb(main[0]); const span=Math.max(M[2]-M[0],M[3]-M[1]);
  const lim=Math.max(4,span*0.6);
  polys=polys.filter(p=>{const B=bb(p[0]);const dx=Math.max(0,M[0]-B[2],B[0]-M[2]),dy=Math.max(0,M[1]-B[3],B[1]-M[3]);return Math.hypot(dx,dy)<=lim});
  feats.push({type:'Feature',properties:{name:w.name,iso:w.iso},geometry:{type:'MultiPolygon',coordinates:polys}});
}
let topo=ts.topology({[K]:{type:'FeatureCollection',features:feats}});
topo=tsi.presimplify(topo,tsi.sphericalTriangleArea);
// scale weights so small countries keep detail: weight /= sqrt(featureArea/ref)
const area=g=>{let a=0;for(const p of parts({geometry:g}))for(const r of p.slice(0,1)){let s=0;for(let i=0;i<r.length-1;i++)s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];a+=Math.abs(s/2)}return a};
const fa=feats.map(f=>area(f.geometry)); const ref=Math.max(...fa);
const arcMin=new Array(topo.arcs.length).fill(Infinity);
topo.objects[K].geometries.forEach((g,i)=>{const walk=a=>Array.isArray(a)?a.forEach(walk):(arcMin[a<0?~a:a]=Math.min(arcMin[a<0?~a:a],fa[i]));walk(g.arcs)});
topo.arcs.forEach((arc,i)=>{const s=Math.sqrt(ref/Math.max(arcMin[i],1e-4));arc.forEach(p=>{if(isFinite(p[2]))p[2]=arcMin[i]<0.02?Infinity:p[2]*s})});
topo=tsi.simplify(topo,TH);
const fc0=tc.feature(topo,topo.objects[K]);
const ra=r=>{let s=0;for(let i=0;i<r.length-1;i++)s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];return Math.abs(s/2)};
for(const f of fc0.features){const ps=parts(f).filter(p=>p[0].length>=4); const mx=Math.max(...ps.map(p=>ra(p[0]))); f.geometry={type:'MultiPolygon',coordinates:ps.filter(p=>ra(p[0])>=Math.min(mx*0.002, 0.0004)||ra(p[0])===mx).map(p=>[p[0],...p.slice(1).filter(h=>h.length>=4&&ra(h)>mx*0.001)])}}
topo=ts.topology({[K]:fc0},K==='eu'?1e6:1e5);
const out=JSON.stringify(topo); fs.writeFileSync(K+'.topo.json',out);
const fc=tc.feature(topo,topo.objects[K]);
const pc=n=>{const f=fc.features.find(f=>f.properties.name===n);return f?JSON.stringify(f.geometry.coordinates).split('],[').length:0};
console.log(K,'bytes',out.length,'old',JSON.stringify(old).length,'feats',fc.features.length, ['Andorra','Åland','Faroe Islands','Isle of Man','Guernsey','Monaco','France','Brazil','Comoros'].map(n=>n+':'+pc(n)).join(' '));
