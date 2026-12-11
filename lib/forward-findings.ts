import type {ForwardRun} from './research-evaluation';

export const forwardEvidenceLimits=[
 'This is one historical 2025 forward holdout, not measured accuracy for current-date website estimates.',
 'The supplied result tables were checked against their hashes and JSON values; training was not independently reproduced.',
 'A checkpoint manifest was not included in this T4 export, so checkpoint identity and linkage to serving weights are unverified.',
 'One held-out season and limited test holiday dates do not establish generalization to other seasons, years or all NYC events.',
 'Residual widths match at 64, but graph projections add parameters; the original random-month models use different widths and architecture details.',
 'Warm CPU inference timings use one origin, all zones, five horizons and two threads; they exclude loading, feature construction and network time and show substantial tail variability.',
 'LightGBM uses OpenCL GPU training and one-hot zone identities in this run; numeric max_bin is 255. Its input encoding differs from the earlier categorical baseline.',
 'The seven-day paired bootstrap describes this test period; these intervals do not quantify every source of future uncertainty.',
 'Archived weather and the availability of fresh observed pickup histories differ from a live serving pipeline.',
];
export function forwardVerification(run:ForwardRun){return run.bundleFiles.includes('training_manifest.json')?'checkpoint-manifest':'tables-only';}
export function remainingForwardLimits(run:ForwardRun){
 return [...new Set([...run.limitations,...forwardEvidenceLimits.filter((_,i)=>(i!==2||forwardVerification(run)==='tables-only')&&(i!==6||run.environment['LightGBM zone encoding']==='one-hot'))])];
}
export function forwardFindings(run:ForwardRun){
 const metric=(model:string,horizon:number,subset='all')=>run.metrics.find(r=>r.model===model&&r.split==='test'&&r.subset===subset&&r.horizon===horizon)!;
 const rows=run.horizons.map(horizon=>{
  const gnn=metric(run.selectedGnn,horizon),control=metric(run.residualControl,horizon);
  return {horizon,gnnMae:gnn.mae,controlMae:control.mae,absoluteReduction:control.mae-gnn.mae,
   reductionPercent:100*(1-gnn.mae/control.mae),gnnRmse:gnn.rmse,controlRmse:control.rmse};
 });
 const gnnCost=run.efficiency.find(c=>c.model===run.selectedGnn)!;
 const controlCost=run.efficiency.find(c=>c.model===run.residualControl)!;
 const spatialCost=run.efficiency.find(c=>c.model==='LightGBM + spatial lags')!;
 const mean=(model:string)=>run.horizons.reduce((sum,h)=>sum+metric(model,h).mae,0)/run.horizons.length;
 const holidayGnn=metric(run.selectedGnn,24,'holiday'),holidayControl=metric(run.residualControl,24,'holiday');
 return {rows,gnnCost,controlCost,spatialCost,
  parameterIncreasePercent:100*(gnnCost.parameters!/controlCost.parameters!-1),
  cpuLatencyRatio:gnnCost.cpu_median_ms/controlCost.cpu_median_ms,
  fitIncreasePercent:100*(gnnCost.fit_seconds/controlCost.fit_seconds-1),
  meanGnnMae:mean(run.selectedGnn),meanControlMae:mean(run.residualControl),meanSpatialMae:mean('LightGBM + spatial lags'),
  holiday24:{gnnMae:holidayGnn.mae,controlMae:holidayControl.mae,increasePercent:100*(holidayGnn.mae/holidayControl.mae-1)},
  verification:forwardVerification(run),limitations:remainingForwardLimits(run)};
}
