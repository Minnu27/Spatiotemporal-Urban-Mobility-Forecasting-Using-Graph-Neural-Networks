'use client';
import {useEffect,useState} from 'react';
import type {Forecast} from '@/lib/types';
import {forecastEvidence,forecastTitles} from '@/lib/forecast-evidence';

const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});

export default function ForecastStatus(){
  const [forecast,setForecast]=useState<Forecast|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setFailed(false);setForecast(null);
    void (async()=>{
      try{
        const response=await fetch('/api/forecast',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        const data=await response.json();
        if(!response.ok||!data||typeof data!=='object'||!Object.hasOwn(forecastTitles,data.mode)||!Array.isArray(data.rows))throw Error('Invalid forecast response');
        if(!controller.signal.aborted)setForecast(data);
      }catch{if(!controller.signal.aborted)setFailed(true);}
    })();
    return ()=>controller.abort();
  },[retry]);
  const origin=forecast?.issuedAt&&Number.isFinite(Date.parse(forecast.issuedAt))?clock.format(new Date(forecast.issuedAt)):null;
  return <section className="evidence-strip" aria-labelledby="demand-status-heading">
    <div><span className="evidence-label">APPLICATION STATUS</span><h2 id="demand-status-heading">What the website is estimating</h2>
      <p className="evidence-mode" role="status">{forecast?forecastTitles[forecast.mode]:failed?'Demand status could not be checked':'Checking demand source…'}</p>
      <p>{forecast?forecastEvidence(forecast.mode).qualification:failed?'The current estimate is unavailable. The historical benchmark remains available in Research.':'Historical benchmark accuracy and current-date estimate accuracy are separate questions.'}</p>
      {forecast?.model&&<p>Serving model: <b>{forecast.model}</b>{origin?` · Model origin: ${origin}`:''}</p>}
      {forecast?.mode==='unavailable'&&forecast.message&&<p>{forecast.message}</p>}
      {(failed||forecast?.mode==='unavailable')&&<button className="text-link" type="button" onClick={()=>setRetry(v=>v+1)}>Retry demand status</button>}
    </div>
    <div><span className="evidence-label">ACCURACY EVIDENCE</span><h3>Historical scores do not measure today’s accuracy</h3>
      <p>Research shows saved results from randomly assigned 2025 months. They do not establish performance on future dates, current pickup observations, taxi fares or disruption exposure.</p>
    </div>
  </section>;
}
