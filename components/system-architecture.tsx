import ArchitectureExplorer from './architecture-explorer';
import type { FeedStatus } from '@/lib/types';
import { ExternalLink } from 'lucide-react';

const diagram = '/research/system-architecture.webp';

export default function SystemArchitecture({feeds,feedsFailed}:{feeds:FeedStatus[];feedsFailed:boolean}) {
  return <section className="panel research-card system-architecture" aria-labelledby="architecture-heading">
    <header className="panel-heading">
      <div>
        <h2 id="architecture-heading">System architecture</h2>
        <p>Choose a route and select a component to inspect its incoming and outgoing connections.</p>
      </div>
      <a className="text-link" href={diagram} target="_blank" rel="noreferrer">
        Open full-size diagram <ExternalLink size={15} aria-hidden="true"/>
      </a>
    </header>
    <ArchitectureExplorer feeds={feeds} feedsFailed={feedsFailed}/>
    <details className="research-details">
      <summary>Original architecture diagram · Figure 1</summary>
    <figure>
      <img src={diagram} width={1670} height={941}
        alt="UrbanFlow architecture with three layers: offline research and ONNX export, online forecasting and mobility APIs, and the web dashboard and private workspace. Each layer is described below."/>
      <figcaption>Figure 1, page 3 of Team 8’s <cite>Spatiotemporal Urban Mobility Forecasting with Graph Neural Networks</cite>, Final Report Draft Team 8.</figcaption>
    </figure>
    </details>
    <details className="research-details">
      <summary>Offline research and model development</summary>
      <ol>
        <li><b>Build the demand matrix.</b> Aggregate valid pickups from twelve months of 2025 NYC TLC Yellow Taxi records into 8,760 local-clock hours across 263 zones. Align zone geography, historical Open-Meteo weather and calendar data. Mask imputed gap and daylight-saving targets during evaluation.</li>
        <li><b>Prepare features and graphs.</b> The published benchmark randomly assigns eight months to training, two to validation and two to testing. Later months can enter training, so this is not a forward-only evaluation. Fit scaling and seasonal profiles on assigned training months. Fourteen context features encode time, holidays, weather and daylight saving. Compare boundary, distance, origin–destination flow and demand-correlation graphs with a random control.</li>
        <li><b>Select and export.</b> The saved benchmark compares seasonal baselines, LightGBM, GRU, GCN-GRU, Graph WaveNet and residual models. Validation selected the OD flow and correlation residual graph. Score the held-out months with MAE, RMSE and WMAPE. The serving bundle pairs an ONNX model with preprocessing metadata and a historical reference profile. Matching model names and dimensions do not link benchmark scores to serving weights; that link has not been verified.</li>
      </ol>
      <p><b>Inside the selected network (Figure 7).</b> For each zone and lead, four tokens encode recent demand and graph neighbors, current context, target time and seasonal anchors. Four-head attention, residual normalization and mean pooling feed an MLP decoder. Its correction and a learned zone/lead bias are added to the seasonal reference before conversion back to pickup counts.</p>
    </details>
    <details className="research-details">
      <summary>Online forecasting, mobility APIs and assistant</summary>
      <ul>
        <li><b>Forecasting.</b> The Next.js forecast endpoint builds a 168-hour estimated input from the weekly reference, recent weather and calendar. ONNX Runtime returns zone estimates at 1, 3, 6, 12 and 24 hours ahead. A configured external forecast provider can supply forecasts through the same endpoint.</li>
        <li><b>Transit and road conditions.</b> MTA feeds supply subway arrivals and alerts, NYC DOT supplies planned work permits, and Open-Meteo supplies weather for the trip. These services provide context independently of model training.</li>
        <li><b>Routes and fares.</b> A configured OSRM endpoint or Mapbox Directions supplies route geometry. The fare service applies TLC rules and applicable tolls. Pickup forecasts provide separate demand context.</li>
        <li><b>Ask UrbanFlow.</b> The chat endpoint combines retrieved public research, structured service evidence and authorized private documents into bounded context. A configured Qwen provider streams a cited answer, with a source-excerpt fallback.</li>
      </ul>
    </details>
    <details className="research-details">
      <summary>Dashboard, access control and private storage</summary>
      <p>The Vercel-hosted Next.js and TypeScript dashboard presents the demand map, research, arrivals, disruptions, trip estimates and assistant. Supabase Auth and approved membership control private workspace access. Row-level security scopes records by owner, quotas limit usage, and chat history is opt-in.</p>
      <p>Supabase Storage holds original private text and Markdown files. PostgreSQL stores document chunks and 1,024-dimensional pgvector embeddings. Hybrid retrieval combines vector similarity and full-text search within the user’s access scope.</p>
    </details>
  </section>;
}
