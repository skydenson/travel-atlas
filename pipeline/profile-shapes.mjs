import fs from 'fs'; import * as ts from 'topojson-server'; import * as tsi from 'topojson-simplify'; import * as tc from 'topojson-client';
const SRC=JSON.parse(fs.readFileSync('a0_10.geojson'));
const want=process.argv[2].split(',');
const iso=f=>{const p=f.properties; let a=p.ISO_A2_EH; if(a==='-99'||!a)a=p.ISO_A2; return a};
const bb=r=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const[x,y]of r){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}return[x0,y0,x1,y1]};
const ar=r=>{let s=0;for(let i=0;i<r.length-1;i++)s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];return Math.abs(s/2)};
const out={};
for(const k of want){
  const OV={SG:'../sg/x_30870.json'}; const f=OV[k]?JSON.parse(fs.readFileSync(OV[k])).features[0]:SRC.features.find(f=>iso(f)===k); if(!f){console.error('MISSING',k);continue}
  let polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  if(OV[k]) polys=polys.map(p=>p.map(r=>r.slice().reverse()));   // geoBoundaries winds the other way from d3
  const main=polys.reduce((m,p)=>ar(p[0])>ar(m[0])?p:m,polys[0]); const M=bb(main[0]); const span=Math.max(M[2]-M[0],M[3]-M[1]);
  const lim=Math.max(1.5,span*0.6);
  polys=polys.filter(p=>{const B=bb(p[0]);const dx=Math.max(0,M[0]-B[2],B[0]-M[2]),dy=Math.max(0,M[1]-B[3],B[1]-M[3]);return Math.hypot(dx,dy)<=lim});
  const all=polys.flatMap(p=>p[0]); const A=bb(all); const big=Math.max(A[2]-A[0],A[3]-A[1]);
  // keep islands bigger than a speck relative to the country's size
  const mx=ar(main[0]); polys=polys.filter(p=>ar(p[0])>=mx*1e-4||ar(p[0])>=big*big*2e-6);
  let t=ts.topology({s:{type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:polys}}});
  t=tsi.presimplify(t); t=tsi.simplify(t, big*big*4e-7);
  const g=tc.feature(t,t.objects.s); t=ts.topology({s:g},1e4);
  out[k]=t;
}
const s=JSON.stringify(out); fs.writeFileSync(process.argv[3]||'profshapes.json',s);
for(const k in out) console.log(k, JSON.stringify(out[k]).length);
console.log('total',s.length);
