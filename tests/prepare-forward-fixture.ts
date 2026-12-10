// CI-only evidence exercises the post-training import path. Never publish these fixture files.
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {forwardFixture} from './forward-fixture';

const root=mkdtempSync(join(tmpdir(),'forward-browser-fixture-')),run=forwardFixture();
for(const name of run.bundleFiles){
 const content=name==='training_manifest.json'?JSON.stringify({split_months:run.splitMonths,horizons:run.horizons,model_files:{'fixture-0.pt':'a'.repeat(64)}}):'Implementation fixture only\n';
 writeFileSync(join(root,name),content);
 Object.assign(run.artifactHashes.find(a=>a.path===name)!,{sha256:createHash('sha256').update(content).digest('hex'),bytes:Buffer.byteLength(content)});
}
const path=join(root,'website-run.json');writeFileSync(path,JSON.stringify(run));
const result=spawnSync(process.execPath,['--import','tsx','scripts/import-evaluation.ts',path],{stdio:'inherit'});
if(result.status!==0)process.exit(result.status??1);
