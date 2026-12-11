import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {forwardRunSchema,forwardNotebook} from '../lib/research-evaluation';
import NotebookEvaluations from '../components/notebook-evaluations';
import {forwardFixture,fixtureAttachment} from './forward-fixture';
import {companionDocuments} from '../lib/evaluation-documents';

test('forward import requires complete models, validation selection and consistent masks',()=>{
 assert.equal(forwardRunSchema.parse(forwardFixture()).metrics.length,900);
 const changes=[
  (r:ReturnType<typeof forwardFixture>)=>{r.splitMonths.train.push(12);},
  (r:ReturnType<typeof forwardFixture>)=>{r.metrics.pop();},
  (r:ReturnType<typeof forwardFixture>)=>{r.metrics.push(r.metrics[0]);},
  (r:ReturnType<typeof forwardFixture>)=>{r.metrics[0].cells++;},
  (r:ReturnType<typeof forwardFixture>)=>{r.metrics[0].mae=NaN;},
  (r:ReturnType<typeof forwardFixture>)=>{r.metrics[0].rmse=0;},
  (r:ReturnType<typeof forwardFixture>)=>{r.selectedGnn='GCN-GRU (distance graph)';},
  (r:ReturnType<typeof forwardFixture>)=>{r.coverage[0].eligibleHolidayTargets=100;},
  (r:ReturnType<typeof forwardFixture>)=>{r.holidays[0].split='test';},
  (r:ReturnType<typeof forwardFixture>)=>{r.artifactHashes[0].path='../model/forecast.onnx';},
  (r:ReturnType<typeof forwardFixture>)=>{r.efficiency.pop();},
  (r:ReturnType<typeof forwardFixture>)=>{r.uncertainty[0].control='GRU (no graph)';},
 ];
 for(const change of changes){const run=forwardFixture();change(run);assert.equal(forwardRunSchema.safeParse(run).success,false);}
});

test('pending and imported views keep notebook scores and application accuracy distinct',()=>{
 const pending=renderToStaticMarkup(createElement(NotebookEvaluations,{initialView:'forward',evidence:{status:'pending',run:null,source:null}}));
 assert.match(pending,/Forward results are awaiting import/);assert.ok(!pending.includes('3.301'));
 const run=forwardFixture();
 const html=renderToStaticMarkup(createElement(NotebookEvaluations,{initialView:'forward',evidence:{status:'imported',run,source:{path:'fixture',sha256:'a'.repeat(64),importedAt:run.completedAt}}}));
 for(const text of ['Completed result bundle imported','1.200','1.100','9.09% higher','Holiday coverage','95% paired seven-day block interval','does not establish current-date application accuracy']){
  assert.ok(html.includes(text),text);
 }
 assert.ok(!html.includes('3.301'));
 const docs=companionDocuments({status:'pending',run:null,source:null});assert.equal(docs.length,1);assert.match(docs[0].text,/No forward accuracy/);assert.match(docs[0].text,/Holiday balance is not guaranteed/);
});

test('CLI verifies attachment hashes, preserves original results and weights, and detects stale imports',()=>{
 const temp=mkdtempSync(join(tmpdir(),'research-import-'));
 const script=resolve('scripts/import-evaluation.ts'),loader=pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href;
 const runCli=(args:string[])=>spawnSync(process.execPath,['--import',loader,script,...args],{cwd:temp,encoding:'utf8'});
 try{
  mkdirSync(join(temp,dirname(forwardNotebook)),{recursive:true});writeFileSync(join(temp,forwardNotebook),'Notebook fixture');
  mkdirSync(join(temp,'data'),{recursive:true});writeFileSync(join(temp,'data/forward-evaluation.json'),JSON.stringify({status:'pending',run:null,source:null}));
  writeFileSync(join(temp,'data/research.json'),'original benchmark sentinel');mkdirSync(join(temp,'model'));writeFileSync(join(temp,'model/forecast.onnx'),'serving weight sentinel');
  mkdirSync(join(temp,'download'));const run=forwardFixture();
  for(const file of run.bundleFiles){
   const content=fixtureAttachment(run,file);
   writeFileSync(join(temp,'download',file),content);
   Object.assign(run.artifactHashes.find(a=>a.path===file)!,{sha256:createHash('sha256').update(content).digest('hex'),bytes:Buffer.byteLength(content)});
  }
  const input=join(temp,'download/website-run.json');writeFileSync(input,JSON.stringify(run));
  const imported=runCli([input]);assert.equal(imported.status,0,imported.stderr);assert.equal(runCli(['--check']).status,0);
  assert.equal(readFileSync(join(temp,'data/research.json'),'utf8'),'original benchmark sentinel');assert.equal(readFileSync(join(temp,'model/forecast.onnx'),'utf8'),'serving weight sentinel');
  const state=readFileSync(join(temp,'data/forward-evaluation.json'),'utf8');
  writeFileSync(join(temp,'download/benchmark.csv'),'Changed attachment');assert.notEqual(runCli([input]).status,0);assert.equal(readFileSync(join(temp,'data/forward-evaluation.json'),'utf8'),state);
  writeFileSync(join(temp,'data/evaluations/forward-2025/benchmark.csv'),'Changed committed attachment');assert.notEqual(runCli(['--check']).status,0);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('supplied T4 table-only evidence is verified without inventing a checkpoint manifest',async()=>{
 const {readEvaluationBundle,parseEvidenceCsv,verifyTable}=await import('../lib/evaluation-bundle');
 const {forwardFindings}=await import('../lib/forward-findings');
 const path=resolve('data/evaluations/forward-2025/website-run.json');
 const raw=JSON.parse(readFileSync(path,'utf8'));
 if(!raw.runId.startsWith('t4-'))return; // The disposable CI fixture exercises the other accepted format.
 await assert.rejects(readEvaluationBundle(path),/allow-table-only/);
 const {run,verification}=await readEvaluationBundle(path,{allowTableOnly:true});
 assert.equal(verification,'tables-only');assert.equal(run.metrics.length,900);
 const findings=forwardFindings(run);
 assert.ok(Math.abs(findings.parameterIncreasePercent-10.852) < .01);
 assert.ok(findings.cpuLatencyRatio>3&&findings.cpuLatencyRatio<3.1);
 assert.ok(findings.holiday24.increasePercent>7.65&&findings.holiday24.increasePercent<7.66);
 assert.ok(findings.rows[4].reductionPercent<.003);
 assert.ok(findings.rows[4].gnnRmse>findings.rows[4].controlRmse);
 assert.ok(findings.meanSpatialMae<findings.meanGnnMae);
 assert.deepEqual(parseEvidenceCsv('name,value\r\n"Graph, with ""quotes""",1\r\n'),[{name:'Graph, with "quotes"',value:'1'}]);
 assert.throws(()=>verifyTable('name,value\nexample,2\n',[{name:'example',value:1}],['name'],'fixture'),/values disagree/);
});

test('CSV values are checked even when an attachment has been rehashed',async()=>{
 const {readEvaluationBundle}=await import('../lib/evaluation-bundle');
 const temp=mkdtempSync(join(tmpdir(),'research-semantic-')),run=forwardFixture();
 try{
  for(const name of run.bundleFiles){
   let content=fixtureAttachment(run,name);
   if(name==='benchmark.csv')content=content.replace(',1.2,',',1.3,');
   writeFileSync(join(temp,name),content);
   Object.assign(run.artifactHashes.find(a=>a.path===name)!,{sha256:createHash('sha256').update(content).digest('hex'),bytes:Buffer.byteLength(content)});
  }
  const path=join(temp,'website-run.json');writeFileSync(path,JSON.stringify(run));
  await assert.rejects(readEvaluationBundle(path),/CSV and JSON values disagree/);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
