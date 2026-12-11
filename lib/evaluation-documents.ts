import snapshot from '@/data/forward-evaluation.json';
import research from '@/data/research.json';
import type {ForwardSnapshot} from './research-evaluation';
import {forwardFindings,forwardVerification,remainingForwardLimits} from './forward-findings';
import type {Document} from './types';
import {forwardNotebookLinks,forwardNotebookSource} from './forward-notebook-source';

export function companionDocuments(state:ForwardSnapshot=snapshot as ForwardSnapshot):Document[]{
 const url='https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks/blob/main/docs/TWO_NOTEBOOKS.md';
 const status:Document={id:'two-notebook-protocols',title:'Random-month holiday coverage and forward companion evaluation',kind:'research',url,
  text:JSON.stringify({experiments:[
   {id:'published-random-month',label:'Published random-month study',design:'nonchronological',status:'saved benchmark imported',
    splitMonths:Object.fromEntries(research.experiment.splits.map(s=>[s.key,s.months])),
    splitDescription:Object.fromEntries(research.experiment.splits.map(s=>[s.key,s.period])),
    residualWidths:{graph:64,noGraph:48},source:research.notebook.path},
   {id:'forward-companion',label:'Forward companion',design:'chronological',status:state.status,
    splitMonths:{train:[1,2,3,4,5,6,7,8],val:[9,10],test:[11,12]},
    splitDescription:{train:'January–August 2025',val:'September–October 2025',test:'November–December 2025'},
    residualWidths:{graph:64,noGraph:64},
    result:state.status==='pending'?'No forward accuracy, holiday-error or cost results have been imported.':`Imported supplied run ${state.run.runId}, without independent retraining; ${forwardVerification(state.run)} verification.`}],
   rationale:'The random-month design was chosen to expose training to seasonal and holiday conditions across the year. Holiday balance is not guaranteed.',
   coverage:'Only one year is available. Independent occurrences of each annual holiday cannot appear in every split.',
   interpretation:'The protocols use different test dates and residual widths. Numerical differences are not a controlled model improvement. Research import does not change serving weights or establish current-date accuracy.'})};
 if(state.status==='pending')return [status];
 const run=state.run,findings=forwardFindings(run);
 const docs=run.models.map(model=>({id:`forward-result:${model}`,title:`Forward evaluation: ${model} · later-month and holiday errors`,kind:'research',url,
  text:JSON.stringify({runId:run.runId,model,testMonths:'November–December 2025',selectedGnn:run.selectedGnn,
   results:run.metrics.filter(r=>r.model===model&&r.split==='test'&&['all','holiday'].includes(r.subset)).map(({subset,horizon,mae,rmse,wmape,cells})=>({subset,horizon,mae,rmse,wmape,cells})),
   qualification:'Separate forward holdout; supplied completed export, not independently reproduced. Not current-date application accuracy.'})}));
 const sourceDocs:Document[]=run.runId===forwardNotebookSource.runId?[{
  id:'forward-notebook-source',title:'Chronological holiday validation: supplied Colab notebook and complete original archive',kind:'research',url:forwardNotebookLinks.notebook,
  text:JSON.stringify({runId:run.runId,links:forwardNotebookLinks,codeCells:forwardNotebookSource.codeCells,original:forwardNotebookSource.original,codeSha256:forwardNotebookSource.codeSha256,description:forwardNotebookSource.description})
 }]:[];
 return [status,...sourceDocs,{id:'forward-comparative-findings',title:'Forward experiment: seasonal residual control, spatial benefit and computational cost',kind:'research',url,
  text:JSON.stringify({protocol:'forward',runId:run.runId,testMonths:'November–December 2025',selectedOn:'mean validation MAE',selectedGnn:run.selectedGnn,
   residualControl:run.residualControl,comparison:findings.rows,parameterIncreasePercent:findings.parameterIncreasePercent,
   cpuLatencyRatio:findings.cpuLatencyRatio,holiday24:findings.holiday24,meanGnnMae:findings.meanGnnMae,meanSpatialMae:findings.meanSpatialMae,
   qualification:'Small short-horizon gains; essentially tied 24-hour all-cell MAE; worse 24-hour holiday error and RMSE. More parameters and slower local CPU inference than the residual control. LightGBM is more accurate on mean test MAE. Not a controlled improvement over the random-month run or measured current-date accuracy.',
   verification:findings.verification})},{id:'forward-holiday-coverage',title:'Forward holiday target coverage, graph cost and residual-control intervals',kind:'research',url,
  text:JSON.stringify({coverage:run.coverage.filter(c=>c.horizon===1),uncertainty:run.uncertainty,
   efficiency:run.efficiency.filter(c=>[run.selectedGnn,run.residualControl].includes(c.model)),limitations:remainingForwardLimits(run)})},...docs];
}
