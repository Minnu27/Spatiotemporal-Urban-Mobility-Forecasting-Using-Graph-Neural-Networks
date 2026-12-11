'use client';
import {useState} from 'react';
import research from '@/data/research.json';
import snapshot from '@/data/forward-evaluation.json';
import type {ForwardSnapshot} from '@/lib/research-evaluation';
import {forwardVerification,remainingForwardLimits} from '@/lib/forward-findings';
import {errorReduction} from '@/lib/forecast-evidence';
import {forwardNotebookLinks,forwardNotebookSource} from '@/lib/forward-notebook-source';

const repository='https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks';
const state=snapshot as ForwardSnapshot;
const horizons=[1,3,6,12,24];
const show=(value:number|null|undefined,digits=3)=>value==null?'Not measured':value.toFixed(digits);

export default function NotebookEvaluations({evidence=state,initialView}:{evidence?:ForwardSnapshot;initialView?:'random'|'forward'}){
 const run=evidence.status==='imported'?evidence.run:null;
 const [view,setView]=useState(initialView??(run?'forward':'random')),[horizon,setHorizon]=useState(1),[subset,setSubset]=useState('all');
 const rows=run?.metrics.filter(r=>r.split==='test'&&r.horizon===horizon&&r.subset===subset).sort((a,b)=>a.mae-b.mae)||[];
 const selected=rows.find(r=>r.model===run?.selectedGnn),control=rows.find(r=>r.model===run?.residualControl);
 const change=selected&&control?errorReduction(selected.mae,control.mae):null;
 return <section className="panel research-card notebook-evaluations" aria-labelledby="notebook-evaluations-heading">
  <div className="panel-heading"><div><h2 id="notebook-evaluations-heading">Follow-up validation</h2><p>Later-period experiment · separate from the paper’s original tables</p></div></div>
  <p className="research-copy">The random-month design was chosen to give training exposure to seasonal and holiday conditions across the year. That motivation does not guarantee holiday balance. A separate forward evaluation measures later months, including November and December, without training on those dates. One year cannot provide independent occurrences of each annual holiday in every split.</p>
  <div className="table-scroll"><table><caption>Each result stays attached to its own notebook and protocol</caption><thead><tr><th>Evidence</th><th>Published random-month study</th><th>Forward companion</th></tr></thead><tbody>
   <tr><th scope="row">Status</th><td>270 saved test rows imported</td><td>{run?'Completed result bundle imported':'Awaiting trained results'}</td></tr>
   <tr><th scope="row">Verification</th><td>Supplied notebook outputs</td><td>{run?forwardVerification(run)==='tables-only'?'Table hashes and values checked; checkpoint manifest not supplied':'Table hashes and checkpoint manifest checked':'Awaiting evidence'}</td></tr>
   <tr><th scope="row">Training</th><td>Jan, Mar, Apr, Jun, Jul, Aug, Oct, Dec</td><td>Jan–Aug 2025</td></tr>
   <tr><th scope="row">Validation / test</th><td>May, Nov / Feb, Sep 2025</td><td>Sep–Oct / Nov–Dec 2025</td></tr>
   <tr><th scope="row">Horizons</th><td>1 / 3 / 6 / 12 / 24h</td><td>1 / 3 / 6 / 12 / 24h</td></tr>
   <tr><th scope="row">Window boundary</th><td>One assigned calendar month</td><td>One contiguous split; first week is warm-up</td></tr>
   <tr><th scope="row">Residual model width</th><td>Graph 64 / no-graph 48</td><td>Both 64; graph parameters still differ</td></tr>
   <tr><th scope="row">Holiday coverage</th><td>Dedicated export not available</td><td>{run?'Calendar dates and scored holiday targets imported':'Computed when the companion runs'}</td></tr>
  </tbody></table></div>
  <div className="segmented notebook-tabs" role="group" aria-label="Notebook evaluation"><button aria-pressed={view==='random'} onClick={()=>setView('random')}>Random months · published</button><button aria-pressed={view==='forward'} onClick={()=>setView('forward')}>Forward companion</button></div>
  {view==='random'?<div className="notebook-view" aria-label="Random-month evaluation details"><h3>Published random-month evidence</h3>
    <p className="research-copy">The paper’s charts above use the original {research.experiment.models.length}-model benchmark with February and September test months. Its results support held-out-month generalization within 2025; prospective forecasting accuracy remains unvalidated. Its graph comparisons and limitations stay attached to this run.</p>
    <a className="text-link" href={`${repository}/blob/${research.notebook.commit}/${encodeURIComponent(research.notebook.path)}`} target="_blank" rel="noreferrer">Open published notebook</a>
   </div>:!run?<div className="notebook-view" aria-label="Forward evaluation details"><h3>Forward results are awaiting import</h3>
    <p className="research-copy">The forward training pipeline exports its own results. Its accuracy, holiday errors, uncertainty intervals and measured costs will appear here after a completed result bundle passes import validation. No random-month scores are substituted.</p>
    <div className="research-downloads"><a className="text-link" href={`${repository}/blob/main/docs/TWO_NOTEBOOKS.md`} target="_blank" rel="noreferrer">Training and GitHub integration guide</a></div>
   </div>:<div className="notebook-view" aria-label="Forward evaluation details"><h3>Forward holdout · November–December 2025</h3>
    <p className="research-copy">Run {run.runId} · {run.models.length} models · imported supplied results, without independent retraining. Validation-selected GNN: <b>{run.selectedGnn}</b>. This historical evaluation does not establish current-date application accuracy.</p>
    {run.runId===forwardNotebookSource.runId&&<>
      <div className="research-downloads">
        <a className="text-link" href={forwardNotebookLinks.colab} target="_blank" rel="noreferrer">Open chronological notebook in Colab</a>
        <a className="text-link" href={forwardNotebookLinks.notebook} target="_blank" rel="noreferrer">Read executed notebook</a>
        <a className="text-link" href={forwardNotebookLinks.archive}>Complete original notebook archive</a>
      </div>
      <p className="chart-note">The runnable copy preserves all {forwardNotebookSource.codeCells} code cells, execution counts, training logs and result tables. Large figures and interactive displays are preserved in the lossless archive of the complete {(forwardNotebookSource.original.bytes/1e6).toFixed(1)} MB supplied notebook.</p>
    </>}
    <p className="chart-note">{forwardVerification(run)==='tables-only'?'Tables-only evidence: the supplied table hashes and CSV/JSON values were checked. No checkpoint manifest or model-weight linkage was supplied.':'Table hashes and the supplied checkpoint manifest were checked; the retained checkpoint bytes were not independently retrained.'}</p>
    <div className="research-controls"><label>Forward horizon<select aria-label="Forward horizon" value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{horizons.map(h=><option key={h} value={h}>+{h}h</option>)}</select></label><label>Forward subset<select aria-label="Forward subset" value={subset} onChange={e=>setSubset(e.target.value)}><option value="all">All valid cells</option><option value="active">Active zones</option><option value="events">Event cells</option><option value="holiday">Holiday targets</option><option value="non_holiday">Non-holiday targets</option></select></label></div>
    <p className="research-copy forward-control">{selected&&control?`Selected GNN MAE ${show(selected.mae)}; seasonal residual MAE ${show(control.mae)}. ${change===null?'Relative change unavailable.':`${Math.abs(change).toFixed(2)}% ${change>=0?'lower':'higher'} GNN MAE in this view.`}`:'No scored targets are available for this subset and horizon.'}</p>
    <div className="table-scroll"><table><caption>Forward test errors · +{horizon}h · {subset} · lower is better</caption><thead><tr><th>Model</th><th>Scored cells</th><th>MAE</th><th>RMSE</th><th>WMAPE</th></tr></thead><tbody>{rows.map(row=><tr key={row.model}><th scope="row">{row.model}</th><td>{row.cells.toLocaleString('en-US')}</td><td>{show(row.mae)}</td><td>{show(row.rmse)}</td><td>{(row.wmape*100).toFixed(2)}%</td></tr>)}</tbody></table></div>
    <h3>Holiday coverage · +{horizon}h</h3><p className="research-copy">Calendar dates are counted separately from eligible targets. Excluded gap/DST cells are removed from scored-cell counts. The calendar follows the model's US holiday flags, including observed dates; it does not cover all NYC events.</p>
    <div className="table-scroll"><table><thead><tr><th>Split</th><th>Calendar holiday dates</th><th>Eligible holiday target hours</th><th>Scored holiday cells</th><th>Scored non-holiday cells</th></tr></thead><tbody>{run.coverage.filter(c=>c.horizon===horizon).map(c=><tr key={c.split}><th scope="row">{c.split}</th><td>{c.holidayDays}</td><td>{c.eligibleHolidayTargets}</td><td>{c.eligibleHolidayCells.toLocaleString('en-US')}</td><td>{c.eligibleRegularCells.toLocaleString('en-US')}</td></tr>)}</tbody></table></div>
    <details className="research-details"><summary>Dates in the holiday calendar</summary><div className="table-scroll"><table><thead><tr><th>Date</th><th>Holiday</th><th>Split</th></tr></thead><tbody>{run.holidays.map(d=><tr key={d.date}><td>{d.date}</td><td>{d.name}</td><td>{d.split}</td></tr>)}</tbody></table></div></details>
    <h3>Paired uncertainty and measured cost</h3>{run.uncertainty.filter(u=>u.horizon===horizon).map(u=><p className="research-copy" key={u.horizon}>All-cell MAE reduction versus the residual control: 95% paired seven-day block interval [{show(u.maeReductionLower)}, {show(u.maeReductionUpper)}]. An interval spanning zero does not establish a consistently positive graph gain. The interval describes this one historical test period.</p>)}
    <div className="table-scroll"><table><thead><tr><th>Model</th><th>Parameters</th><th>Fit seconds</th><th>CPU median / p95 ms</th></tr></thead><tbody>{run.efficiency.filter(c=>[run.selectedGnn,run.residualControl,'LightGBM + spatial lags','GRU (no graph)'].includes(c.model)).map(c=><tr key={c.model}><th scope="row">{c.model}</th><td>{c.parameters?.toLocaleString('en-US')??'Not comparable'}</td><td>{show(c.fit_seconds,1)}</td><td>{show(c.cpu_median_ms)} / {show(c.cpu_p95_ms)}</td></tr>)}</tbody></table></div>
    <p className="research-copy">Timings use warm CPU calls over all five horizons at batch size one and two threads. They exclude feature construction, model loading and network latency. Training devices may differ; consult the export. Equal residual width does not imply equal parameter count.</p>
    <p className="research-copy">Measured graph preparation: {show(run.graphConstruction.seconds,1)} seconds. Scope: {run.graphConstruction.scope}</p>
    <details className="research-details"><summary>Forward graph audits and remaining limitations</summary><div className="table-scroll"><table><thead><tr><th>Graph</th><th>Nodes</th><th>Edges</th><th>Components</th><th>Isolated zone IDs</th></tr></thead><tbody>{run.graphs.map(g=><tr key={g.graph}><th scope="row">{g.graph}</th><td>{g.nodes}</td><td>{g.edges}</td><td>{g.components}</td><td>{g.isolated_zones||'None'}</td></tr>)}</tbody></table></div><ul>{remainingForwardLimits(run).map(text=><li key={text}>{text}</li>)}</ul></details>
    <a className="text-link" href="/research/forward-2025.json" download>Download the imported forward evidence</a>
   </div>}
  <p className="chart-note">The two protocols use different test dates and residual configurations. Their numerical differences are not a controlled before/after improvement. Importing research evidence never averages model outputs or changes the deployed forecast model.</p>
 </section>;
}
