import {readFile,writeFile,mkdir,copyFile,lstat,access} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import {forwardRunSchema,forwardNotebook,type ForwardSnapshot} from '../lib/research-evaluation';

const root=process.cwd(),statePath=join(root,'data/forward-evaluation.json');
const destination=join(root,'data/evaluations/forward-2025');
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
async function readBundle(path:string){
 const bytes=await readFile(path);if(bytes.length>2_000_000)throw Error('Research JSON exceeds 2 MB');
 const run=forwardRunSchema.parse(JSON.parse(bytes.toString()));
 for(const name of run.bundleFiles){
  const descriptor=run.artifactHashes.find(a=>a.path===name)!;
  const file=join(dirname(path),name),stat=await lstat(file);
  if(!stat.isFile()||stat.size>10_000_000)throw Error(`Invalid evidence attachment: ${name}`);
  const content=await readFile(file);
  if(content.length!==descriptor.bytes||sha(content)!==descriptor.sha256)throw Error(`Evidence attachment changed: ${name}`);
 }
 const manifest=JSON.parse(await readFile(join(dirname(path),'training_manifest.json'),'utf8'));
 if(JSON.stringify(manifest.split_months)!==JSON.stringify(run.splitMonths)||JSON.stringify(manifest.horizons)!==JSON.stringify(run.horizons))throw Error('Training manifest and result protocol disagree');
 for(const [name,digest] of Object.entries(manifest.model_files??{}))if(run.artifactHashes.find(a=>a.path===name)?.sha256!==digest)throw Error('Checkpoint hash and training manifest disagree');
 if(!Object.keys(manifest.model_files??{}).length)throw Error('No checkpoint hashes in the training manifest');
 return {run,bytes};
}
async function main(){
 await access(join(root,forwardNotebook));
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--check'){
  const state=JSON.parse(await readFile(statePath,'utf8')) as ForwardSnapshot;
  if(state.status==='pending'){
   if(state.run!==null||state.source!==null)throw Error('A pending run cannot contain result values');
   try{await access(join(destination,'website-run.json'));}catch{console.log('Companion evaluation: awaiting a trained result bundle.');return;}
   throw Error('An unimported result bundle exists. Run research:import before publishing.');
  }
  if(state.status!=='imported'||state.source.path!=='data/evaluations/forward-2025/website-run.json')throw Error('Invalid result source');
  const {run,bytes}=await readBundle(join(root,state.source.path));
  if(sha(bytes)!==state.source.sha256||JSON.stringify(run)!==JSON.stringify(state.run))throw Error('Imported research snapshot is stale');
  const download=await readFile(join(root,'public/research/forward-2025.json'));
  if(!download.equals(bytes))throw Error('Forward result download is stale');
  console.log(`Verified forward run ${run.runId}: ${run.models.length} models, ${run.metrics.length} metric rows.`);return;
 }
 if(args.length!==1||args[0].startsWith('--'))throw Error('Usage: npm run research:import -- /path/to/website-run.json');
 const input=resolve(args[0]),{run,bytes}=await readBundle(input);
 await mkdir(destination,{recursive:true});
 // Copy only the allowlisted research tables. Models, raw inputs and credentials stay outside GitHub.
 for(const name of run.bundleFiles){const target=join(destination,name);if(resolve(dirname(input),name)!==target)await copyFile(join(dirname(input),name),target);}
 await writeFile(join(destination,'website-run.json'),bytes);
 await mkdir(join(root,'public/research'),{recursive:true});
 await writeFile(join(root,'public/research/forward-2025.json'),bytes);
 const state:ForwardSnapshot={status:'imported',run,source:{path:'data/evaluations/forward-2025/website-run.json',sha256:sha(bytes),importedAt:new Date().toISOString()}};
 await writeFile(statePath,JSON.stringify(state,null,2)+'\n');
 console.log(`Imported ${run.models.length} models at ${run.horizons.join('/')} hours. Published random-month results and serving weights are unchanged.`);
}
main().catch(error=>{console.error(error instanceof Error?error.message:String(error));process.exitCode=1;});
