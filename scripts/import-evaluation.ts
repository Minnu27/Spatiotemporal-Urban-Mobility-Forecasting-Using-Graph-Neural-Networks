import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {sha256 as sha,readEvaluationBundle as readBundle} from '../lib/evaluation-bundle';
import {forwardNotebook,type ForwardSnapshot} from '../lib/research-evaluation';

const root=process.cwd(),statePath=join(root,'data/forward-evaluation.json');
const destination=join(root,'data/evaluations/forward-2025');
async function main(){
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--check'){
  const state=JSON.parse(await readFile(statePath,'utf8')) as ForwardSnapshot;
  if(state.status==='pending'){
   if(state.run!==null||state.source!==null)throw Error('A pending run cannot contain result values');
   try{await access(join(destination,'website-run.json'));}catch{console.log('Companion evaluation: awaiting a trained result bundle.');return;}
   throw Error('An unimported result bundle exists. Run research:import before publishing.');
  }
  if(state.status!=='imported'||state.source.path!=='data/evaluations/forward-2025/website-run.json')throw Error('Invalid result source');
  const {run,bytes,verification}=await readBundle(join(root,state.source.path),{allowTableOnly:state.source.verification==='tables-only'});
  if(state.source.verification&&state.source.verification!==verification)throw Error('Result verification status is stale');
  if(sha(bytes)!==state.source.sha256||JSON.stringify(run)!==JSON.stringify(state.run))throw Error('Imported research snapshot is stale');
  const download=await readFile(join(root,'public/research/forward-2025.json'));
  if(!download.equals(bytes))throw Error('Forward result download is stale');
  console.log(`Verified forward run ${run.runId}: ${run.models.length} models, ${run.metrics.length} metric rows.`);return;
 }
 const allowTableOnly=args.includes('--allow-table-only'),inputs=args.filter(a=>a!=='--allow-table-only');
 if(inputs.length!==1||inputs[0].startsWith('--')||args.length!==inputs.length+Number(allowTableOnly))throw Error('Usage: npm run research:import -- [--allow-table-only] /path/to/website-run.json');
 await access(join(root,forwardNotebook));
 const input=resolve(inputs[0]),{run,bytes,verification}=await readBundle(input,{allowTableOnly});
 await mkdir(destination,{recursive:true});
 // Copy only the allowlisted research tables. Models, raw inputs and credentials stay outside GitHub.
 for(const name of run.bundleFiles){const target=join(destination,name);if(resolve(dirname(input),name)!==target)await copyFile(join(dirname(input),name),target);}
 await writeFile(join(destination,'website-run.json'),bytes);
 await mkdir(join(root,'public/research'),{recursive:true});
 await writeFile(join(root,'public/research/forward-2025.json'),bytes);
 const state:ForwardSnapshot={status:'imported',run,source:{path:'data/evaluations/forward-2025/website-run.json',sha256:sha(bytes),importedAt:new Date().toISOString(),verification}};
 await writeFile(statePath,JSON.stringify(state,null,2)+'\n');
 console.log(`Imported ${run.models.length} models at ${run.horizons.join('/')} hours. Published random-month results and serving weights are unchanged.`);
}
main().catch(error=>{console.error(error instanceof Error?error.message:String(error));process.exitCode=1;});
