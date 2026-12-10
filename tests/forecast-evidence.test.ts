import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {forecastEvidence,errorReduction} from '../lib/forecast-evidence';
import {getForecast} from '../lib/forecast';

test('each forecast mode distinguishes input provenance from accuracy evidence',()=>{
 const expected={estimate:'historical_profile',historical:'historical_observations',live:'external_service_declaration',unavailable:'unavailable'} as const;
 for(const [mode,basis] of Object.entries(expected)){
  const evidence=forecastEvidence(mode as keyof typeof expected);
  assert.equal(evidence.inputBasis,basis);assert.equal(evidence.currentAccuracyEstablished,false);assert.equal(evidence.benchmarkWeightsVerified,false);
 }
 assert.match(forecastEvidence('estimate').qualification,/No current observed pickups/);
 assert.match(forecastEvidence('live').qualification,/declares/);
 assert.match(forecastEvidence('historical').qualification,/not a current-date forecast/);
 assert.equal(errorReduction(1,0),null);assert.equal(errorReduction(NaN,1),null);
 assert.equal(errorReduction(11,10),-10);assert.equal(errorReduction(9,10),10);
});

test('external forecasts cannot claim benchmark verification and invalid grids fail closed',async context=>{
 const names=['MODEL_SERVICE_URL','MODEL_SERVICE_TOKEN','FORECAST_MODE'];const previous=names.map(n=>process.env[n]);
 process.env.MODEL_SERVICE_URL='https://model.example';process.env.MODEL_SERVICE_TOKEN='test';process.env.FORECAST_MODE='live';
 const rows=[1,3,6,12,24].flatMap(horizon=>Array.from({length:263},(_,i)=>({zoneId:i+1,horizon,value:i+horizon})));
 let payload:Record<string,unknown>={mode:'live',model:'fixture',issuedAt:new Date().toISOString(),historySource:'Service-declared fixture observations',rows,message:'Fixture',evidence:{currentAccuracyEstablished:true,benchmarkWeightsVerified:true}};
 context.mock.method(globalThis,'fetch',async()=>Response.json(payload));
 try{
  const valid=await getForecast();assert.equal(valid.mode,'live');assert.equal(valid.rows.length,1315);assert.equal(valid.evidence?.benchmarkWeightsVerified,false);
  payload={...payload,rows:rows.slice(1)};
  const missing=await getForecast();assert.equal(missing.mode,'unavailable');assert.equal(missing.rows.length,0);
  payload={...payload,rows,issuedAt:new Date(Date.now()-2*60*60*1000).toISOString()};
  assert.equal((await getForecast()).mode,'unavailable');
 }finally{names.forEach((name,i)=>{if(previous[i]===undefined)delete process.env[name];else process.env[name]=previous[i];});}
});

test('bundled ONNX generates a complete finite estimate grid with real reference counts and fixture weather',async context=>{
 const names=['MODEL_SERVICE_URL','MODEL_SERVICE_TOKEN','FORECAST_MODE'];const previous=names.map(n=>process.env[n]);
 delete process.env.MODEL_SERVICE_URL;delete process.env.MODEL_SERVICE_TOKEN;process.env.FORECAST_MODE='estimate';
 const {weather_scaling:scaling}=JSON.parse(await readFile('model/preprocessing.json','utf8'));
 const origin=Math.floor(Date.now()/3600000)*3600000;
 const time=Array.from({length:192},(_,i)=>(origin-(191-i)*3600000)/1000);
 context.mock.method(globalThis,'fetch',async()=>Response.json({hourly_units:{temperature_2m:'°C',precipitation:'mm',snowfall:'cm',wind_speed_10m:'km/h'},
  hourly:{time,...Object.fromEntries(Object.entries(scaling as Record<string,{mean:number}>).map(([key,value])=>[key,time.map(()=>value.mean)]))}}));
 try{
  const forecast=await getForecast();assert.equal(forecast.mode,'estimate',forecast.message);
  assert.equal(forecast.rows.length,1315);assert.equal(new Set(forecast.rows.map(r=>`${r.zoneId}:${r.horizon}`)).size,1315);
  assert.ok(forecast.rows.every(r=>Number.isFinite(r.value)&&r.value>=0));assert.equal(forecast.evidence?.inputBasis,'historical_profile');
  assert.equal(forecast.evidence?.currentAccuracyEstablished,false);
 }finally{names.forEach((name,i)=>{if(previous[i]===undefined)delete process.env[name];else process.env[name]=previous[i];});}
});
