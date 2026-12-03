'use client';

import { useState } from 'react';
import { Clock3, Network, Layers3 } from 'lucide-react';
import research from '@/data/research.json';

const stages = [
  { label: 'History', icon: Clock3, metric: research.deployment.inputHours+' hours', text: 'The dashboard builds an estimated pickup history from a weekly reference profile and aligns it with recent weather.' },
  { label: 'Graph', icon: Network, metric: research.dataset.geographicZones+' zones', text: 'Origin–destination flows and correlated demand connect zones. The residual model learns corrections to typical hourly pickups.' },
  { label: 'Output', icon: Layers3, metric: research.deployment.horizons.length+' horizons', text: 'The bundled ONNX model estimates zone pickups at '+research.deployment.horizons.join(', ')+' hours ahead. Current pickup counts are estimated from historical inputs.' }
];

export default function ModelCutaway() {
  const [active,setActive]=useState(1);
  return <section className="cutaway" aria-labelledby="cutaway-heading">
    <h3 id="cutaway-heading">Inside the forecast</h3>
    <div className="cutaway-body">
      <div className="cutaway-model" aria-hidden="true">
        {stages.map(({label,icon:Icon},i)=><div key={label} className={'cutaway-layer layer-'+i} data-active={active===i}>
          <Icon size={28}/><span>{label}</span>
        </div>)}
      </div>
      <div className="cutaway-description" aria-live="polite"><strong>{stages[active].metric}</strong><p>{stages[active].text}</p></div>
    </div>
    <div className="cutaway-controls" role="group" aria-label="Explore model stages">{stages.map(({label},i)=>
      <button type="button" key={label} aria-pressed={active===i} onClick={()=>setActive(i)}>{label}</button>)}</div>
  </section>;
}
