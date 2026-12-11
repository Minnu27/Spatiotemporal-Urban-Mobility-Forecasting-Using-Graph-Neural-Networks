'use client';

import {useState} from 'react';
import {BookOpen, Download, ExternalLink} from 'lucide-react';
import paper from '@/data/research-paper.json';
import research from '@/data/research.json';

export function PaperOverview() {
  const [readerOpen, setReaderOpen] = useState(false);
  return <>
    <section className="panel research-card paper-overview" aria-labelledby="paper-title">
      <span className="evidence-label">{paper.team.toUpperCase()} · RESEARCH PAPER</span>
      <h2 id="paper-title">{paper.title}</h2>
      <p className="paper-authors">{paper.authors.join(' · ')}</p>
      <p className="research-copy">{paper.affiliation}<br/>Advisor: {paper.advisor}</p>
      <div className="research-downloads">
        <a className="text-link" href={paper.source.path} target="_blank" rel="noreferrer"><BookOpen size={16}/> Read full paper · {paper.source.pages} pages</a>
        <a className="text-link" href={paper.source.path} download="Final-Report-Draft-Team-8.pdf"><Download size={16}/> Download paper PDF</a>
      </div>
      <p className="chart-note">{paper.source.filename} · original report, including all {paper.source.figures} figures, three tables, equations and {paper.references.length} references. The sections below present its methods and findings; the later forward-time experiment is reported separately.</p>
      <nav className="paper-nav" aria-label="Research contents">
        {[
          ['paper-title','Overview'], ['paper-methodology','Data and methods'],
          ['architecture-heading','System architecture'], ['project-connections','Connected services'],
          ['paper-results','Results'], ['paper-conclusion','Conclusion'],
          ['follow-up-validation','Follow-up validation'], ['paper-references','References']
        ].map(([id,label])=><a key={id} href={`#${id}`}>{label}</a>)}
      </nav>
      <details className="research-details" onToggle={event=>setReaderOpen(event.currentTarget.open)}>
        <summary>Read the complete paper on this page</summary>
        {readerOpen && <object className="paper-reader" data={paper.source.path} type="application/pdf" aria-label="Team 8 research paper, eight pages">
          <p>Your browser can open the report in its PDF viewer. <a href={paper.source.path} target="_blank" rel="noreferrer">Open the full paper</a>.</p>
        </object>}
      </details>
      <h3 id="paper-abstract">Abstract</h3>
      <p className="research-copy">{paper.abstract}</p>
      <h3>Research objectives</h3>
      <ol>{paper.objectives.map(objective=><li key={objective}>{objective}</li>)}</ol>
      <p className="research-copy">The prediction target is observed hourly pickups, rather than unmet passenger demand. Shorter leads support near-term allocation; longer leads support planning. Spatial links can connect nearby zones or distant areas with related travel patterns.</p>
      <details className="research-details">
        <summary>Literature review and research gap</summary>
        {paper.relatedWork.map(item=><div key={item.topic}><h3>{item.topic}</h3><p className="research-copy">{item.text} {item.references.map(id=><a className="paper-citation" key={id} href={`#paper-reference-${id}`}>[{id}]</a>)}</p></div>)}
      </details>
    </section>
  </>;
}

export function PaperMethodology() {
  return <section className="panel research-card" aria-labelledby="paper-methodology">
    <div className="panel-heading"><div><h2 id="paper-methodology">Data and forecasting methodology</h2><p>Paper Section III · historical NYC Yellow Taxi pickups, January–December 2025</p></div></div>
    <div className="research-grid">
      <div><h3>Sources and preprocessing</h3>
        <p className="research-copy">NYC TLC trip records and taxi-zone polygons provide pickup counts and geography. Historical Open-Meteo observations supply weather, aligned with local time and holiday flags. The processed matrix contains 8,760 local-clock hourly labels across 263 zones, including EWR, and a reported 48,629,564 pickups after gap and daylight-saving adjustments.</p>
        <p className="research-copy">Pickup aggregation retains valid pickup observations even when trip durations are unsuitable for separate trip analysis. Suspected missing-count gaps use training seasonal profiles. Imputed gap and daylight-saving targets are excluded from evaluation. This processed total is not a new raw-record audit.</p>
      </div>
      <div><h3>Exploratory analysis</h3>
        <p className="research-copy">Demand varies strongly by hour of week and location. The study identifies 156 active zones with at least one mean pickup per training hour. Daily and weekly anchors capture recurring demand, while airport activity, holidays and event cells expose less regular behavior.</p>
        <p className="research-copy">Geographical and behavioral graphs capture different relationships. Jaccard overlaps with contiguity are {paper.contiguityJaccard.map(item=>`${item.value.toFixed(3)} for ${item.graph.toLowerCase()}`).join(', ')}. Flow and correlation links extend farther than geographical neighbors; neither density nor edge length establishes predictive usefulness.</p>
      </div>
    </div>
    <figure className="paper-figure"><img src="/research/temporal-demand-profiles.webp" width={1389} height={790} loading="lazy" alt="Paper Figure 2: temporal pickup profiles showing hourly and weekly variation across the 2025 demand data."/><figcaption>Figure 2 · Temporal demand profiles, reproduced from the report, page 3.</figcaption></figure>
    <h3>Feature availability</h3>
    <p className="research-copy">Fourteen features encode hour and day cycles, weekends, holidays and neighboring holiday dates, daylight saving, temperature, precipitation, snowfall, wind and rain. Seasonal profiles, weather scaling, OD flows and correlation supports are fitted on the assigned training months. Target-hour calendar features are known in advance; the LightGBM models use weather available at the forecast origin.</p>
    <details className="research-details"><summary>Model families and training design</summary>
      <ul>
        <li><b>Seasonal baselines.</b> Persistence, target-aligned daily and weekly naive forecasts, training hour-of-week means, and up to four same-month weekly observations.</li>
        <li><b>LightGBM.</b> Separate Poisson models for each lead use log-demand lags, rolling means, categorical zone IDs, training zone means, calendar and origin weather. The spatial variant adds contiguity and OD neighbor features. The paper run uses CPU training with a maximum of 500 trees and 63 leaves per tree.</li>
        <li><b>Recurrent and graph networks.</b> A graph-free GRU uses 12 hours of recent demand. GCN-GRU compares five supports, including the randomized control. Graph WaveNet combines temporal convolution with adaptive support, with or without a fixed distance graph.</li>
        <li><b>Seasonal residual networks.</b> A 168-hour history supplies target-aligned daily and weekly anchors. The graph-free and distance + OD variants use width 48; the selected OD + correlation variant uses width 64. These widths and parameter counts differ.</li>
      </ul>
      <p className="research-copy">All {research.experiment.models.length} configurations are available in the model comparison. Selection uses mean validation MAE; the held-out test is used for reporting. The paper implementations adapt established ideas to this dataset.</p>
    </details>
    <h3>Four-token seasonal residual architecture</h3>
    <ol className="paper-tokens">{paper.tokens.map(token=><li key={token.name}><b>{token.name}.</b> {token.text}</li>)}</ol>
    <p className="research-copy">Four-head self-attention mixes these tokens. A residual connection, layer normalization and mean pooling feed an MLP correction. A learned zone/lead bias and the correction are added to the seasonal reference in standardized log-count space, then inverse transformed to nonnegative pickups. The network emits 24 leads and reports the five evaluation horizons.</p>
    <div className="paper-equations" aria-label="Residual forecasting equation"><code>ẑ(i, h) = seasonal(i, h) + fθ(tokens(i, h)) + bias(i, h)</code><p>i denotes a taxi zone and h a forecast lead; ẑ is the prediction before inverse transformation.</p></div>
    <figure className="paper-figure"><img src="/research/residual-attention.webp" width={1245} height={351} loading="lazy" alt="Paper Figure 7: OD and correlation graph features enter the recent-demand token; four tokens pass through attention and a residual decoder before the seasonal reference is added."/><figcaption>Figure 7 · Selected OD + correlation residual network, width 64; report, page 4.</figcaption></figure>
    <h3>Evaluation metrics</h3>
    <div className="paper-equations" aria-label="Forecast error definitions"><code>MAE = Σ|ŷ − y| / n</code><code>RMSE = √(Σ(ŷ − y)² / n)</code><code>WMAPE = Σ|ŷ − y| / Σy</code></div>
    <p className="research-copy">The same valid zone-target mask is used for every model. MAE and RMSE are pickups per zone-hour; WMAPE is stored as a ratio and displayed as a percentage. n is the number of scored cells. All-zone, active-zone and event-cell results are evaluated separately. Lower values indicate smaller error.</p>
  </section>;
}

const services = [
  ['Google Colab · PyTorch · LightGBM','Offline research','Historical records → preprocessing, graphs, 18 model configurations → evaluation tables and ONNX export.'],
  ['NYC TLC','Historical data and fare rules','Monthly trips and zone geography support research; published fare rules support the separate trip calculator. Monthly records are not a live pickup feed.'],
  ['GitHub · Vercel','Versioning and hosting','Repository changes pass checks and review before deployment of the Next.js / React / TypeScript application.'],
  ['ONNX Runtime','Forecast inference','Reference profile + weather/calendar → 168-hour input → 263-zone, five-horizon results → /api/forecast. An external forecast provider is optional.'],
  ['Open-Meteo','Weather context','Historical weather supports research. Recent and departure-time weather supports application estimates and trip planning.'],
  ['MTA','Transit feeds','Service alerts → /api/alerts; GTFS-Realtime trip updates → /api/arrivals. These feeds are independent of demand-model training.'],
  ['NYC DOT · NYC Open Data','Road-work context','Socrata street-work permits → /api/alerts. Planned permits do not confirm a closure or real-time traffic delay.'],
  ['Optional Citizen-compatible feed','Additional incident reports','An explicitly configured feed can supply validated incident records to /api/alerts; it is omitted when no feed URL is configured.'],
  ['OSRM or Mapbox Directions','Routing and fare inputs','Configured OSRM takes precedence; otherwise Mapbox supplies route distance, duration and geometry → /api/fare with TLC rules and applicable tolls.'],
  ['Qwen provider','Assistant and embeddings','Bounded public/authorized private evidence → Cloudflare Workers AI or another configured OpenAI-compatible Qwen endpoint → cited response; source excerpts are the fallback. Embeddings support private retrieval.'],
  ['Supabase','Private workspace','Auth + approved membership → owner-scoped Storage and PostgreSQL/pgvector → full-text/vector retrieval. Row-level security and quotas control private access; history is opt-in.']
];

export function ProjectConnections() {
  return <section className="panel research-card" aria-labelledby="project-connections">
    <div className="panel-heading"><div><h2 id="project-connections">System design and connected applications</h2><p>UrbanFlow · offline research, online services and the private workspace</p></div></div>
    <p className="research-copy">The architecture separates historical model development from application requests. Next.js API handlers assemble provider data and return structured results to the map, forecasts, disruptions, trip planner and assistant. The table describes implemented integration paths; availability depends on deployment configuration and each provider’s response.</p>
    <div className="table-scroll"><table><caption>Components, responsibilities and data flow</caption><thead><tr><th>Application or service</th><th>Responsibility</th><th>Connection</th></tr></thead><tbody>{services.map(([name,role,flow])=><tr key={name}><th scope="row">{name}</th><td>{role}</td><td>{flow}</td></tr>)}</tbody></table></div>
    <h3>Request and storage boundaries</h3>
    <p className="research-copy">The forecast response carries its origin, input source and mode: historical replay, profile-based current-date estimate, or a configured service declaring observed inputs. Transit and road status are fetched separately. Fare estimates apply route and regulated-rate logic; they are not predictions from the pickup model.</p>
    <p className="research-copy">Public research retrieval and private document retrieval enter the assistant through separate access scopes. Supabase Storage retains original text/Markdown files; PostgreSQL stores owner-scoped chunks and 1,024-dimensional vector embeddings. Hybrid retrieval combines full-text and vector search before the server calls the answer provider. Provider credentials stay on the server.</p>
  </section>;
}

export function PaperComputationalCost() {
  return <section className="panel research-card" aria-labelledby="paper-compute">
    <div className="panel-heading"><div><h2 id="paper-compute">Model complexity and computational cost</h2><p>Paper Table III · original random-month experiment</p></div></div>
    <div className="table-scroll"><table><caption>Neural model size and summed logged epoch durations</caption><thead><tr><th>Model</th><th>Trainable parameters</th><th>Logged epoch seconds</th></tr></thead><tbody>{paper.neuralCosts.map(row=><tr key={row.model}><th scope="row">{row.model}</th><td>{row.parameters.toLocaleString('en-US')}</td><td>{row.loggedEpochSeconds.toFixed(1)}</td></tr>)}</tbody></table></div>
    <p className="research-copy">The selected residual GNN uses 59.9% more parameters and 34.8% more logged training time than the graph-free residual control. It has 53.5% fewer parameters than distance-adaptive WaveNet, while its logged training duration is substantially longer. Parameter count alone does not establish efficiency.</p>
    <p className="research-copy">Neural times sum recorded GPU epochs and exclude unlogged overhead. CPU LightGBM totals are 178.0 seconds without spatial features and 196.6 seconds with spatial features, summed across five fits and including recorded pipeline overhead. These different timing scopes and devices do not support a direct speed ranking. The paper does not measure inference latency, peak memory or repeated-run timing; the separate follow-up reports its own measurements.</p>
  </section>;
}

export function PaperConclusion() {
  return <section className="panel research-card" aria-labelledby="paper-conclusion">
    <h2 id="paper-conclusion">Conclusion and future work</h2>
    <p className="research-copy">Seasonal residual forecasting is effective on this dataset, and spatial aggregation provides a smaller incremental benefit. The selected OD + correlation model leads at short horizons, while distance + OD leads at 12 and 24 hours. Graph choice remains an empirical, horizon-dependent decision. Randomized supports, strong graph-free controls and exceptional-demand errors help interpret the aggregate results.</p>
    <p className="research-copy">UrbanFlow demonstrates how historical forecasts, maps, transit information, route estimates and an evidence-based assistant can share one interface. Its current-date estimates use a different input regime from the historical benchmark, so offline error values do not establish application accuracy.</p>
    <ul>{paper.futureWork.map(item=><li key={item}>{item}</li>)}</ul>
    <p className="chart-note">The follow-up below adds a single later-2025 holdout and width-matched residual controls. It remains a separate experiment with different configurations and does not revise the paper’s original tables.</p>
  </section>;
}

export function PaperReferences() {
  return <section className="panel research-card" aria-labelledby="paper-references">
    <h2 id="paper-references">References</h2>
    <p className="research-copy">All {paper.references.length} sources from the report; abbreviated bibliographic entries below, with the original formatting in the PDF.</p>
    <ol className="paper-references">{paper.references.map(ref=><li key={ref.id} id={`paper-reference-${ref.id}`}>{ref.citation}{ref.url && <> <a href={ref.url} target="_blank" rel="noreferrer" aria-label={`Open reference ${ref.id}`}><ExternalLink size={13}/></a></>}</li>)}</ol>
  </section>;
}
