import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import source from '../data/forward-notebook-source.json';
import review from '../data/evaluations/forward-2025/source-review.json';
import {forwardNotebookLinks} from '../lib/forward-notebook-source';

test('the chronological Colab retains all supplied code and restores the exact complete notebook',()=>{
  const dir=mkdtempSync(join(tmpdir(),'forward-original-'));
  try {
    const output=join(dir,'complete-original.ipynb');
    const checked=spawnSync('python',['scripts/check-forward-notebook.py','--restore',output],{encoding:'utf8'});
    assert.equal(checked.status,0,checked.stderr);
    const original=readFileSync(output);
    assert.equal(original.length,review.notebook.bytes);
    assert.equal(createHash('sha256').update(original).digest('hex'),review.notebook.sha256);
    const notebook=JSON.parse(readFileSync(source.readable.path,'utf8'));
    assert.equal(notebook.cells.length,45);
    const code=notebook.cells.filter((cell:{cell_type:string})=>cell.cell_type==='code');
    assert.equal(code.length,36);assert.ok(code.every((cell:{execution_count:number|null})=>cell.execution_count!==null));
    assert.equal(createHash('sha256').update(code.map((cell:{source:string[]})=>cell.source.join('')).join('\n\n')).digest('hex'),review.notebook.codeSha256);
    assert.match(notebook.cells[17].source.join(''),/"train": list\(range\(1, 9\)\), "val": \[9, 10\], "test": \[11, 12\]/);
    assert.ok(forwardNotebookLinks.colab.includes(source.sourceCommit));
    assert.ok(forwardNotebookLinks.notebook.endsWith(source.readable.path));
  } finally {rmSync(dir,{recursive:true,force:true});}
});
