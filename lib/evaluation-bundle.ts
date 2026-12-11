import {readFile,lstat} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import {forwardRunSchema,type ForwardRun,type EvidenceVerification} from './research-evaluation';

export const sha256=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

// A small CSV reader handles quoted model names and CRLF exports without changing any values.
export function parseEvidenceCsv(text:string):Record<string,string>[] {
 const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
  if(closed&&c!==','&&c!=='\r'&&c!=='\n')throw Error('Unexpected content after a CSV quote');
  if(c==='"'){if(field||closed)throw Error('Unexpected CSV quote');quoted=true;}
  else if(c===','){row.push(field);field='';closed=false;}
  else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(v=>v!==''))rows.push(row);row=[];field='';closed=false;}
  else field+=c;
 }
 if(quoted)throw Error('Unclosed CSV quote');
 if(field||row.length||closed){row.push(field);rows.push(row);}
 const headers=rows.shift();
 if(!headers?.length||headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Invalid CSV headers');
 return rows.map(values=>{if(values.length!==headers.length)throw Error('CSV row width differs from its header');return Object.fromEntries(headers.map((h,i)=>[h,values[i]]));});
}

function sameValue(actual:string,expected:unknown):boolean{
 if(expected==null)return actual==='';
 if(typeof expected==='number'){const n=Number(actual);return actual.trim()!==''&&Number.isFinite(n)&&Math.abs(n-expected)<=1e-12*Math.max(1,Math.abs(expected));}
 if(typeof expected==='boolean')return actual.toLowerCase()===String(expected);
 return actual===String(expected);
}
export function verifyTable(text:string,records:object[],keys:string[],name:string){
 const rows=parseEvidenceCsv(text),expected=records as Record<string,unknown>[];
 if(rows.length!==expected.length)throw Error(`${name}: CSV and JSON row counts disagree`);
 const key=(r:Record<string,unknown>)=>JSON.stringify(keys.map(k=>String(r[k])));
 const byKey=new Map(rows.map(r=>[key(r),r]));
 if(byKey.size!==rows.length)throw Error(`${name}: duplicate CSV keys`);
 for(const record of expected){
  const actual=byKey.get(key(record));
  if(!actual||Object.keys(actual).some(k=>!Object.hasOwn(record,k))||Object.keys(record).some(k=>!Object.hasOwn(actual,k)||!sameValue(actual[k],record[k])))
   throw Error(`${name}: CSV and JSON values disagree`);
 }
}

export async function readEvaluationBundle(path:string,{allowTableOnly=false}={}){
 const bytes=await readFile(path);if(bytes.length>2_000_000)throw Error('Research JSON exceeds 2 MB');
 const run=forwardRunSchema.parse(JSON.parse(bytes.toString()));
 const verification:EvidenceVerification=run.bundleFiles.includes('training_manifest.json')?'checkpoint-manifest':'tables-only';
 if(verification==='tables-only'&&!allowTableOnly)throw Error('No checkpoint manifest supplied. Use --allow-table-only to import explicitly qualified table evidence.');
 const files=new Map<string,Buffer>();
 for(const name of run.bundleFiles){
  const descriptor=run.artifactHashes.find(a=>a.path===name)!;
  const file=join(dirname(path),name),stat=await lstat(file);
  if(!stat.isFile()||stat.size>10_000_000)throw Error(`Invalid evidence attachment: ${name}`);
  const content=await readFile(file);
  if(content.length!==descriptor.bytes||sha256(content)!==descriptor.sha256)throw Error(`Evidence attachment changed: ${name}`);
  files.set(name,content);
 }
 const tables:[string,object[],string[]][]=[
  ['benchmark.csv',run.metrics,['model','split','subset','horizon']],
  ['holiday_coverage.csv',run.coverage,['split','horizon']],['holiday_calendar.csv',run.holidays,['date']],
  [verification==='tables-only'?'graph_validation.csv':'graph_audit.csv',run.graphs,['graph']],
  ['accuracy_efficiency_comparison.csv',run.efficiency,['model']],['holiday_residual_uncertainty.csv',run.uncertainty,['horizon']],
 ];
 for(const [name,records,keys] of tables)verifyTable(files.get(name)!.toString('utf8'),records,keys,name);
 const graph=JSON.parse(files.get('graph_build.json')!.toString('utf8'));
 if(graph.seconds!==run.graphConstruction.seconds||graph.scope!==run.graphConstruction.scope)throw Error('Graph construction table and JSON disagree');
 if(verification==='checkpoint-manifest'){
  const manifest=JSON.parse(files.get('training_manifest.json')!.toString('utf8'));
  if(JSON.stringify(manifest.split_months)!==JSON.stringify(run.splitMonths)||JSON.stringify(manifest.horizons)!==JSON.stringify(run.horizons))throw Error('Training manifest and result protocol disagree');
  for(const [name,digest] of Object.entries(manifest.model_files??{}))if(run.artifactHashes.find(a=>a.path===name)?.sha256!==digest)throw Error('Checkpoint hash and training manifest disagree');
  if(!Object.keys(manifest.model_files??{}).length)throw Error('No checkpoint hashes in the training manifest');
 }
 return {run,bytes,verification};
}
