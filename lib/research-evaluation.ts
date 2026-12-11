import {z} from 'zod';

export const forwardNotebook='notebooks/Spatiotemporal_Urban_Mobility_GNNs_Forward_Holiday_Validation.ipynb';
export const evaluationHorizons=[1,3,6,12,24] as const;
const finite=z.number().finite().nonnegative();
const integer=finite.int();
const name=z.string().min(1).max(180);
const split=z.enum(['train','val','test']);
const horizon=z.literal(evaluationHorizons);
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const basename=z.string().regex(/^[a-zA-Z0-9_.-]+$/).refine(s=>s!=='.'&&s!=='..');
export const requiredBundleFiles=['benchmark.csv','holiday_coverage.csv','holiday_calendar.csv','graph_audit.csv',
  'accuracy_efficiency_comparison.csv','holiday_residual_uncertainty.csv','training_manifest.json','graph_build.json'];
export const tableOnlyBundleFiles=['benchmark.csv','holiday_coverage.csv','holiday_calendar.csv','graph_validation.csv',
  'accuracy_efficiency_comparison.csv','holiday_residual_uncertainty.csv','graph_build.json'];
export const forwardRunSchema=z.object({
 schemaVersion:z.literal(1),protocol:z.literal('forward'),runId:z.string().regex(/^(?:t4-)?forward-2025-[a-zA-Z0-9]+$/),year:z.literal(2025),
 completedAt:z.iso.datetime({offset:true}),notebookPath:z.literal(forwardNotebook),
 splitMonths:z.object({train:z.array(z.number().int().min(1).max(12)),val:z.array(z.number().int().min(1).max(12)),test:z.array(z.number().int().min(1).max(12))}).strict(),
 horizons:z.array(horizon).length(5),baseHistory:z.literal(12),residualHistory:z.literal(168),residualWidth:z.literal(64),
 seeds:z.array(z.number().int()).min(3),models:z.array(name).length(18),selectedGnn:name,residualControl:z.literal('Seasonal residual (no graph)'),
 metrics:z.array(z.object({model:name,split:z.enum(['val','test']),subset:z.enum(['all','active','events','holiday','non_holiday']),horizon,cells:integer.positive(),mae:finite,rmse:finite,wmape:finite}).strict()).min(720).max(1000),
 coverage:z.array(z.object({split,horizon,holidayDays:integer,holidayHours:integer,eligibleOrigins:integer.positive(),
   eligibleHolidayTargets:integer,eligibleHolidayCells:integer,eligibleRegularCells:integer}).strict()).length(15),
 holidays:z.array(z.object({date:z.iso.date(),name,split,hours:integer.positive().max(24),processedPickups:finite}).strict()).min(1).max(40),
 graphs:z.array(z.object({graph:name,nodes:z.literal(263),edges:integer.max(34453),components:integer.positive().max(263),
   isolated_zones:z.string(),min_weight:finite,max_weight:finite}).strict()).length(4),
 graphConstruction:z.object({seconds:finite,scope:z.string().min(1)}).strict(),
 efficiency:z.array(z.object({model:name,parameters:integer.nullable(),fit_seconds:finite,cpu_median_ms:finite,cpu_p95_ms:finite,
   cpu_threads:z.literal(2),batch_size:z.literal(1),zones:z.literal(263),history_hours:z.number().int().positive(),artifact_bytes:integer,
   timing_scope:z.string().min(1)}).passthrough()).min(12).max(18),
 uncertainty:z.array(z.object({horizon,selectedGnn:name,control:name,blockDays:z.literal(7),replicates:integer.min(1800),seed:z.literal(42),
   maeReductionLower:z.number().finite(),maeReductionUpper:z.number().finite(),percentReductionLower:z.number().finite(),percentReductionUpper:z.number().finite()}).strict()).length(5),
 artifactHashes:z.array(z.object({path:basename,sha256:hash,bytes:integer.positive()}).strict()).min(7).max(100),
 bundleFiles:z.array(basename).min(7).max(8),environment:z.record(z.string(),z.string().max(300)),limitations:z.array(z.string().min(1).max(1000)).min(1).max(20),
}).strict().superRefine((run,ctx)=>{
 const fail=(message:string)=>ctx.addIssue({code:'custom',message});
 if(JSON.stringify(run.splitMonths)!==JSON.stringify({train:[1,2,3,4,5,6,7,8],val:[9,10],test:[11,12]}))fail('Expected the declared earlier-train, later-validation, later-test split');
 if(JSON.stringify(run.horizons)!==JSON.stringify(evaluationHorizons))fail('All five horizons must be present in order');
 if(new Set(run.models).size!==18||new Set(run.seeds).size!==run.seeds.length||!run.seeds.includes(42))fail('Models and seeds must be unique');
 const mandatory=['GRU (no graph)','LightGBM (no spatial features)','LightGBM + spatial lags',run.residualControl,
   'Residual Graph (OD + correlation)','Residual Graph (distance + OD)'];
 if(mandatory.some(m=>!run.models.includes(m)))fail('Required graph and graph-free controls are missing');
 const candidates=run.models.filter(m=>(m.startsWith('GCN-GRU')&&!m.includes('random'))||m.startsWith('Graph WaveNet')||m.startsWith('Residual Graph'));
 if(!candidates.includes(run.selectedGnn))fail('Selected GNN must be an eligible graph model');
 const keys=new Set<string>(),cells=new Map<string,number>();
 for(const row of run.metrics){
  const key=`${row.model}:${row.split}:${row.subset}:${row.horizon}`;
  if(keys.has(key)||!run.models.includes(row.model))fail('Duplicate metric key or unknown model');keys.add(key);
  if(row.rmse+1e-9<row.mae)fail('RMSE cannot be smaller than MAE on the same scored cells');
  const mask=`${row.split}:${row.subset}:${row.horizon}`;
  if(cells.has(mask)&&cells.get(mask)!==row.cells)fail('Models must use identical evaluation masks');cells.set(mask,row.cells);
 }
 for(const model of run.models)for(const s of ['val','test'])for(const subset of ['all','active','holiday','non_holiday'])for(const h of evaluationHorizons)
  if(!keys.has(`${model}:${s}:${subset}:${h}`))fail(`Missing ${model}/${s}/${subset}/${h}`);
 const means=new Map(candidates.map(model=>[model,run.metrics.filter(r=>r.model===model&&r.split==='val'&&r.subset==='all').reduce((n,r)=>n+r.mae,0)/5]));
 if((means.get(run.selectedGnn)??Infinity)>Math.min(...means.values())+1e-9)fail('Select the GNN using mean validation MAE, never test MAE');
 const coverageKeys=new Set<string>();
 for(const c of run.coverage){
  const k=`${c.split}:${c.horizon}`;if(coverageKeys.has(k))fail('Duplicate holiday coverage');coverageKeys.add(k);
  if(c.eligibleHolidayTargets>c.eligibleOrigins||c.eligibleHolidayCells>c.eligibleHolidayTargets*263||c.eligibleRegularCells>(c.eligibleOrigins-c.eligibleHolidayTargets)*263)fail('Impossible holiday coverage');
  const calendar=run.holidays.filter(d=>d.split===c.split);
  if(c.holidayDays!==calendar.length||c.holidayHours!==calendar.reduce((n,d)=>n+d.hours,0))fail('Holiday calendar and coverage disagree');
  if(c.split!=='train'){
   if(cells.get(`${c.split}:holiday:${c.horizon}`)!==c.eligibleHolidayCells||cells.get(`${c.split}:non_holiday:${c.horizon}`)!==c.eligibleRegularCells)fail('Holiday errors must use the audited masks');
   if(cells.get(`${c.split}:all:${c.horizon}`)!==c.eligibleHolidayCells+c.eligibleRegularCells)fail('Holiday and regular masks must cover all scored cells');
  }
 }
 for(const d of run.holidays){const month=Number(d.date.slice(5,7));if(!d.date.startsWith('2025-')||!run.splitMonths[d.split].includes(month))fail('Holiday date is in the wrong split');}
 if(new Set(run.holidays.map(d=>d.date)).size!==run.holidays.length)fail('Duplicate holiday date');
 const costNames=new Set<string>();
 for(const c of run.efficiency){if(!run.models.includes(c.model)||costNames.has(c.model)||c.cpu_p95_ms<c.cpu_median_ms)fail('Invalid or duplicate cost measurement');costNames.add(c.model);}
 for(const c of run.efficiency)if(!c.model.startsWith('LightGBM')&&(c.parameters===null||c.parameters===0))fail('Neural parameter counts must be measured');
 const measuredModels=run.models.filter(m=>m.startsWith('LightGBM')||m.startsWith('GRU')||m.startsWith('GCN-GRU')||m.startsWith('Graph WaveNet')||m.startsWith('Residual Graph')||m===run.residualControl);
 for(const model of measuredModels)if(!costNames.has(model))fail('Every neural and LightGBM model needs measured costs');
 for(const u of run.uncertainty)if(u.selectedGnn!==run.selectedGnn||u.control!==run.residualControl||u.maeReductionLower>u.maeReductionUpper||u.percentReductionLower>u.percentReductionUpper)fail('Invalid paired comparison interval');
 if(new Set(run.uncertainty.map(u=>u.horizon)).size!==5)fail('Intervals must cover each horizon once');
 if([...run.graphs.map(g=>g.graph)].sort().join('|')!==['Contiguity','Distance (kNN)','OD flow','Correlation'].sort().join('|'))fail('All four graph audits are required');
 for(const g of run.graphs)if(g.min_weight>g.max_weight)fail('Invalid graph weight range');
 if(new Set(run.artifactHashes.map(a=>a.path)).size!==run.artifactHashes.length)fail('Duplicate artifact hash');
 const files=[...run.bundleFiles].sort().join('|');
 const full=files===[...requiredBundleFiles].sort().join('|');
 const tablesOnly=files===[...tableOnlyBundleFiles].sort().join('|');
 if(!full&&!tablesOnly)fail('Incomplete or unsupported evidence bundle');
 if(full&&(run.artifactHashes.length<20||run.limitations.length<5))fail('The checkpoint-manifest export is incomplete');
 for(const file of run.bundleFiles)if(!run.artifactHashes.some(a=>a.path===file))fail('Missing evidence-file hash');
});
export type ForwardRun=z.infer<typeof forwardRunSchema>;
export type EvidenceVerification='checkpoint-manifest'|'tables-only';
export type ForwardSnapshot={status:'pending';run:null;source:null}|{status:'imported';run:ForwardRun;source:{sha256:string;path:string;importedAt:string;verification?:EvidenceVerification}};
