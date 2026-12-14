'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download, Play, Pause, RefreshCw, TrendingUp } from 'lucide-react';
import zones from '@/data/zones.json';
import geometry from '@/data/geography.json';
import results from '@/data/random-months-results.json';
import { demandTotals, demandZones, nyDate, type DemandDay, type DemandZone } from '@/lib/demand-types';
import Chat from './chat';

const number = (n: number) => Math.round(n).toLocaleString('en-US');
const percent = (n: number | null) => n === null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
export default function DemandDashboard() {
  const [view, setView] = useState('Forecast'), [date, setDate] = useState(''), [selected, setSelected] = useState(161);
  const [day, setDay] = useState<DemandDay | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [hour, setHour] = useState(0), [playing, setPlaying] = useState(false);
  const active = useRef<AbortController | null>(null);
  async function run(value: string) {
    active.current?.abort(); const controller = new AbortController(); active.current = controller;
    setBusy(true); setError(''); setPlaying(false);
    try {
      const response = await fetch(`/api/demand?date=${encodeURIComponent(value)}`, { signal: controller.signal, cache: 'no-store' });
      const payload = await response.json(); if (!response.ok) throw Error(payload.error || 'Demand forecast unavailable.');
      if (!controller.signal.aborted) { setDay(payload); setHour(0); }
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Demand forecast unavailable.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  useEffect(() => { const value = nyDate(); setDate(value); void run(value); return () => active.current?.abort(); }, []);
  useEffect(() => { if (!playing) return; const timer = setInterval(() => setHour(h => (h+1)%24), 1000); return () => clearInterval(timer); }, [playing]);
  const totals = useMemo(() => day ? demandTotals(day) : null, [day]);
  const rows = useMemo(() => day ? demandZones(day, zones) : [], [day]);
  const selectedRow = rows.find(row => row.id === selected), column = day?.zoneIds.indexOf(selected) ?? -1;
  const top = [...rows].sort((a,b) => b.forecast-a.forecast).slice(0,10);
  const eligible = rows.filter(row => row.typical >= 100 && row.change !== null);
  const rise = [...eligible].sort((a,b) => b.change!-a.change!).slice(0,10), fall = [...eligible].sort((a,b) => a.change!-b.change!).slice(0,10);
  const today = nyDate(), min = new Date(Date.parse(today+'T12:00:00Z')-60*86_400_000).toISOString().slice(0,10), max = new Date(Date.parse(today+'T12:00:00Z')+14*86_400_000).toISOString().slice(0,10);
  function download() {
    if (!day) return;
    const csv = ['date,hour,LocationID,zone,borough,forecast_pickups,normal_pickups', ...day.predictions.flatMap((row,h) => row.map((n,j) => {
      const zone = zones.find(zone => zone.id === day.zoneIds[j])!;
      return [day.date,hourLabel(h),zone.id,JSON.stringify(zone.name),JSON.stringify(zone.borough),n,day.typical[h][j]].join(',');
    }))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const link = document.createElement('a'); link.href = url; link.download = `nyc-demand-${day.date}.csv`; link.click(); URL.revokeObjectURL(url);
  }
  const examples = ['How many pickups are forecast citywide for this date?', 'Which zones are busier than normal?', 'What is the forecast for JFK Airport?', 'Which model does the dashboard use and how accurate is it?', 'What does WMAPE mean?'];
  return <section className="demand-dashboard" aria-labelledby="demand-heading">
    <div className="demand-title"><div><span className="eyebrow">RANDOM-MONTH EXPERIMENT · NYC YELLOW TAXIS</span><h1 id="demand-heading">NYC Taxi Demand Forecasting Dashboard</h1><p>Spatiotemporal forecasting with Graph Neural Networks · Pace University</p></div><TrendingUp size={36}/></div>
    <div className="demand-tabs" role="tablist" aria-label="Demand dashboard">{['Forecast','Ask the assistant','About the model'].map(name => <button role="tab" id={`demand-tab-${name.replaceAll(' ','-')}`} aria-controls="demand-tabpanel" aria-selected={view===name} tabIndex={view===name?0:-1} key={name} onClick={() => setView(name)} onKeyDown={event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); const tabs=['Forecast','Ask the assistant','About the model']; const next=tabs[(tabs.indexOf(name)+(event.key==='ArrowRight'?1:2))%3]; setView(next); document.getElementById(`demand-tab-${next.replaceAll(' ','-')}`)?.focus(); }
    }}>{name}</button>)}</div>
    <div id="demand-tabpanel" role="tabpanel" aria-labelledby={`demand-tab-${view.replaceAll(' ','-')}`}>
    {view==='Forecast' && <>
      <form className="panel demand-controls" onSubmit={event => { event.preventDefault(); void run(date); }}>
        <label>Date (New York)<input type="date" required value={date} min={min} max={max} onChange={event => setDate(event.target.value)}/></label>
        <label>Zone to inspect<select value={selected} onChange={event => setSelected(+event.target.value)}>{[...zones].sort((a,b)=>a.name.localeCompare(b.name)).map(zone => <option value={zone.id} key={zone.id}>{zone.name} ({zone.borough})</option>)}</select></label>
        <button className="button primary" disabled={busy||!date}><RefreshCw size={16} className={busy?'rotating':''}/>{busy?'Predicting demand…':'Run forecast'}</button>
      </form>
      {error && <p className="error-banner" role="alert">{error}</p>}
      {busy && <p role="status" className="demand-loading">Running the trained model for 24 hours across all 263 taxi zones…</p>}
      {!day && !busy && !error && <p role="status">Preparing demand forecast…</p>}
      {day && totals && <div aria-busy={busy}>
        {date!==day.date && <p className="notice">Showing the completed forecast for {day.date}. Run forecast to apply {date}.</p>}
        <div className="demand-result-heading"><div><h2>Forecast for {new Date(day.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',year:'numeric',month:'long',day:'numeric'})}</h2><p>{day.model} · Current-date demand estimate</p></div><button className="button secondary" onClick={download}><Download size={15}/>Download forecasts</button></div>
        <div className="demand-stats">{[['CITYWIDE PICKUPS',number(totals.total),'Predicted across the full day'],['NORMAL DAY',number(totals.normal),'Reference pattern for this weekday'],['VS NORMAL',percent(totals.change),'Model estimate versus normal demand'],['PEAK HOUR',hourLabel(totals.peakHour),`${number(totals.forecast[totals.peakHour])} predicted pickups`]].map(([label,value,detail]) => <section className="stat-card" key={label}><span>{label}</span><strong>{value}</strong><p>{detail}</p></section>)}</div>
        <p className="demand-weather">{day.summary.split('\n').filter(line => /Weather:|Holiday:|Normal pattern from:/i.test(line.replaceAll('*',''))).map(line => <span key={line}>{line.replaceAll('*','').replace(/^- /,'')}</span>)}</p>
        <div className="demand-pair"><DemandChart title="Citywide pickups per hour" forecast={totals.forecast} typical={totals.typical} color="#c33750"/>
          <DemandChart title={selectedRow?`${selectedRow.name} (${selectedRow.borough})`:'Selected taxi zone'} forecast={column>=0?day.predictions.map(row=>row[column]):[]} typical={column>=0?day.typical.map(row=>row[column]):[]} color="#356cb8"/></div>
        <div className="demand-animation"><button className="button secondary" aria-label={playing?'Pause map animation':'Play map animation'} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?'Pause':'Play'}</button><label>Forecast hour <b>{hourLabel(hour)}</b><input aria-label="Forecast map hour" type="range" min="0" max="23" value={hour} onChange={event=>{setPlaying(false);setHour(+event.target.value);}}/></label></div>
        <div className="demand-pair"><DemandMap title={`Forecast pickups by zone · ${hourLabel(hour)}`} day={day} rows={rows} selected={selected} onSelect={setSelected} hour={hour}/><DemandMap title="Forecast vs a normal day (%)" day={day} rows={rows} selected={selected} onSelect={setSelected} deviation/></div>
        <h2 className="demand-table-heading">Busiest zones · biggest increases · biggest decreases</h2><p>Daily totals compared with a normal day. Increase and decrease rankings include zones with at least 100 normal pickups.</p>
        <div className="demand-tables"><DemandTable title="Busiest zones" rows={top} onSelect={setSelected}/><DemandTable title="Biggest increases" rows={rise} onSelect={setSelected}/><DemandTable title="Biggest decreases" rows={fall} onSelect={setSelected}/></div>
        <p className="chart-note">{day.qualification}</p>
      </div>}
    </>}
    {view==='Ask the assistant' && <Chat forecastDate={day?.date || date} examples={examples}/>}
    {view==='About the model' && <DemandAbout/>}
    </div>
  </section>;
}

function DemandChart({title,forecast,typical,color}:{title:string;forecast:number[];typical:number[];color:string}) {
  const max = Math.max(...forecast,...typical,1), W=620,H=270;
  const points = (values:number[]) => values.map((n,i)=>`${55+i/23*540},${220-n/max*175}`).join(' ');
  return <section className="panel demand-chart"><h3>{title}</h3><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, forecast versus normal day, 24 hourly values`}>
    {[0,.25,.5,.75,1].map(r=><g key={r}><line x1="55" x2="595" y1={220-r*175} y2={220-r*175} stroke="#dce6e0"/><text x="48" y={224-r*175} textAnchor="end">{number(r*max)}</text></g>)}
    {[0,6,12,18,23].map(h=><text key={h} x={55+h/23*540} y="245" textAnchor="middle">{hourLabel(h)}</text>)}
    <polyline points={points(typical)} fill="none" stroke="#87958c" strokeDasharray="7 5" strokeWidth="2"/>
    <polyline points={points(forecast)} fill="none" stroke={color} strokeWidth="2.8"/>
    {forecast.map((n,i)=><circle key={i} cx={55+i/23*540} cy={220-n/max*175} r="3" fill={color}><title>{`${hourLabel(i)}: forecast ${number(n)}, normal ${number(typical[i] || 0)} pickups`}</title></circle>)}
  </svg><div className="demand-chart-legend"><span><i style={{background:color}}/>Forecast</span><span><i style={{background:'#87958c'}}/>Normal day</span><small>Pickups per hour · New York local time</small></div>
  <details><summary>Hourly values</summary><div className="table-scroll"><table><thead><tr><th>Hour</th><th>Forecast</th><th>Normal day</th></tr></thead><tbody>{forecast.map((n,h)=><tr key={h}><td>{hourLabel(h)}</td><td>{number(n)}</td><td>{number(typical[h]||0)}</td></tr>)}</tbody></table></div></details></section>;
}

function DemandMap({title,day,rows,selected,onSelect,hour=0,deviation=false}:{title:string;day:DemandDay;rows:DemandZone[];selected:number;onSelect:(id:number)=>void;hour?:number;deviation?:boolean}) {
  const gradient=useId(); const [hover,setHover]=useState<number|null>(null), [borough,setBorough]=useState('All boroughs');
  const sorted=[...day.predictions.flat()].sort((a,b)=>a-b),max=Math.max(sorted[Math.floor(sorted.length*.99)],1);
  const value = (id:number) => deviation ? rows.find(row=>row.id===id)?.change??null : day.predictions[hour][day.zoneIds.indexOf(id)];
  const color=(id:number) => { const row=rows.find(row=>row.id===id),n=value(id); if(n===null || (deviation && (!row || row.typical<50)))return '#e0e5e1';
    if(deviation) {const ratio=Math.min(1,Math.abs(n)/30);return n>=0?`hsl(5 65% ${94-ratio*48}%)`:`hsl(211 65% ${94-ratio*48}%)`;}
    return `hsl(${47-Math.min(1,n/max)*43} 83% ${89-Math.min(1,n/max)*48}%)`; };
  const info=rows.find(row=>row.id===(hover??selected));
  return <section className="panel demand-map"><div className="demand-map-title"><h3>{title}</h3><label><span className="sr-only">Filter {deviation?'deviation':'forecast'} map by borough</span><select value={borough} onChange={event=>setBorough(event.target.value)}>{['All boroughs','Manhattan','Brooklyn','Queens','Bronx','Staten Island','EWR'].map(b=><option key={b}>{b}</option>)}</select></label></div>
    <svg viewBox="0 0 700 570" role="group" aria-label={title}>
      <defs><linearGradient id={gradient}><stop stopColor={deviation?'#2867af':'#fff4c9'}/><stop offset={deviation?'.5':'1'} stopColor={deviation?'#f6f3ef':'#be3426'}/>{deviation&&<stop offset="1" stopColor="#c63f35"/>}</linearGradient></defs>
      <rect width="700" height="570" fill="#edf4f0"/>
      {geometry.map(g=>{const zone=zones.find(zone=>zone.id===g.id)!;const dim=borough!=='All boroughs'&&zone.borough!==borough;
        const d=g.rings.map(r=>'M'+r.map(([lon,lat])=>`${(lon+74.26)/.57*700},${(40.94-lat)/.46*570}`).join('L')+'Z').join(' ');
        return <path key={g.id} d={d} role="button" tabIndex={dim?-1:0} aria-pressed={selected===g.id} aria-label={`${zone.name}, ${zone.borough}, ${deviation?percent(value(g.id)):number(value(g.id)??0)+' predicted pickups'}`} onClick={()=>onSelect(g.id)} onFocus={()=>setHover(g.id)} onBlur={()=>setHover(null)} onMouseEnter={()=>setHover(g.id)} onMouseLeave={()=>setHover(null)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(g.id);}}} fill={dim?'#dce6df':color(g.id)} stroke={selected===g.id?'#132f27':'#fff'} strokeWidth={selected===g.id?2:0.5}><title>{`${zone.name} · ${deviation?percent(value(g.id)):number(value(g.id)??0)+' pickups'}`}</title></path>;
      })}
      <rect x="200" y="540" width="300" height="10" fill={`url(#${gradient})`}/><text x="200" y="565">{deviation?'−30%':0}</text><text x="500" y="565" textAnchor="end">{deviation?'+30%':number(max)}</text>
    </svg>
    <p className="demand-map-info" aria-live="polite">{info&&<><b>{info.name}</b> · {info.borough} · {deviation?`${percent(info.change)} vs normal · ${number(info.forecast)} daily pickups`:`${number(value(info.id)??0)} predicted at ${hourLabel(hour)}`}</>}</p>
    <small>{deviation?'Red = busier than normal · blue = quieter · normal totals below 50 are hidden.':'Play through the day or select an hour. Click a zone to inspect its hourly forecast.'} NYC TLC boundaries · schematic projection.</small>
  </section>;
}

function DemandTable({title,rows,onSelect}:{title:string;rows:DemandZone[];onSelect:(id:number)=>void}) {
  return <section className="panel demand-table"><h3>{title}</h3><div className="table-scroll"><table><thead><tr><th>Zone / borough</th><th>Forecast</th><th>Normal</th><th>Change</th><th>Peak</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><button onClick={()=>onSelect(row.id)}>{row.name}</button><small>{row.borough}</small></td><td>{number(row.forecast)}</td><td>{number(row.typical)}</td><td>{percent(row.change)}</td><td>{hourLabel(row.peakHour)}</td></tr>)}</tbody></table></div></section>;
}

export function DemandAbout() {
  const models=[...new Set(results.rows.filter(row=>row.subset==='all').map(row=>row.model))].filter(name=>[results.selectedModel,'GRU (no graph)','LightGBM + spatial lags','LightGBM (no spatial features)'].includes(name)||name.startsWith('Historical')||name.startsWith('Weekly moving'));
  return <section className="panel demand-about"><h2>About the model</h2><p>This system forecasts hourly yellow-taxi pickups for all 263 NYC taxi zones. The graph connects related zones so demand in one area informs forecasts for others.</p><p><b>Selected model:</b> {results.selectedModel}, selected using November 2025 validation data.</p><p><b>Training:</b> Jan, Mar, Apr, May, Jun, Jul, Aug, Oct, Dec 2025. <b>Validation:</b> November. <b>Test:</b> February and September. Random whole-month split, seed 42.</p><h3>Held-out-month accuracy</h3><p>Mean absolute error, pickups per zone-hour. Saved outputs from the supplied trained notebook.</p><div className="table-scroll"><table><thead><tr><th>Model</th>{results.horizons.map(h=><th key={h}>MAE {h}h</th>)}</tr></thead><tbody>{models.map(model=><tr key={model}><th scope="row">{model}</th>{results.horizons.map(h=><td key={h}>{results.rows.find(row=>row.model===model&&row.subset==='all'&&row.horizon===h)?.mae.toFixed(3)}</td>)}</tr>)}</tbody></table></div><h3>Limitations</h3><ul>{results.limitations.map(text=><li key={text}>{text}</li>)}<li>Yellow taxis only. Special events are not known to the model.</li></ul><p>The distance + OD residual model has the lowest all-zone test MAE at the three reported horizons; validation selects OD + correlation for this dashboard. These are different comparisons.</p><a className="text-link" href={`https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks/blob/main/${results.path}`} target="_blank" rel="noreferrer">Open the trained random-month notebook</a></section>;
}
