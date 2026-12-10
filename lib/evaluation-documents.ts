import snapshot from '@/data/forward-evaluation.json';
import type {ForwardSnapshot} from './research-evaluation';
import type {Document} from './types';

export function companionDocuments():Document[]{
 const state=snapshot as ForwardSnapshot;
 const url='https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks/blob/main/docs/TWO_NOTEBOOKS.md';
 const status:Document={id:'two-notebook-protocols',title:'Random-month holiday coverage and forward companion evaluation',kind:'research',url,
  text:JSON.stringify({published:'Original random-month 2025 study; February and September test months. Its saved scores remain separate.',
   rationale:'The random-month design was chosen to expose training to seasonal and holiday conditions across the year. Holiday balance is not guaranteed.',
   companionStatus:state.status,forwardSplit:'Train January–August; validate September–October; test November–December 2025.',
   coverage:'Only one year is available. Independent occurrences of each annual holiday cannot appear in every split.',
   interpretation:'The protocols use different test dates and residual widths. Numerical differences are not a controlled model improvement. Research import does not change serving weights or establish current-date accuracy.',
   result:state.status==='pending'?'No forward accuracy, holiday-error or cost results have been imported.':`Imported supplied run ${state.run.runId}, without independent retraining.`})};
 if(state.status==='pending')return [status];
 const run=state.run;
 const docs=run.models.map(model=>({id:`forward-result:${model}`,title:`Forward evaluation: ${model} · later-month and holiday errors`,kind:'research',url,
  text:JSON.stringify({runId:run.runId,model,testMonths:'November–December 2025',selectedGnn:run.selectedGnn,
   results:run.metrics.filter(r=>r.model===model&&r.split==='test'&&['all','holiday'].includes(r.subset)).map(({subset,horizon,mae,rmse,wmape,cells})=>({subset,horizon,mae,rmse,wmape,cells})),
   qualification:'Separate forward holdout; supplied completed export, not independently reproduced. Not current-date application accuracy.'})}));
 return [status,{id:'forward-holiday-coverage',title:'Forward holiday target coverage, graph cost and residual-control intervals',kind:'research',url,
  text:JSON.stringify({coverage:run.coverage.filter(c=>c.horizon===1),uncertainty:run.uncertainty,
   efficiency:run.efficiency.filter(c=>[run.selectedGnn,run.residualControl].includes(c.model)),limitations:run.limitations})},...docs];
}
