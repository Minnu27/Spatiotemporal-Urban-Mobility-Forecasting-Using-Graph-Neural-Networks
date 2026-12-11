// Deliberately tiny validation fixtures. These are never published research results.
import type {ForwardRun} from '../lib/research-evaluation';
import {forwardNotebook,requiredBundleFiles,evaluationHorizons} from '../lib/research-evaluation';

export function forwardFixture():ForwardRun{
 const models=['Persistence (last hour)','Seasonal naive (same hour yesterday)','Seasonal naive (same hour last week)',
 'Historical average (hour-of-week)','Weekly moving average (up to 4 weeks)','LightGBM (no spatial features)',
 'LightGBM + spatial lags','GRU (no graph)',...['contiguity','distance','OD flow','correlation','random (control)'].map(g=>`GCN-GRU (${g} graph)`),
 'Graph WaveNet (adaptive only)','Graph WaveNet (distance + adaptive)','Seasonal residual (no graph)',
 'Residual Graph (OD + correlation)','Residual Graph (distance + OD)'].sort();
 const selectedGnn='Residual Graph (OD + correlation)',residualControl='Seasonal residual (no graph)';
 const metrics:ForwardRun['metrics']=[];
 for(const model of models)for(const split of ['val','test'] as const)for(const horizon of evaluationHorizons)for(const subset of ['all','active','events','holiday','non_holiday'] as const){
  const mae=split==='val'?(model===selectedGnn?1:2):(model===selectedGnn?1.2:model===residualControl?1.1:2);
  metrics.push({model,split,horizon,subset,cells:subset==='all'?10:subset==='active'||subset==='non_holiday'?8:2,mae,rmse:mae+.2,wmape:mae/10});
 }
 const coverage:ForwardRun['coverage']=(['train','val','test'] as const).flatMap(split=>evaluationHorizons.map(horizon=>({split,horizon,holidayDays:1,holidayHours:24,eligibleOrigins:2,eligibleHolidayTargets:1,eligibleHolidayCells:2,eligibleRegularCells:8})));
 const efficiency=models.filter(m=>/^(LightGBM|GRU|GCN-GRU|Graph WaveNet|Residual Graph|Seasonal residual)/.test(m)).map(model=>({model,parameters:150,fit_seconds:1,cpu_median_ms:1,cpu_p95_ms:2,cpu_threads:2 as const,batch_size:1 as const,zones:263 as const,history_hours:168,artifact_bytes:1,timing_scope:'Fixture only'}));
 return {schemaVersion:1,protocol:'forward',runId:'forward-2025-fixture',year:2025,completedAt:'2026-12-09T00:00:00Z',notebookPath:forwardNotebook,
 splitMonths:{train:[1,2,3,4,5,6,7,8],val:[9,10],test:[11,12]},horizons:[...evaluationHorizons],baseHistory:12,residualHistory:168,residualWidth:64,seeds:[42,1,2],models,selectedGnn,residualControl,metrics,coverage,
 holidays:[{date:'2025-01-01',name:'Fixture January holiday',split:'train',hours:24,processedPickups:1},{date:'2025-09-01',name:'Fixture September holiday',split:'val',hours:24,processedPickups:1},{date:'2025-12-25',name:'Fixture December holiday',split:'test',hours:24,processedPickups:1}],
 graphs:['Contiguity','Distance (kNN)','OD flow','Correlation'].map(graph=>({graph,nodes:263,edges:1,components:262,isolated_zones:'3',min_weight:0,max_weight:1})),graphConstruction:{seconds:1,scope:'Fixture only'},efficiency,
 uncertainty:evaluationHorizons.map(horizon=>({horizon,selectedGnn,control:residualControl,blockDays:7,replicates:2000,seed:42,maeReductionLower:-.2,maeReductionUpper:.1,percentReductionLower:-20,percentReductionUpper:10})),
 artifactHashes:[...requiredBundleFiles,...Array.from({length:12},(_,i)=>`fixture-${i}.pt`)].map(path=>({path,sha256:'a'.repeat(64),bytes:1})),bundleFiles:[...requiredBundleFiles],environment:{fixture:'not research evidence'},limitations:Array.from({length:5},(_,i)=>`Fixture limitation ${i}`)};
}

// Serialize actual fixture values so import tests exercise CSV/JSON agreement too.
export function fixtureCsv(records:object[]):string{
 const rows=records as Record<string,unknown>[],headers=[...new Set(rows.flatMap(r=>Object.keys(r)))];
 const value=(v:unknown)=>{const s=v==null?'':String(v);return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
 return [headers.join(','),...rows.map(r=>headers.map(h=>value(r[h])).join(','))].join('\n')+'\n';
}
export function fixtureAttachment(run:ForwardRun,name:string):string{
 const tables:Record<string,object[]>={'benchmark.csv':run.metrics,'holiday_coverage.csv':run.coverage,'holiday_calendar.csv':run.holidays,
  'graph_audit.csv':run.graphs,'graph_validation.csv':run.graphs,'accuracy_efficiency_comparison.csv':run.efficiency,'holiday_residual_uncertainty.csv':run.uncertainty};
 if(name==='training_manifest.json')return JSON.stringify({split_months:run.splitMonths,horizons:run.horizons,model_files:{'fixture-0.pt':'a'.repeat(64)}});
 if(name==='graph_build.json')return JSON.stringify(run.graphConstruction);
 return fixtureCsv(tables[name]);
}
