import {getAlerts} from './feeds';
import {getForecast} from './forecast';
import {getTripWeather} from './weather';
import {contextualQuery,needsLiveAlerts,corpus,retrieve} from './rag';
import zones from '@/data/zones.json';
import currentResults from '@/data/random-months-results.json';
import {getDemandDay} from './demand';
import {demandTotals,demandZones,nyDate} from './demand-types';
import type {AlertResult,Document} from './types';
type Demand={zoneId:number;horizon:1|3|6|12|24};
export async function chatContext(question:string,history:{role:string;body:string}[],demand?:Demand,forecastDate?:string){
 const query=contextualQuery(question,history),now=Date.now();
 const findZone=(text:string)=>zones.filter(zone=>text.toLowerCase().includes(zone.name.toLowerCase())).sort((a,b)=>b.name.length-a.name.length)[0];
 const zone=findZone(question)||findZone(query);
 const hourPattern=/\b(1|3|6|12|24)\s*(?:h\b|hours?\b|hrs?\b)/i;
 const hour=question.match(hourPattern)||query.match(hourPattern);
 if(!forecastDate&&!demand&&zone&&hour&&/\b(demand|pickups?|forecast|predict|estimate)\b/i.test(query))demand={zoneId:zone.id,horizon:Number(hour[1]) as Demand['horizon']};
 const structured:Document[]=[];
 const tasks=[
  needsLiveAlerts(query)?getAlerts():Promise.resolve<AlertResult>({incidents:[],feeds:[],fetchedAt:new Date(now).toISOString()}),
  /\b(weather|temperature|rain|raining|snow|wind|sunny)\b/i.test(query)?(async()=>{
   const location=zone||zones.find(zone=>zone.id===161)!;
   const departure=now+Number(hour?.[1]||0)*3600000;
   const weather=await getTripWeather(location,location,departure,now);
   structured.push({id:'weather-context',title:`Weather forecast · ${location.name}, NYC`,text:JSON.stringify({location:location.name,departure:weather.departure,state:weather.state,weather:weather.pickup,
    qualification:'NYC zone forecast, not an observation or a forecast for another city. Missing weather is unavailable.'}),url:weather.source,kind:'weather'});
  })():Promise.resolve(),
  demand?(async()=>{
   const forecast=await getForecast(),row=forecast.rows.find(row=>row.zoneId===demand!.zoneId&&row.horizon===demand!.horizon);
   structured.push({id:'demand-context',title:'Current structured demand context',kind:'forecast',url:'/api/forecast',
    text:JSON.stringify({zone:zones.find(zone=>zone.id===demand!.zoneId)?.name,horizon:demand!.horizon,mode:forecast.mode,origin:forecast.issuedAt,
     target:new Date(Date.parse(forecast.issuedAt)+demand!.horizon*3600000).toISOString(),pickups:row?.value??null,source:forecast.historySource,message:forecast.message,evidence:forecast.evidence})});
  })():Promise.resolve(),
  forecastDate&&/\b(demand|pickups?|forecast|predict|busier|busiest|normal|quieter|zones?)\b/i.test(query)?(async()=>{
   const requested=question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]||(/\btoday\b/i.test(question)?nyDate():forecastDate);
   try {
    const day=await getDemandDay(requested),totals=demandTotals(day),rows=demandZones(day,zones);
    const named=zone?rows.filter(row=>row.id===zone.id):[];
    const borough=['Manhattan','Queens','Brooklyn','Bronx','Staten Island','EWR'].find(b=>query.toLowerCase().includes(b.toLowerCase()));
    const candidates=borough?rows.filter(row=>row.borough===borough):rows;
    structured.unshift({id:'daily-demand-context',title:`Structured daily demand forecast for ${day.date}`,kind:'forecast',url:`/api/demand?date=${day.date}`,
     text:JSON.stringify({date:day.date,model:day.model,source:day.source,citywidePickups:Math.round(totals.total),normalPickups:Math.round(totals.normal),changePercent:totals.change,
      peakHour:totals.peakHour,selectedZone:named,topZones:[...candidates].sort((a,b)=>b.forecast-a.forecast).slice(0,10),
      increases:[...candidates].filter(r=>r.typical>=100).sort((a,b)=>b.change!-a.change!).slice(0,5),
      decreases:[...candidates].filter(r=>r.typical>=100).sort((a,b)=>a.change!-b.change!).slice(0,5),qualification:day.qualification})});
   }catch{structured.unshift({id:'daily-demand-context',title:`Demand forecast unavailable for ${requested}`,kind:'forecast',url:'/api/demand',text:'The trained demand forecast is unavailable for the requested date. Do not invent pickup counts.'});}
  })():Promise.resolve(),
 ] as const;
 const [alerts]=await Promise.all(tasks);
 // Structured results always precede textual methodology. A specific route's
 // alert can still rank independently of the compact citywide summary.
 structured.sort((a,b)=>a.id==='demand-context'?-1:b.id==='demand-context'?1:0);
 const documents=corpus(alerts),ranked=retrieve(query,documents);
 const researchQuestion=/\b(models?|gnn|notebooks?|experiments?|benchmarks?|professor|chronological|random.month|graph.free|validation)\b/i.test(query);
 const protocols=researchQuestion?documents.find(d=>d.id==='two-notebook-protocols'):undefined;
 const current:Document|undefined=forecastDate?{id:'current-random-months',title:'Current dashboard model and saved random-month accuracy',kind:'research',url:`https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks/blob/main/${currentResults.path}`,
  text:JSON.stringify({model:currentResults.selectedModel,trainMonths:currentResults.trainMonths,validationMonths:currentResults.validationMonths,testMonths:currentResults.testMonths,
   results:currentResults.rows.filter(row=>row.subset==='all'&&row.model===currentResults.selectedModel),limitations:currentResults.limitations,
   wmape:'Total absolute error divided by total target pickups. Reported as a ratio; multiply by 100 for percent. This is not classification accuracy.'})}:undefined;
 const publicDocs=current?[current,...ranked.filter(d=>!d.id.startsWith('research-result:')&&d.id!=='research-status')].slice(0,6):protocols?[protocols,...ranked.filter(d=>d.id!==protocols.id)].slice(0,6):ranked;
 return {structured,publicDocs,fetchedAt:alerts.fetchedAt,query};
}
