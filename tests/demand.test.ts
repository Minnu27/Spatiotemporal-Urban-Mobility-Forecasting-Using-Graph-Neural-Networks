import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { GET } from '../app/api/demand/route';
import { demandCalendar, getOnnxDemand } from '../lib/onnx-demand';
import { demandTotals, demandZones, validateDemandDate, type DemandDay } from '../lib/demand-types';
import metadata from '../model/random-months/metadata.json';
import profile from '../model/random-months/reference-profile.json';
import provenance from '../model/random-months/provenance.json';
import results from '../data/random-months-results.json';
import forward from '../data/forward-notebook-source.json';
import zones from '../data/zones.json';
import fixture from './fixtures/demand-day.json';
import { DemandAbout } from '../components/demand-dashboard';
const hash = (path:string) => createHash('sha256').update(readFileSync(path)).digest('hex');

test('runnable trained notebooks retain every code cell, log and table, with verified lossless originals', () => {
  assert.deepEqual(readdirSync('notebooks').filter(name=>name.endsWith('.ipynb')).sort(), ['NYC_Taxi_T4_Forward_Holiday_Validation.ipynb','Spatiotemporal_Urban_Mobility_GNNs_Random_Months.ipynb']);
  assert.equal(hash(results.path), results.sha256);
  assert.equal(hash(forward.readable.path), forward.readable.sha256);
  assert.match(execFileSync('python',['scripts/check-demand-notebook.py','--check'],{encoding:'utf8'}),/Verified exact original/);
  const notebook = JSON.parse(readFileSync(results.path, 'utf8'));
  for (const index of [39,40,41,42,44,45,47,48]) assert.ok(notebook.cells[index].outputs.length > 0);
  assert.ok(notebook.cells[47].source.join('').includes('gr.Tab("Forecast")'));
  assert.equal(results.rows.length, 162);
  assert.deepEqual(results.rows.filter(row=>row.model===results.selectedModel&&row.subset==='all').map(row=>row.mae), [3.152,3.356,3.517]);
});

test('the new ONNX graph runs all six direct outputs with the bundled reference and pins preprocessing provenance', async () => {
  assert.equal(hash('model/random-months/forecast.onnx'), metadata.onnx_sha256);
  assert.equal(hash('model/random-months/reference-profile.json'), metadata.reference_profile_sha256);
  assert.equal(metadata.notebook_sha256, results.originalSha256);
  assert.equal(provenance.checkpointMatchesSuppliedTrainingManifest, true);
  assert.equal(provenance.independentRetraining, false);
  assert.ok(provenance.parity.every(row => row.maximumAbsolutePickupsDifference < .001));
  assert.ok(provenance.checkpointOnnxParity.every(row => row.maxAbsoluteScaledLogDifference < .00001));
  const session = await InferenceSession.create('model/random-months/forecast.onnx', { intraOpNumThreads:2 });
  try {
    const ctx = Array.from({length:168},(_,i)=>[...demandCalendar(Date.UTC(2026,11,6)+i*3600000),0,0,0,0,0]);
    const { pickups } = await session.run({ demand:new Tensor('float32',Float32Array.from(profile.rows.flat()),[1,168,263]), context:new Tensor('float32',Float32Array.from(ctx.flat()),[1,168,14]) });
    assert.deepEqual(pickups.dims, [1,6,263]);
    assert.ok(Array.from(pickups.data as Float32Array).every(n => Number.isFinite(n)&&n>=0));
  } finally { await session.release(); }
});

test('daily inference returns 24 forecasts for 263 zones and explicitly identifies unavailable weather', async context => {
  context.mock.method(globalThis, 'fetch', async () => { throw Error('Offline test'); });
  const day = await getOnnxDemand('2026-12-13');
  assert.equal(day.source,'onnx'); assert.equal(day.predictions.length,24);
  assert.ok(day.predictions.every(row=>row.length===263&&row.every(n=>Number.isFinite(n)&&n>=0)));
  assert.match(day.summary,/training-period averages used/);
  assert.match(day.qualification,/recursive/);
  assert.notDeepEqual(day.predictions,day.typical);
  const totals=demandTotals(day),rows=demandZones(day,zones);
  assert.ok(Math.abs(rows.reduce((sum,row)=>sum+row.forecast,0)-totals.total)<.001);
  assert.ok(totals.total>0&&totals.normal>0);
});

test('date validation uses New York local time, rejects invalid days and enforces the notebook date window', async () => {
  const now = new Date('2026-12-14T02:00:00Z');
  assert.equal(validateDemandDate('2026-12-27',now),'2026-12-27');
  for (const date of ['2026-12-28','2026-10-13','2026-02-30','wrong']) assert.throws(()=>validateDemandDate(date,now));
  const response = await GET(new Request('https://example.test/api/demand?date=not-a-date'));
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/YYYY-MM-DD/);
});

test('normal-day differences and About accuracy use the current run rather than the older five-horizon paper', () => {
  const day=fixture as DemandDay, totals=demandTotals(day), rows=demandZones(day,zones);
  assert.equal(rows.length,263);assert.equal(new Set(rows.map(row=>row.id)).size,263);
  assert.equal(totals.forecast.length,24);assert.ok(totals.peakHour>=0&&totals.peakHour<24);
  const html=renderToStaticMarkup(createElement(DemandAbout));
  assert.ok(html.includes('3.152'));assert.ok(html.includes('3.356'));assert.ok(html.includes('3.517'));
  assert.ok(!html.includes('3.301'));assert.ok(html.includes('November'));
});
