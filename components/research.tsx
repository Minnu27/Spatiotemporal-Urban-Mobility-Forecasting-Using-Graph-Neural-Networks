'use client';
import type { FeedStatus } from '@/lib/types';
import SystemArchitecture from './system-architecture';
import {DemandAbout} from './demand-dashboard';
import ExperimentCalendar from './experiment-calendar';
import {useState} from 'react';
import {Download,ExternalLink,GitBranch} from 'lucide-react';
import research from '@/data/research.json';
import archive from '@/data/research-archive.json';
import ForecastStatus from './forecast-status';
import NotebookEvaluations from './notebook-evaluations';
import ComparativeFindings from './comparative-findings';
import {PaperOverview, PaperMethodology, ProjectConnections, PaperComputationalCost, PaperConclusion, PaperReferences} from './research-paper';
import paper from '@/data/research-paper.json';
import forwardSnapshot from '@/data/forward-evaluation.json';
import {errorReduction} from '@/lib/forecast-evidence';
const repository='https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks';
const notebookUrl=`${repository}/blob/${research.notebook.commit}/${encodeURIComponent(research.notebook.path)}`;
const originalUrl=`${repository}/blob/${research.notebook.commit}/${research.notebook.archivePath}`;
type Metric='mae'|'rmse'|'wmape';
const format=(value:number,metric:Metric)=>metric==='wmape'?`${(value*100).toFixed(1)}%`:value.toFixed(3);
export default function Research({feeds,feedsFailed}:{feeds:FeedStatus[];feedsFailed:boolean}){
 const [horizon,setHorizon]=useState(1),[subset,setSubset]=useState('all'),[metric,setMetric]=useState<Metric>('mae'),[allModels,setAllModels]=useState(false),[archiveHorizon,setArchiveHorizon]=useState(1);
 const [focusModel,setFocusModel]=useState(research.results.selectedGnn);
 const rows=research.results.rows.filter(row=>row.horizon===horizon&&row.subset===subset).sort((a,b)=>a[metric]-b[metric]);
 const referenceModels=new Set([research.results.selectedGnn,'Residual Graph (distance + OD)',research.results.selectedBaseline,'LightGBM + spatial lags','GRU (no graph)','Graph WaveNet (adaptive only)',rows[0]?.model]);
 const chart=allModels?rows:rows.filter(row=>referenceModels.has(row.model));
 const maximum=Math.max(...chart.map(row=>row[metric]),1e-9);
 const selected=rows.find(row=>row.model===research.results.selectedGnn)!;
 const control=rows.find(row=>row.model===research.graphContribution.control)!;
 const relativeChange=errorReduction(selected[metric],control[metric]);
 const archived=archive.rows.filter(row=>row.horizon===archiveHorizon).sort((a,b)=>a.mae-b.mae);
 function download(){const url=URL.createObjectURL(new Blob([JSON.stringify({randomMonth:research,forward:forwardSnapshot,archive},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='urbanflow-research-snapshot.json';link.click();URL.revokeObjectURL(url);}
 return <div className="research-content">
 <DemandAbout/>
 <h2 className="research-table-title">Published research paper · earlier five-horizon study</h2>
 <PaperOverview/>
 <div className="research-facts">{[
  ['Cleaned matrix total',`${(research.dataset.reportedCleanedMatrixTotal/1e6).toFixed(2)}M`,'Reported sum after gap/DST processing'],
  ['Geographic scope',String(research.dataset.geographicZones),'2025 NYC taxi zones, including EWR'],
  ['Selected model input',`${research.experiment.selectedModelInputHours} hours`,'Residual model history · base window is 12h'],
  ['Evaluated horizons',research.experiment.evaluationHorizons.map(h=>`${h}h`).join(' / '),'Held-out-month benchmark, not live accuracy']
 ].map(([label,value,detail])=><section key={label} className="stat-card"><span>{label}</span><strong>{value}</strong><p>{detail}</p></section>)}</div>
 <PaperMethodology/>
 <section className="panel research-card"><div className="panel-heading"><div><h2>Experiment design</h2><p>All twelve months assigned once · split seed {research.experiment.splitSeed}</p></div></div>
 <ExperimentCalendar/>
 <p className="research-copy">{research.experiment.monthBoundaryRule} Training uses eight months, validation two, and test February/September. Later months appear in training, so this measures held-out-month generalization within 2025, rather than forward-only deployment performance.</p>
 <div className="research-grid"><div><h3>Inputs and evaluation</h3><p className="research-copy">The base GRU/GCN window is {research.experiment.inputHours} hours. The selected residual architecture declares {research.experiment.selectedModelInputHours} hours for daily and weekly anchors. Both use {research.experiment.contextFeatures.length} calendar/weather features.</p><ul>{research.experiment.subsets.map(item=><li key={item}>{item}</li>)}</ul><p className="research-copy">MAE and RMSE use pickup counts per zone-hour. WMAPE is total absolute error divided by target demand, with a small denominator floor in the notebook.</p></div><div><h3>Selection and robustness</h3><p className="research-copy">{research.experiment.selection}</p><p className="research-copy">Best baseline reported by validation: {research.results.selectedBaseline}.</p><p className="research-copy">{research.experiment.robustnessMessage} Saved outputs are evidence of this supplied run, not an independent reproduction.</p></div></div>
 <h3>How the residual model works</h3><p className="research-copy">It learns a correction to training hour-of-week demand profiles, using recent deviations, daily/weekly anchors, graph neighbors, quantile-bucket weather embeddings and attention over feature tokens. The notebook adapts ideas from <a className="text-link" href="https://www.uber.com/us/en/blog/deepeta-how-uber-predicts-arrival-times/" target="_blank" rel="noreferrer">Uber’s DeepETA article</a> to hourly pickup counts. It is a demand experiment, with a different target and serving system from Uber’s ETA model.</p>
 <details className="research-details"><summary>Calendar and weather features ({research.experiment.contextFeatures.length})</summary><div className="research-feature-list">{research.experiment.contextFeatures.map(feature=><code key={feature}>{feature}</code>)}</div></details></section>
 <section className="panel research-card"><div className="panel-heading"><div><h2>Graph diagnostics</h2><p>Saved graph-construction output from the published benchmark</p></div><GitBranch size={20}/></div><div className="table-scroll"><table><thead><tr><th>Graph</th><th>Edges</th><th>Mean degree</th><th>Isolated</th><th>Mean edge miles</th><th>Construction</th></tr></thead><tbody>{research.graphs.map((graph,index)=><tr key={graph.name}><td>{graph.name}</td><td>{graph.edges.toLocaleString()}</td><td>{graph.meanDegree}</td><td>{graph.isolated}</td><td>{paper.graphDistancesMiles[index].toFixed(2)}</td><td>{graph.construction}<br/>{graph.fit}</td></tr>)}</tbody></table></div><p className="chart-note">Graph edges represent modeled relationships, not necessarily drivable roads. OD and residual-correlation graphs use the assigned training months.</p><figure className="paper-figure"><img src="/research/spatial-graphs.webp" width={1576} height={1590} loading="lazy" alt="Paper Figure 3: contiguity, distance, OD flow and correlation connections across NYC taxi zones."/><figcaption>Figure 3 · Four spatial graph constructions; report, page 4.</figcaption></figure></section>
 <SystemArchitecture feeds={feeds} feedsFailed={feedsFailed}/>
 <ProjectConnections/>
 <section className="panel research-card" aria-labelledby="paper-results"><div className="panel-heading"><div><h2 id="paper-results">Model comparison</h2><p>Published random-month benchmark · lower is better</p></div><div className="segmented" role="group" aria-label="Research evaluation horizon">{research.experiment.evaluationHorizons.map(h=><button key={h} aria-pressed={horizon===h} className={horizon===h?'active':''} onClick={()=>setHorizon(h)}>+{h}h</button>)}</div></div>
 <div className="research-controls"><label>Evaluation subset<select aria-label="Evaluation subset" value={subset} onChange={e=>setSubset(e.target.value)}><option value="all">All valid zone-hours</option><option value="active">Active zones</option><option value="events">Event cells</option></select></label><label>Error metric<select aria-label="Error metric" value={metric} onChange={e=>setMetric(e.target.value as Metric)}><option value="mae">MAE · pickups per zone-hour</option><option value="rmse">RMSE · pickups per zone-hour</option><option value="wmape">WMAPE · percent</option></select></label><label className="workspace-check"><input type="checkbox" checked={allModels} onChange={e=>setAllModels(e.target.checked)}/>Show all {rows.length} models</label></div>
 <div className="research-selection"><span>Validation-selected GNN</span><b>{research.results.selectedGnn}</b><p>+{horizon}h {metric.toUpperCase()}: {format(selected[metric],metric)} · {subset==='all'?'all valid zone-hours':subset==='active'?'active zones':'event cells'}</p><p className="control-comparison">Seasonal residual {metric.toUpperCase()}: {format(control[metric],metric)}. {relativeChange===null?'Relative change unavailable.':`Selected GNN error is ${Math.abs(relativeChange).toFixed(2)}% ${relativeChange>=0?'lower':'higher'} in this view.`}</p><p>Lowest test {metric.toUpperCase()} in this view: <b>{rows[0].model}</b> ({format(rows[0][metric],metric)}). Validation selection and test ranking are different comparisons.</p></div>
 <div className="bar-chart">{chart.map(row=><div key={row.model} className="bar-row"><div><span>{row.model}</span><b>{format(row[metric],metric)}</b></div><div className="bar-track"><i style={{width:`${row[metric]/maximum*100}%`,background:row.model===research.results.selectedGnn?'#26745b':'#98b9a4'}}/></div></div>)}</div>
 <p className="chart-note">{allModels?'All reported models.':'Reference models plus the lowest-error model in this view.'} Values are rounded as saved in the notebook. WMAPE is displayed as a percentage; source ratios remain in the CSV.</p>
 <details className="research-details"><summary>All {rows.length} model results at +{horizon}h</summary><div className="table-scroll"><table><thead><tr><th>Model</th><th>MAE</th><th>RMSE</th><th>WMAPE</th></tr></thead><tbody>{rows.map(row=><tr key={row.model}><td>{row.model}</td><td>{row.mae.toFixed(3)}</td><td>{row.rmse.toFixed(3)}</td><td>{format(row.wmape,'wmape')}</td></tr>)}</tbody></table></div></details>
 <div className="research-downloads"><a className="text-link" href="/research/benchmark.csv" download><Download size={14}/> Download all benchmark rows</a><button className="text-link" onClick={download}><Download size={14}/> Download research snapshot</button></div>
 </section>
 <section className="panel research-card" aria-labelledby="model-profile">
  <div className="panel-heading"><div><h2 id="model-profile">Explore a model across forecast horizons</h2>
  <p>Compare the same model from one hour to one day ahead using the evaluation subset and metric selected above.</p></div></div>
  <div className="research-controls"><label>Benchmark model<select aria-label="Benchmark model" value={focusModel} onChange={event=>setFocusModel(event.target.value)}>
   {[...new Set(research.results.rows.map(row=>row.model))].sort().map(model=><option key={model}>{model}</option>)}
  </select></label></div>
  <div className="table-scroll"><table><caption>{focusModel} · {subset} · {metric.toUpperCase()}</caption>
   <thead><tr><th scope="col">Forecast horizon</th><th scope="col">{metric.toUpperCase()}</th></tr></thead>
   <tbody>{research.results.rows.filter(row=>row.model===focusModel && row.subset===subset).sort((a,b)=>a.horizon-b.horizon).map(row=>
    <tr key={row.horizon}><th scope="row">+{row.horizon}h</th><td>{format(row[metric],metric)}</td></tr>)}</tbody>
  </table></div>
  <details className="research-details"><summary>Application inference model</summary>
   <p className="research-copy">The notebook reports results for {research.experiment.models.length} models. The dashboard bundles one ONNX export, {research.deployment.model}. Its default estimate combines a historical weekly pickup profile with recent Open-Meteo weather. Observed pickups require a separately configured live model service.</p>
   <a className="text-link" href={repository}>Project repository</a>
  </details>
 </section>
 <section className="panel research-card"><div className="panel-heading"><div><h2>What the published random-month results show</h2><p>February/September 2025 · all valid test zone-hours</p></div></div>
 <p className="research-copy">The validation-selected OD + correlation residual model has lower reported MAE than spatial LightGBM and the no-graph GRU at all five horizons. It leads the all-zone test MAE at 1, 3 and 6 hours. The distance + OD residual model is lower at 12 and 24 hours. Event cells, holidays and quiet zones have different error patterns.</p>
 <div className="table-scroll"><table><thead><tr><th>Horizon</th><th>Selected GNN MAE</th><th>Spatial LightGBM MAE</th><th>No-graph GRU MAE</th><th>Lowest test MAE model</th></tr></thead><tbody>{research.experiment.evaluationHorizons.map(h=>{
 const forH=research.results.rows.filter(row=>row.horizon===h&&row.subset==='all');const get=(model:string)=>forH.find(row=>row.model===model)!.mae.toFixed(3);
 return <tr key={h}><td>+{h}h</td><td>{get(research.results.selectedGnn)}</td><td>{get('LightGBM + spatial lags')}</td><td>{get('GRU (no graph)')}</td><td>{research.results.winnerByHorizon.find(row=>row.horizon===h)!.model}</td></tr>;
 })}</tbody></table></div></section>
 <section className="panel research-card" aria-labelledby="marginal-graph-gain"><div className="panel-heading"><div><h2 id="marginal-graph-gain">Incremental value of spatial graphs</h2><p>All valid zone-hours · original saved benchmark · positive reduction means lower GNN MAE</p></div></div>
 <div className="table-scroll"><table><thead><tr><th>Horizon</th><th>Seasonal residual MAE</th><th>Selected GNN MAE</th><th>Absolute MAE reduction</th><th>Relative MAE reduction</th></tr></thead><tbody>{research.graphContribution.rows.map(row=><tr key={row.horizon}><td>+{row.horizon}h</td><td>{row.controlMae.toFixed(3)}</td><td>{row.gnnMae.toFixed(3)}</td><td>{row.absoluteMaeReduction.toFixed(3)}</td><td>{row.relativeMaeReductionPercent.toFixed(2)}%</td></tr>)}</tbody></table></div>
 <p className="research-copy">{research.graphContribution.interpretation}</p>
 <div className="complexity-comparison"><div><span>Selected GNN</span><b>{research.graphContribution.selectedParameters.toLocaleString('en-US')}</b><small>trainable parameters</small></div><div><span>Seasonal residual control</span><b>{research.graphContribution.controlParameters.toLocaleString('en-US')}</b><small>trainable parameters</small></div><div><span>Additional parameters</span><b>+{research.graphContribution.parameterIncreasePercent.toFixed(2)}%</b><small>from saved training logs</small></div></div>
 <p className="research-copy">The modest gain must be weighed against graph construction, more parameters, fitting time, memory and inference latency. The follow-up experiment adds a width-64 no-graph residual control and records training time and warm median/p95 CPU inference latency on real validation windows. Its imported measurements appear in the follow-up section below. This published random-month benchmark does not establish a computational advantage.</p>
 <a className="text-link" href="/research/graph-contribution.csv" download><Download size={14}/> Download graph gain and parameter comparison</a>
 </section>
 <PaperComputationalCost/>
 <section className="panel research-card"><div className="panel-heading"><div><h2>Where the model helps, and where it struggles</h2><p>Saved +1-hour analysis only · these tables do not change with the horizon selector above</p></div></div>
 <p className="research-copy">The notebook reports improvement over GRU in {research.breakdowns.improvedActiveZones} of {research.breakdowns.activeZones} active zones, with a median MAE change of {research.breakdowns.medianActiveZoneChangeVsGruPercent}%. Event cells and holidays have higher error than the spatial LightGBM reference; Staten Island has slightly higher MAE than GRU.</p>
 <div className="research-grid"><div><h3>MAE by borough · +1h</h3><div className="table-scroll"><table><thead><tr><th>Borough</th><th>Selected GNN</th><th>GRU</th><th>Spatial LGBM</th></tr></thead><tbody>{research.breakdowns.borough.map(row=><tr key={row.borough}><td>{row.borough}</td><td>{row.selected.toFixed(3)}</td><td>{row.gru.toFixed(3)}</td><td>{row.spatialLightgbm.toFixed(3)}</td></tr>)}</tbody></table></div></div><div><h3>MAE by condition · +1h</h3><div className="table-scroll"><table><thead><tr><th>Condition</th><th>Selected GNN</th><th>GRU</th><th>Spatial LGBM</th></tr></thead><tbody>{research.breakdowns.conditions.map(row=><tr key={row.condition}><td>{row.condition}</td><td>{row.selected.toFixed(3)}</td><td>{row.gru.toFixed(3)}</td><td>{row.spatialLightgbm.toFixed(3)}</td></tr>)}</tbody></table></div></div></div></section>
 <ForecastStatus/>
 <section className="panel research-card"><div className="panel-heading"><div><h2>Notebook and website export</h2><p>Matching settings do not establish identical model weights or live accuracy</p></div></div><div className="table-scroll"><table><thead><tr><th>Configuration</th><th>Published benchmark</th><th>Website ONNX export</th></tr></thead><tbody>
 <tr><td>Selected architecture</td><td>{research.results.selectedGnn}</td><td>{research.deployment.model}</td></tr><tr><td>Selected model history</td><td>{research.experiment.selectedModelInputHours} hours</td><td>{research.deployment.inputHours} hours</td></tr><tr><td>Horizons</td><td>{research.experiment.evaluationHorizons.join(' / ')} hours</td><td>{research.deployment.horizons.join(' / ')} hours</td></tr><tr><td>Pickup input</td><td>Historical observed TLC histories with notebook gap/DST processing</td><td>Default: historical weekly profile mapped to the current date; no current observed pickups</td></tr><tr><td>Accuracy evidence</td><td>Saved February/September 2025 benchmark</td><td>Current-date estimate accuracy not established</td></tr><tr><td>Export check</td><td>Notebook reports PyTorch/ONNX parity at three held-out origins</td><td>Weights unchanged by this research update</td></tr>
 </tbody></table></div><p className="chart-note">{research.deployment.message} Benchmark accuracy does not turn weather-adjusted trip costs into a trained fare model.</p></section>
 <section className="panel research-card"><div className="panel-heading"><div><h2>Study limitations and reproducibility</h2><p>Scope of the paper’s historical benchmark</p></div></div><p className="research-copy">Training includes months later than the February and September test periods. Training-fitted seasonal profiles and OD/correlation graphs can therefore include later-year patterns. Month-contained windows prevent cross-split windows but do not establish prospective performance. Future-demand errors may be optimistic; the size and direction of this bias have not been measured. Only one year and one saved split are reported.</p><ul>{research.limitations.map(item=><li key={item}>{item}</li>)}</ul><div className="research-downloads"><a className="text-link" href={notebookUrl} target="_blank" rel="noreferrer">Readable notebook <ExternalLink size={14}/></a><a className="text-link" href={originalUrl} target="_blank" rel="noreferrer">Complete original archive <ExternalLink size={14}/></a></div><details className="research-details"><summary>Source provenance</summary><p className="research-copy">Original notebook SHA-256: <code>{research.notebook.originalSha256}</code></p><p className="research-copy">Readable notebook SHA-256: <code>{research.notebook.sha256}</code></p><p className="research-copy">Deployed ONNX SHA-256: <code>{research.deployment.onnxSha256}</code></p><p className="research-copy">Metric source: code-cell index {research.notebook.resultCellIndex}; graph output: {research.notebook.graphCellIndex}; summary: {research.notebook.summaryCellIndex} (zero-based). Figures and interactive maps remain in the lossless original archive.</p></details></section>
 <PaperConclusion/>
 <div id="follow-up-validation" className="research-follow-up">
 <NotebookEvaluations/>
 <details className="panel research-card research-details"><summary>Cross-experiment findings and accuracy–cost tradeoffs</summary><ComparativeFindings/></details>
 </div>
 <PaperReferences/>
 <details className="panel research-card research-archive"><summary>Earlier results before preprocessing corrections</summary><p className="research-copy">Archived snapshot · {archive.period}. Its preprocessing and test months differ from this new run, so the scores should not be compared as the same backtest.</p><div className="panel-heading"><h3>Earlier model comparison · MAE</h3><div className="segmented">{[1,3,6].map(h=><button key={h} aria-pressed={archiveHorizon===h} className={archiveHorizon===h?'active':''} onClick={()=>setArchiveHorizon(h)}>Archived +{h}h</button>)}</div></div><div className="bar-chart">{archived.map(row=><div key={row.model} className="bar-row"><div><span>{row.model}</span><b>{row.mae.toFixed(3)}</b></div><div className="bar-track"><i style={{width:`${Math.min(100,row.mae/7*100)}%`,background:'#98b9a4'}}/></div></div>)}</div><p className="chart-note">Earlier source SHA-256: {archive.sha256}. These are not the current notebook’s model rankings.</p></details>
 </div>;
}
