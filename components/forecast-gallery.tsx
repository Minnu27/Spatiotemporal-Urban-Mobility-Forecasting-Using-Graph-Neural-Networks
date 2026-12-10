'use client';

import { useState, type CSSProperties } from 'react';
import { ArrowUpRight, Layers3 } from 'lucide-react';
import research from '@/data/research.json';
import {errorReduction} from '@/lib/forecast-evidence';

export default function ForecastGallery({ openResearch }: { openResearch: () => void }) {
  const [model, setModel] = useState(research.results.selectedGnn);
  const [horizon, setHorizon] = useState(1);
  const results = research.results.rows
    .filter(row => row.model === model && row.subset === 'all')
    .sort((left, right) => left.horizon - right.horizon);
  const peak = Math.max(...results.map(row => row.mae));
  const selected = results.find(row => row.horizon === horizon)!;
  const reference=research.results.rows.find(row=>row.model===research.graphContribution.control&&row.subset==='all'&&row.horizon===horizon)!;
  const reduction=errorReduction(selected.mae,reference.mae);

  return <section className="forecast-gallery" aria-labelledby="gallery-heading">
    <div className="gallery-intro">
      <Layers3 size={27} aria-hidden="true"/>
      <h2 id="gallery-heading">Forecast horizons</h2>
      <p>Saved historical error across NYC taxi zones at 1–24 hours. Randomly assigned 2025 months include training dates later than test dates; these scores do not establish future-demand accuracy.</p>
      <label>Compare a model
        <select value={model} onChange={event => setModel(event.target.value)}>
          {research.experiment.models.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <button className="gallery-link" onClick={openResearch}>Explore the full benchmark <ArrowUpRight size={16}/></button>
    </div>
    <div className="gallery-display">
      <div className="gallery-reading" aria-live="polite"><span>+{horizon}h forecast error</span><strong>{selected.mae.toFixed(3)}</strong><small>pickups per zone-hour</small></div>
      <p className="gallery-comparison" aria-live="polite">Seasonal residual MAE: {reference.mae.toFixed(3)}. {reduction===null?'Relative change unavailable.':`This model has ${Math.abs(reduction).toFixed(2)}% ${reduction>=0?'lower':'higher'} MAE at +${horizon}h.`} Model capacity also differs between the published graph and residual control.</p>
      <div className="gallery-plot" role="group" aria-label="Inspect forecast horizon">
        {results.map(row => <button key={row.horizon} aria-pressed={row.horizon === horizon}
          aria-label={`Inspect +${row.horizon}h, MAE ${row.mae.toFixed(3)}`}
          style={{ '--height': `${100 * row.mae / peak}%` } as CSSProperties}
          onClick={() => setHorizon(row.horizon)}>
          <i className="gallery-tower" aria-hidden="true"/><span>+{row.horizon}h</span>
        </button>)}
      </div>
      <small className="gallery-scale">Tower heights share a scale within the selected model. Lower error is better.</small>
    </div>
  </section>;
}
