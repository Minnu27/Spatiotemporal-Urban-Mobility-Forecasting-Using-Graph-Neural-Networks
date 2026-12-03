import type { Glyph } from './architecture-routes';

type Point = [number,number];
type Solid = {footprint:Point[]; bottom:number; top:number; colors:string[]};
const stone=['#e5e9f5','#8c9bb7','#687b98'];
const teal=['#9ef4da','#41ac9b','#287e80'];
const blue=['#b8e0ff','#6999c3','#48759c'];
const amber=['#ffe0ac','#d6a76c','#af7d52'];
function box(w:number,d:number,z:number,h:number,colors:string[],x=0,y=0):Solid {
  return {footprint:[[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]],bottom:z,top:z+h,colors};
}
function disk(z:number):Solid {
  const footprint:Point[]=Array.from({length:32},(_,i)=>[19*Math.cos(i*Math.PI/16),15*Math.sin(i*Math.PI/16)]);
  return {footprint,bottom:z,top:z+7,colors:blue};
}
const models:Record<Glyph,Solid[]>={
  records:[disk(4),disk(14),disk(24)],
  bundle:[box(17,14,4,4,blue),box(17,14,11,4,stone),box(17,14,18,4,amber),box(10,2,22,1,stone,0,-3)],
  compute:[box(19,16,4,4,stone),box(15,12,8,13,teal),box(11,8,21,4,stone),box(6,4,25,2,teal)],
  feed:[box(12,10,4,4,amber),box(3,3,8,15,stone),box(10,3,23,4,amber),box(15,3,30,4,amber),box(3,3,23,8,stone)],
  display:[box(13,8,4,3,stone),box(3,3,7,9,stone),box(20,3,16,22,blue),box(17,0.8,19,16,teal,0,3.6)]
};

// Orthographic projection keeps the wiring fixed as the viewer rotates each solid.
export default function ArchitectureModel({kind,angle}:{kind:Glyph;angle:number}) {
  const a=angle*Math.PI/180;
  const project=([x,y]:Point,z:number):Point=>[x*Math.cos(a)-y*Math.sin(a),(x*Math.sin(a)+y*Math.cos(a))*.46-z*.88];
  const points=(vertices:Point[])=>vertices.map(vertex=>vertex.join(',')).join(' ');
  const base=box(26,22,0,4,['#455d70','#2f4458','#203b4a']);
  return <g aria-hidden="true" strokeLinejoin="round" strokeWidth=".65">
    {[base,...models[kind]].map(({footprint,bottom,top,colors},i)=>{
      const lower=footprint.map(v=>project(v,bottom)),upper=footprint.map(v=>project(v,top));
      return <g key={i}>
        {upper.map((p,j)=>{
          const k=(j+1)%upper.length;
          if(upper[k][0]>=p[0])return null;
          const color=upper[k][1]>p[1]?colors[2]:colors[1];
          return <polygon key={j} points={points([p,upper[k],lower[k],lower[j]])} fill={color} stroke={color}/>;
        })}
        <polygon points={points(upper)} fill={colors[0]} stroke={colors[0]}/>
      </g>;
    })}
  </g>;
}
