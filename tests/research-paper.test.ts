import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import paper from '../data/research-paper.json';
import research from '../data/research.json';
import Research from '../components/research';
import {paperDocuments} from '../lib/research-paper-documents';

test('the website supplies the complete original report and its nineteen references',()=>{
  const pdf=readFileSync('public'+paper.source.path);
  assert.equal(createHash('sha256').update(pdf).digest('hex'),paper.source.sha256);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,8);
  assert.equal(paper.source.pages,8);assert.equal(paper.source.figures,11);
  assert.deepEqual(paper.references.map(ref=>ref.id),Array.from({length:19},(_,i)=>i+1));
  const html=renderToStaticMarkup(createElement(Research));
  for(const text of [paper.title,...paper.authors,'Read full paper','Download paper PDF','Abstract','Research objectives','Literature review and research gap','Data and forecasting methodology','Four-token seasonal residual architecture','System architecture','System design and connected applications','Model comparison','Model complexity and computational cost','Study limitations and reproducibility','Conclusion and future work','Follow-up validation','References'])assert.ok(html.includes(text),text);
  assert.ok(!/professor|response to.*feedback/i.test(html));
  assert.ok(html.indexOf('Research objectives')<html.indexOf('Model comparison'));
  assert.ok(html.indexOf('id="paper-conclusion"')<html.indexOf('id="follow-up-validation"'));
  for(const ref of paper.references)assert.ok(html.includes(`id="paper-reference-${ref.id}"`));
  for(const path of ['/research/temporal-demand-profiles.webp','/research/spatial-graphs.webp','/research/residual-attention.webp'])assert.ok(readFileSync('public'+path).length>1000);
});

test('paper Table III retains original costs and keeps follow-up measurements separate',()=>{
  assert.deepEqual(paper.neuralCosts.map(row=>row.loggedEpochSeconds),[38.3,84,178.3,234.3,984.5,1452.7,1327.4]);
  for(const row of paper.neuralCosts){
    const name=row.model==='GCN-GRU (distance)'?'GCN-GRU (distance graph)':row.model;
    assert.equal(row.parameters,research.graphContribution.savedParameterCounts.find(model=>model.model===name)!.parameters);
  }
  const html=renderToStaticMarkup(createElement(Research));
  for(const text of ['178.0','196.6','500 trees','63 leaves','different timing scopes','Current-date estimate accuracy not established'])assert.ok(html.includes(text),text);
  for(const name of ['Google Colab','GitHub','Vercel','ONNX Runtime','Open-Meteo','MTA','NYC DOT','OSRM','Mapbox','Qwen','Supabase'])assert.ok(html.includes(name),name);
  const docs=paperDocuments();assert.equal(docs.length,5);
  assert.ok(docs.every(doc=>doc.text.length<5000&&doc.url===paper.source.path));
});
