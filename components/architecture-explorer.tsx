'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Pause, Play, Rotate3d } from 'lucide-react';
import type { FeedStatus, Forecast } from '@/lib/types';
import ArchitectureModel from './architecture-model';
import { forecastRoute, routes, type Connection, type RouteId, type Station } from './architecture-routes';

type Reading = {mode?:Forecast['mode']; checked?:string};
type FeedProps = {feeds:FeedStatus[]; feedsFailed:boolean};
const modes = {estimate:'Estimated demand',historical:'Historical replay',live:'Observed-input forecast',unavailable:'Forecast unavailable'};
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
function checked(at?:string) {
  return at && Number.isFinite(Date.parse(at))?' · '+clock.format(new Date(at)):'';
}
function useForecastReading() {
  const [reading,setReading]=useState<Reading>({});
  useEffect(()=>{
    const lifecycle=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function sample(){
      let mode:Forecast['mode']|undefined;
      try{
        const response=await fetch('/api/forecast',{cache:'no-store',signal:AbortSignal.any([lifecycle.signal,AbortSignal.timeout(15000)])});
        if(response.ok){
          const data=await response.json();
          if(Object.hasOwn(modes,data.mode)) mode=data.mode;
        }
      }catch{/* Unreachable forecast requests have no verified forecast mode. */}
      if(lifecycle.signal.aborted)return;
      setReading({mode,checked:new Date().toISOString()});
      timer=setTimeout(sample,60000);
    }
    void sample();
    return ()=>{lifecycle.abort();clearTimeout(timer);};
  },[]);
  return reading;
}

const routeIds=Object.keys(routes) as RouteId[];
export default function ArchitectureExplorer({feeds,feedsFailed}:FeedProps) {
  const [routeId,setRouteId]=useState<RouteId>('overview');
  const [selected,setSelected]=useState('ui');
  const [angle,setAngle]=useState(32);
  const [paused,setPaused]=useState(false);
  const reading=useForecastReading();
  const route=routeId==='forecast'?forecastRoute(reading.mode):routes[routeId];
  const active=route.stations.find(n=>n.id===selected)??route.stations[0];
  const stage=useRef<HTMLDivElement>(null);
  const [compact,setCompact]=useState(false);
  useEffect(()=>{
    if(!stage.current)return;
    const observer=new ResizeObserver(([entry])=>setCompact(entry.contentRect.width<660));
    observer.observe(stage.current);return ()=>observer.disconnect();
  },[]);
  const prefix=useId();
  const columns=Math.max(...route.stations.map(n=>n.column))+1;
  const width=compact?344:880;
  const height=compact?columns*102+8:246;
  function position(n:Station) {
    return compact?{x:width/2+n.lane*82,y:59+n.column*102}
      :{x:83+n.column*(width-166)/(columns-1),y:124+n.lane*59};
  }
  function path(edge:Connection){
    const from=position(route.stations.find(n=>n.id===edge.from)!);
    const to=position(route.stations.find(n=>n.id===edge.to)!);
    // Give each branch its own port so mixed-status arrowheads stay distinguishable.
    const port=(edges:Connection[])=>edges.length>1?(edges.indexOf(edge)-(edges.length-1)/2)*12:0;
    const outgoing=port(route.connections.filter(e=>e.from===edge.from));
    const incoming=port(route.connections.filter(e=>e.to===edge.to));
    if(compact){
      from.x+=outgoing;to.x+=incoming;
      const y1=from.y+34,y2=to.y-41,mid=(y1+y2)/2;
      return `M ${from.x} ${y1} C ${from.x} ${mid}, ${to.x} ${mid}, ${to.x} ${y2}`;
    }
    from.y+=outgoing;to.y+=incoming;
    const x1=from.x+36,x2=to.x-40,mid=(x1+x2)/2;
    return `M ${x1} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${x2} ${to.y}`;
  }
  function observation(edge:Connection) {
    if(!edge.signal)return;
    if(edge.signal==='forecastResult' && reading.mode==='unavailable'){
      return {state:'down',label:modes.unavailable,at:reading.checked};
    }
    if(edge.signal==='forecast'||edge.signal==='forecastResult'){
      if(!reading.mode||reading.mode==='unavailable')return;
      return {state:'verified',label:modes[reading.mode],at:reading.checked};
    }
    const feed=feeds.find(f=>f.source===edge.signal);
    if(feedsFailed || !feed)return {state:'unknown',label:'Status unknown',at:undefined};
    return {state:feed.state==='live'?'verified':'down',label:feed.state==='live'?'Feed received':feed.state==='unavailable'?'Feed unavailable':'Unconfigured',at:feed.fetchedAt};
  }
  function choose(id:RouteId){
    setRouteId(id);
    setSelected(id==='overview'?'ui':id==='forecast'?'api':routes[id].stations[0].id);
  }
  const connections=route.connections.filter(e=>e.from===active.id||e.to===active.id);
  const drillDown:Record<string,RouteId[]>={research:['training'],providers:['mobility','fares'],forecast:['forecast'],mobility:['mobility','fares'],workspace:['workspace'],chat:['assistant']};
  const hasVerified=route.connections.some(edge=>observation(edge)?.state==='verified');
  const hasDown=route.connections.some(edge=>observation(edge)?.state==='down');
  return <div className="architecture-explorer">
    <div className="architecture-routes" role="group" aria-label="Architecture routes">
      {routeIds.map(id=><button type="button" key={id} aria-pressed={routeId===id} onClick={()=>choose(id)}>{routes[id].title}</button>)}
    </div>
    <div className="architecture-scene" ref={stage} data-paused={paused}>
      <div className="architecture-scene-title"><div><span>{route.layer}</span><h3>{route.title}</h3></div>
        <label className="architecture-camera"><Rotate3d size={16} aria-hidden="true"/> View angle
          <input type="range" min="10" max="72" value={angle} aria-label="3D view angle" onChange={e=>setAngle(Number(e.target.value))}/>
        </label>
      </div>
      <svg className="architecture-wiring" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={route.title+' directional connection map'}>
        <defs>{['design','verified','down','unknown'].map(state=><marker key={state} id={prefix+state} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M1 1 L7 4 L1 7" className={'architecture-tip '+state}/>
        </marker>)}</defs>
        {route.connections.map(edge=>{
          const info=observation(edge),state=info?.state??'design',d=path(edge);
          return <g key={edge.from+edge.to} aria-hidden="true">
            <path d={d} className={'architecture-wire '+state} markerEnd={`url(#${prefix+state})`}/>
            {state==='verified'&&<path d={d} className="architecture-pulse"/>}
          </g>;
        })}
        {route.stations.map(n=>{
          const {x,y}=position(n);
          return <g key={n.id} transform={`translate(${x} ${y})`} className="architecture-station" role="button" tabIndex={0}
            aria-label={'Inspect '+n.label} aria-pressed={active.id===n.id}
            onClick={()=>setSelected(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(n.id);}}}>
            <rect className="station-target" x="-72" y="-44" width="144" height="78" rx="12"/>
            <ellipse className="station-shadow" rx="35" ry="10" cy="6"/>
            <ArchitectureModel kind={n.glyph} angle={angle}/>
            <text textAnchor="middle" y="29">{n.label}</text>
          </g>;
        })}
      </svg>
      <div className="architecture-key">
        <span><i/>Design path</span>{hasVerified&&<span><i className="verified"/>Verified result</span>}
        {hasDown&&<span><i className="down"/>Unavailable</span>}
        {hasVerified&&<button type="button" aria-pressed={paused} aria-label="Pause flow animation" onClick={()=>setPaused(!paused)}>{paused?<Play size={13}/>:<Pause size={13}/>} {paused?'Resume flow':'Pause flow'}</button>}
      </div>
    </div>
    <p className="architecture-route-note">{route.description}</p>
    <div className="architecture-inspector" aria-live="polite">
      <div><h4>{active.label}</h4><p>{active.detail}</p>
        {routeId==='overview'&&drillDown[active.id]?.map(id=><button type="button" className="architecture-drilldown" key={id} onClick={()=>choose(id)}>Trace {routes[id].title} →</button>)}
      </div>
      <ul aria-label={'Connections for '+active.label}>{connections.map(edge=>{
        const incoming=edge.to===active.id;
        const other=route.stations.find(n=>n.id===(incoming?edge.from:edge.to))!;
        return <li key={edge.from+edge.to}>{incoming?<ArrowDownToLine size={14}/>:<ArrowUpFromLine size={14}/>}
          <span><b>{incoming?'From':'To'} {other.label}</b> · {edge.carries}</span></li>;
      })}</ul>
    </div>
    {(routeId==='overview'||routeId==='forecast')&&<p className="architecture-readings"><b>Forecast service</b> {reading.mode?modes[reading.mode]:reading.checked?'Status unknown':'Checking…'}{checked(reading.checked)}</p>}
    {routeId==='mobility'&&<div className="architecture-readings">{route.connections.filter(e=>e.signal).map(edge=>{
      const info=observation(edge);
      return <span key={edge.from}><b>{edge.signal}</b> {info?.label}{checked(info?.at)}</span>;
    })}</div>}
  </div>;
}
