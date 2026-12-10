import type { Forecast } from '@/lib/types';

export type RouteId = 'overview' | 'training' | 'forecast' | 'mobility' | 'fares' | 'assistant' | 'workspace';
export type Signal = 'forecast' | 'forecastResult' | 'MTA' | 'NYC DOT';
export type Glyph = 'records' | 'compute' | 'bundle' | 'display' | 'feed';
export type Station = { id:string; label:string; glyph:Glyph; column:number; lane:number; detail:string };
export type Connection = { from:string; to:string; carries:string; signal?:Signal };
export type ArchitectureRoute = { title:string; layer:string; description:string; stations:Station[]; connections:Connection[] };

const station = (id:string, label:string, glyph:Glyph, column:number, lane:number, detail:string):Station =>
  ({id,label,glyph,column,lane,detail});
const link = (from:string,to:string,carries:string,signal?:Signal):Connection => ({from,to,carries,signal});
const display = (column:number,detail:string) => station('ui','Dashboard','display',column,0,detail);

export const routes:Record<RouteId,ArchitectureRoute> = {
  overview:{
    title:'System overview',layer:'Figure 1 · End-to-end architecture',
    description:'Follow the arrows from offline research and city data to the online services, dashboard and private workspace.',
    stations:[
      station('research','Research & export','bundle',0,-1,'Layer A · The Colab pipeline cleans historical taxi records, compares models and exports the selected residual graph network.'),
      station('providers','City data sources','feed',0,1,'MTA, NYC DOT, Open-Meteo and the routing provider supply mobility context to the server.'),
      station('forecast','Forecast service','compute',1,-1,'Layer B · Serve zone forecasts from the exported model or the configured external forecast provider.'),
      station('mobility','Mobility APIs','compute',1,1,'Layer B · Separate endpoints provide arrivals, disruptions and trip estimates to the dashboard.'),
      display(2,'Layer C · The Vercel-hosted dashboard presents forecasts, mobility reports and the private workspace. Users can ask questions about the research and current conditions.'),
      station('workspace','Private workspace','records',3,-1,'Layer C · Supabase authenticates approved members and stores their private files, document chunks and opt-in chat history.'),
      station('chat','Ask UrbanFlow','compute',4,0,'Layer B · The chat endpoint combines public evidence and authorized private retrieval to answer questions in the dashboard.')],
    connections:[link('research','forecast','ONNX weights, metadata and reference profile'),link('providers','mobility','Transit, roads, weather and routing data'),
      link('forecast','ui','Zone forecasts','forecastResult'),link('mobility','ui','Disruptions, arrivals and fares'),link('ui','workspace','Member session and document requests'),
      link('ui','chat','Question and selected context'),link('workspace','chat','Authorized private evidence')]
  },
  training:{
    title:'Model development', layer:'A · Offline research',
    description:'Follow the Colab experiment from the 2025 taxi records to the model bundle used for inference.',
    stations:[
      station('sources','Historical sources','records',0,0,'NYC TLC trips, taxi-zone boundaries, historical weather and the holiday calendar supply the experiment.'),
      station('prep','Demand matrix','compute',1,0,'Clean and aggregate pickups into 8,760 hourly rows. Split whole months into training, validation and held-out test sets.'),
      station('features','Context features','bundle',2,-1,'Fourteen features encode time, holidays, daylight saving and weather. Scaling is fitted on training data.'),
      station('graphs','Spatial graphs','bundle',2,1,'Compare boundary, distance, OD flow and demand-correlation graphs against a random control.'),
      station('model','Model selection','compute',3,0,'Compare baselines, LightGBM and neural models. Validation selects the residual OD + correlation graph. Evaluate five horizons on held-out months.'),
      station('export','Serving bundle','records',4,0,'Export ONNX weights, preprocessing metadata and a historical reference profile for the forecasting service.')],
    connections:[link('sources','prep','Trips and aligned source data'),link('prep','features','Aligned hourly context'),link('prep','graphs','Zone geography and training demand'),link('features','model','Temporal and weather features'),link('graphs','model','Graph supports'),link('model','export','Selected residual graph model')]
  },
  forecast:{
    title:'Forecasting',layer:'B · Online services',
    description:'Trace the bundled model from the reference profile and recent conditions to zone-level demand estimates.',
    stations:[
      station('reference','Reference profile','records',0,-1,'The exported weekly profile supplies estimated hourly pickups for each zone.'),
      station('weather','Weather & calendar','feed',0,1,'Recent Open-Meteo weather and local time supply aligned context for the selected hours.'),
      station('input','Input builder','bundle',1,0,'Assemble 168 hours of estimated demand and context in the zone order used during training.'),
      station('onnx','ONNX Runtime','compute',2,0,'Run the exported residual graph network to estimate pickups for 263 zones at five lead times.'),
      station('api','Forecast API','compute',3,0,'The forecast handler exposes the forecast service result, its mode, origin, history source and per-zone estimates.'),
      display(4,'The dashboard uses forecast results in the demand explorer and trip-planning context.')],
    connections:[link('reference','input','Estimated pickup history'),link('weather','input','Recent hourly context'),link('input','onnx','Demand and context tensors'),link('onnx','api','Five-horizon estimates','forecast'),link('api','ui','Zone and horizon rows','forecastResult')]
  },
  mobility:{
    title:'Transit & roads',layer:'B · Online services',
    description:'MTA supplies service alerts and station arrivals. NYC DOT supplies planned road work. Each feed has its own route.',
    stations:[
      station('mta','MTA alerts','feed',0,-1,'The MTA service-alert feed supplies active subway advisories.'),
      station('dot','NYC DOT','records',0,1,'The city permit feed supplies planned street work and its validity window.'),
      station('alerts','Alerts API','compute',1,-1,'Normalize official reports and return a separate fetch result for each source.'),
      station('trains','MTA arrivals','feed',1,1,'Station-specific subway arrivals come from MTA trip updates. Alert feed status covers a different feed.'),
      station('arrivals','Arrivals API','compute',2,1,'Resolve the selected station and return its upcoming trains.'),
      display(3,'The Disruptions view displays active reports and upcoming subway arrivals for the selected station.')],
    connections:[link('mta','alerts','Service advisories','MTA'),link('dot','alerts','Planned work permits','NYC DOT'),link('trains','arrivals','Station trip updates'),link('alerts','ui','Normalized disruptions'),link('arrivals','ui','Station arrivals')]
  },
  fares:{
    title:'Routes & fares',layer:'B · Online services',
    description:'Follow road geometry, regulated rates and departure weather into a trip estimate.',
    stations:[
      station('routing','Routing provider','feed',0,-1,'Mapbox Directions or configured OSRM supplies route distance, duration and geometry.'),
      station('rates','TLC fare rules','records',0,1,'Published yellow-taxi meter rates, flat fares and applicable tolls determine the fare calculation.'),
      station('meter','Fare calculation','compute',1,-1,'Apply the regulated rate to the trip. Eligible JFK–Manhattan trips use the flat fare.'),
      station('weather','Open-Meteo','feed',1,1,'Departure-time weather provides trip context and supports an explicit weather planning range.'),
      station('fare','Fare API','compute',2,0,'Return the fare breakdown, route and weather information available for this trip.'),
      display(3,'Trip costs displays estimates for the selected zones and departure time. Demand context is shown separately.')],
    connections:[link('routing','meter','Route distance and time'),link('rates','meter','Rates, tolls and exceptions'),link('meter','fare','Regulated estimate'),link('weather','fare','Departure weather'),link('fare','ui','Trip quote')]
  },
  assistant:{
    title:'Ask UrbanFlow',layer:'B · Online services',
    description:'Follow evidence into the chat service and see how the dashboard receives a cited answer.',
    stations:[
      station('public','Public evidence','records',0,-1,'Retrieved research and structured mobility evidence provide sources for public questions.'),
      station('private','Private retrieval','records',0,1,'Approved members can include their own documents through access-scoped hybrid retrieval.'),
      station('context','Grounded context','bundle',1,0,'Bound the retrieved excerpts and structured evidence supplied to the answer provider.'),
      station('chat','Chat API','compute',2,0,'Generate a cited response with the configured Qwen provider or return source excerpts as a fallback.'),
      display(3,'Ask UrbanFlow displays the response and source citations. Private history is saved only when enabled.')],
    connections:[link('public','context','Research and service evidence'),link('private','context','Authorized excerpts'),link('context','chat','Bounded evidence'),link('chat','ui','Answer and citations')]
  },
  workspace:{
    title:'Private workspace',layer:'C · Interface & storage',
    description:'Trace a private document from member sign-in to storage and owner-scoped retrieval.',
    stations:[
      station('workspace','Workspace','display',0,0,'The private dashboard accepts documents from approved members and provides an opt-in conversation history.'),
      station('auth','Member access','compute',1,0,'Supabase Auth verifies the session. The server checks approved membership, ownership and usage limits.'),
      station('files','Storage','records',2,-1,'Store the original private text or Markdown file in Supabase Storage.'),
      station('chunks','PostgreSQL','records',2,1,'Store owner-scoped document chunks and 1,024-dimensional pgvector embeddings under row-level security.'),
      station('retrieval','Hybrid retrieval','compute',3,1,'Combine full-text and vector search within the member’s authorized records.'),
      station('chat','Ask UrbanFlow','display',4,1,'Retrieved private excerpts can ground a cited response in the member’s chat.')],
    connections:[link('workspace','auth','Signed-in document request'),link('auth','files','Authorized original file'),link('auth','chunks','Chunks and embeddings'),link('chunks','retrieval','Owner-scoped matches'),link('retrieval','chat','Private evidence')]
  }
};

// A replay or an external live result uses a different input path from a current estimate.
export function forecastRoute(mode?:Forecast['mode']):ArchitectureRoute {
  const route=routes.forecast;
  if(mode!=='historical' && mode!=='live') return route;
  const live=mode==='live';
  return {...route,description:live?'The configured external provider is supplying forecasts based on observed recent pickups.':'The forecast service is serving historical replay for a saved forecast origin.',
    stations:[station('provider',live?'External provider':'Historical replay',live?'feed':'records',0,0,
      live?'The external service declares observed recent inputs. Response freshness and the complete zone/horizon grid are checked; prediction accuracy is not established.':'Replay can come from the bundled historical input or a configured external service.'),
      {...route.stations.find(n=>n.id==='api')!,column:1},display(2,'The dashboard reads the returned forecast mode, origin and zone estimates.')],
    connections:[link('provider','api',live?'Observed-input forecast':'Historical forecast','forecast'),link('api','ui','Zone and horizon rows','forecastResult')]};
}
