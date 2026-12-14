import research from '../data/research.json';
import paper from '../data/research-paper.json';
import {forwardNotebookLinks} from '../lib/forward-notebook-source';
import forwardSnapshot from '../data/forward-evaluation.json';
import type {ForwardSnapshot} from '../lib/research-evaluation';
import { test, expect } from '@playwright/test';
import { installStaticBuild } from './static-build';
const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
test.beforeEach(async({page})=>{
 if(process.env.TEST_STATIC_BUILD==='1')await installStaticBuild(page,new URL(baseUrl).origin);
});
test('Research presents the complete project paper, original figures and connected services',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('button',{name:'Research',exact:true}).click();
 await expect(page.getByRole('heading',{name:paper.title,exact:true})).toBeVisible();
 const contents=page.getByRole('navigation',{name:'Research contents'});
 await expect(contents.getByRole('link')).toHaveCount(8);
 await expect(contents).toHaveCSS('flex-direction','row');
 await expect(page.locator('.research-content')).not.toContainText(/professor|response to.*feedback/i);
 const pdf=await page.evaluate(async(path)=>{
  const response=await fetch(path),bytes=new Uint8Array(await response.arrayBuffer());
  return {status:response.status,type:response.headers.get('content-type'),size:bytes.length,header:new TextDecoder().decode(bytes.slice(0,5))};
 },paper.source.path);
 expect(pdf).toEqual({status:200,type:'application/pdf',size:4109269,header:'%PDF-'});
 await expect(page.getByRole('link',{name:'Download paper PDF'})).toHaveAttribute('download','Final-Report-Draft-Team-8.pdf');
 await page.getByText('Read the complete paper on this page',{exact:true}).click();
 await expect(page.locator('object[aria-label="Team 8 research paper, eight pages"]')).toHaveAttribute('data',paper.source.path);
 await page.getByText('Read the complete paper on this page',{exact:true}).click();
 await expect(page.locator('.paper-reader')).toHaveCount(0);
 await page.getByText('Literature review and research gap',{exact:true}).click();
 await expect(page.getByRole('heading',{name:'Strong baselines and residual correction'})).toBeVisible();
 for(const name of ['Paper Figure 2:','Paper Figure 3:','Paper Figure 7:']){
  const figure=page.getByRole('img',{name:new RegExp(name)});await figure.scrollIntoViewIfNeeded();
  await expect.poll(()=>figure.evaluate(image=>image instanceof HTMLImageElement&&image.naturalWidth)).toBeGreaterThan(1000);
 }
 await contents.getByRole('link',{name:'Connected services',exact:true}).click();
 const connections=page.getByRole('region',{name:'System design and connected applications'});
 for(const service of ['Google Colab','GitHub','Vercel','ONNX Runtime','Open-Meteo','MTA','NYC DOT','OSRM','Mapbox','Qwen','Supabase'])await expect(connections).toContainText(service);
 await expect(page.locator('.paper-references > li')).toHaveCount(19);
 await contents.getByRole('link',{name:'Overview',exact:true}).click();
 await page.screenshot({path:'test-results/paper-research-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});
 await expect(page.getByRole('heading',{name:paper.title,exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 await expect(page.locator('#primary-sidebar')).toBeHidden();
 await page.screenshot({path:'test-results/paper-research-mobile.png',animations:'disabled'});
});
test('two notebook views preserve their own result status and metrics',async({page})=>{
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('button',{name:'Research',exact:true}).click();
 const region=page.getByRole('region',{name:'Follow-up validation'});
 await expect(region).toContainText('does not guarantee holiday balance');
 const evidence=forwardSnapshot as ForwardSnapshot;
 await expect(region).toContainText(evidence.status==='pending'?'Awaiting trained results':'Completed result bundle imported');
 const tabs=region.getByRole('group',{name:'Notebook evaluation'});
 await tabs.getByRole('button',{name:'Forward companion',exact:true}).click();
 if(evidence.status==='pending'){
  await expect(region.getByRole('heading',{name:'Forward results are awaiting import'})).toBeVisible();
  await expect(region.getByRole('link',{name:'Training and GitHub integration guide'})).toHaveAttribute('href',/TWO_NOTEBOOKS\.md$/);
  await expect(region).not.toContainText('3.301');
 }else{
  await expect(region).toContainText(evidence.run.runId);
  await region.getByLabel('Forward horizon',{exact:true}).selectOption('24');
  await region.getByLabel('Forward subset',{exact:true}).selectOption('holiday');
  const expected=evidence.run.metrics.find(r=>r.model===evidence.run.selectedGnn&&r.split==='test'&&r.subset==='holiday'&&r.horizon===24)!;
  await expect(region.getByRole('table',{name:/Forward test errors/}).getByRole('row').filter({hasText:evidence.run.selectedGnn})).toContainText(expected.mae.toFixed(3));
 }
 await tabs.getByRole('button',{name:'Random months · published',exact:true}).click();
 await expect(region.getByRole('heading',{name:'Published random-month evidence'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Model comparison',exact:true})).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
test('historical evidence and estimate labels remain consistent across the application',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 await page.route('**/api/forecast',route=>route.fulfill({json:{mode:'estimate',model:'Website model',issuedAt:'2026-12-09T23:00:00Z',rows:[],historySource:'Historical weekly profile',message:'No current observed pickups.'}}));
 const failures:string[]=[];page.on('pageerror',error=>failures.push(error.message));
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const status=page.getByRole('region',{name:'What the website is estimating'});
 await expect(status).toContainText('Current-date demand estimate');await expect(status).toContainText('No current observed pickups');
 const gallery=page.getByRole('region',{name:'Forecast horizons'});
 await expect(gallery.locator('.gallery-comparison')).toContainText('2.91% lower');
 await gallery.getByRole('button',{name:'Inspect +24h, MAE 3.590'}).click();
 await expect(gallery.locator('.gallery-comparison')).toContainText('0.61% lower');
 await page.getByRole('button',{name:'Research',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Study limitations and reproducibility'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Follow-up validation'})).toBeVisible();
 await expect(page.getByText(forwardSnapshot.status==='pending'?'Awaiting trained results':'Completed result bundle imported',{exact:true})).toBeVisible();
 const comparison=page.getByRole('region',{name:'Incremental value of spatial graphs'});
 await expect(comparison).toContainText('73,641');await expect(comparison).toContainText('46,057');
 await page.getByRole('group',{name:'Research evaluation horizon'}).getByRole('button',{name:'+24h',exact:true}).click();
 await page.getByLabel('Error metric',{exact:true}).selectOption('rmse');
 await expect(page.locator('.control-comparison')).toContainText('higher');
 await page.getByLabel('Evaluation subset',{exact:true}).selectOption('events');
 await expect(page.locator('.control-comparison')).toContainText('Seasonal residual RMSE');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 expect(failures).toEqual([]);
});

test('unavailable demand status can be retried without hiding the historical accuracy qualification',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 let attempts=0;
 await page.route('**/api/forecast',route=>++attempts===1?route.fulfill({status:503,json:{error:'Fixture failure'}}):route.fulfill({json:{mode:'historical',model:'Replay fixture',issuedAt:'2025-02-07T23:00:00-05:00',rows:[],historySource:'Historical observations',message:'Replay fixture'}}));
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const status=page.getByRole('region',{name:'What the website is estimating'});
 await expect(status).toContainText('Demand status could not be checked');
 await status.getByRole('button',{name:'Retry demand status'}).click();
 await expect(status).toContainText('Historical demand replay');await expect(status).toContainText('not a current-date forecast');
});
test('departure choices appear in Trip costs and refresh the selected route, price and weather', async ({page}) => {
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 const requests:number[]=[];
 await page.route('**/api/fare',async route=>{
  const {horizon,pickup,dropoff}=route.request().postDataJSON();requests.push(horizon);
  const departure=new Date(Date.parse('2026-11-25T15:00:00Z')+horizon*3600000).toISOString();
  const hour={zoneId:pickup,zone:'Midtown Center',at:departure,fetchedAt:'2026-11-25T15:00:00Z',temperatureC:12-horizon,precipitationMm:horizon,snowfallCm:0,windKph:12,code:61,condition:'Light rain'};
  await route.fulfill({json:{total:20+horizon,maximum:20+horizon,planningMinimum:20+horizon,planningMaximum:25+horizon,
   departure,basis:'route',breakdown:[{label:'Initial charge',amount:3}],route:{miles:5,minutes:30,traffic:'departure-time'},
   weather:{state:'forecast',departure,source:'https://open-meteo.com/',pickup:hour,dropoff:{...hour,zoneId:dropoff,zone:'JFK Airport'}},
   weatherAdjustment:{state:'applied',source:'https://ops.fhwa.dot.gov/weather/roadimpact.htm',fareMinimum:22+horizon,fareMaximum:25+horizon,minutesMinimum:32,minutesMaximum:35},
  }});
 });
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Taxi demand forecast'})).toHaveCount(0);
 await expect(page.getByRole('group',{name:'Departure time'})).toHaveCount(0);
 await page.getByRole('button',{name:'Trip costs',exact:true}).click();
 await page.getByLabel('Pickup location',{exact:true}).selectOption('161');
 await page.getByLabel('Drop-off location',{exact:true}).selectOption('132');
 const total=page.locator('.trip-total');
 await expect(total).toContainText('$21.00');
 for(const hours of [1,3,6,12,24]){
  const button=page.getByRole('button',{name:`${hours} ${hours===1?'hour':'hours'} ahead`,exact:true});
  await button.click();await expect(button).toHaveAttribute('aria-pressed','true');
  await expect(total).toContainText(`$${20+hours}.00`);
  await expect(page.getByRole('heading',{name:'Weather at departure'})).toBeVisible();
  await expect(page.locator('.trip-weather')).toContainText(`Precipitation ${hours.toFixed(1)} mm`);
 }
 expect(requests).toEqual([1,3,6,12,24]);
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 for(const hours of [1,3,6,12,24])await expect(page.getByRole('button',{name:`${hours} ${hours===1?'hour':'hours'} ahead`,exact:true})).toBeVisible();
});

test('dashboard navigation, map selection, research, fares and source chat',async({page})=>{
 await page.route('**/api/chat',route=>route.fulfill({json:{mode:'sources',answer:'Archived model comparison [1].',citations:[{index:1,title:'Model comparison: best saved results',url:'https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks'}]}}));
 await page.goto((process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'));await expect(page.getByRole('heading',{name:'New York, your way.'})).toBeVisible();
 await page.getByLabel('Choose taxi zone').selectOption('132');await expect(page.getByText('Queens',{exact:true}).last()).toBeVisible();
 await page.getByRole('button',{name:'Research',exact:true}).click();await expect(page.getByRole('heading',{name:'Model comparison'})).toBeVisible();await expect(page.getByText('3.528',{exact:true})).not.toBeVisible();await page.getByText('Earlier results before preprocessing corrections',{exact:true}).click();await expect(page.getByText('3.528',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Trip costs',exact:true}).click();await page.getByLabel('Pickup location').selectOption('132');
 await page.getByLabel('Drop-off location').selectOption('161');
 await expect(page.getByRole('combobox')).toHaveCount(2);
 await expect(page.getByText('JFK–Manhattan flat fare',{exact:true})).toBeVisible();
 await expect(page.getByText('$70.00',{exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'Ask UrbanFlow',exact:true}).fill('Which model performed best?');await page.getByRole('button',{name:'Send question'}).click();await expect(page.getByText('Retrieved sources',{exact:true})).toBeVisible({timeout:30000});await expect(page.getByRole('link',{name:/Model comparison: best saved results/})).toBeVisible();
 await page.getByRole('button',{name:'Disruptions',exact:false}).first().click();await expect(page.getByRole('heading',{name:'Official disruption reports'})).toBeVisible();
});
test('custom questions, follow-ups and transcript survive navigation until New chat',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 const requests:{question:string;history:{role:string;body:string}[]}[]=[];
 await page.route('**/api/chat',async route=>{
  const input=route.request().postDataJSON();requests.push(input);
  const answer=requests.length===1?'A graph connects related objects.':'In a city, stations are nodes and tracks are edges.';
  await route.fulfill({contentType:'application/x-ndjson',body:[{type:'delta',text:answer.slice(0,10)},{type:'done',reply:{answer,mode:'general',notice:'General conversation.',citations:[]}}].map(event=>JSON.stringify(event)+'\n').join('')});
 });
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const question=page.getByRole('textbox',{name:'Ask UrbanFlow',exact:true});
 await question.fill('What is a graph neural network?');await question.press('Enter');
 const log=page.getByRole('log',{name:'Chat conversation'});
 await expect(log).toContainText('A graph connects related objects.');
 await question.fill('Explain it with a city example');await question.press('Enter');
 await expect(log).toContainText('stations are nodes');
 expect(requests[1].history).toEqual([{role:'user',body:'What is a graph neural network?'},{role:'assistant',body:'A graph connects related objects.'}]);
 await page.getByRole('button',{name:'Research',exact:true}).click();
 await expect(page.getByRole('log',{name:'Chat conversation'})).toContainText('stations are nodes');
 await page.getByRole('button',{name:'New chat',exact:true}).click();
 await expect(page.getByRole('log',{name:'Chat conversation'})).toHaveCount(0);
 await expect(page.getByRole('textbox',{name:'Ask UrbanFlow',exact:true})).toHaveValue('');
});
test('unconfigured private workspace explains setup without exposing personal content',async({page})=>{
 await page.route('**/api/account',route=>route.fulfill({json:{configured:false,authenticated:false}}));
 await page.goto(baseUrl+'/workspace');await expect(page.getByRole('heading',{name:'Sign in to your account'})).toBeVisible();
 await expect(page.getByText('Private storage has not been configured.',{exact:false})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Your knowledge'})).toHaveCount(0);
});
test('mobile layout fits viewport and navigation works',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto((process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Toggle navigation'}).click();await page.getByRole('button',{name:'Research',exact:true}).click();await expect(page.getByRole('heading',{name:'Graph diagnostics'})).toBeVisible();
});

test('Research filters actual five-horizon metrics and exposes event weaknesses',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();await page.getByRole('button',{name:'Research',exact:true}).click();
 await expect(page.getByRole('heading',{name:paper.title,exact:true})).toBeVisible();
 await page.getByRole('group',{name:'Research evaluation horizon'}).getByRole('button',{name:'+24h',exact:true}).click();
 await expect(page.locator('.research-selection')).toContainText('3.590');
 await expect(page.locator('.research-selection')).toContainText('Residual Graph (distance + OD)');
 await page.getByRole('group',{name:'Research evaluation horizon'}).getByRole('button',{name:'+1h',exact:true}).click();
 await page.getByLabel('Evaluation subset',{exact:true}).selectOption('events');
 await expect(page.locator('.research-selection')).toContainText('73.563');
 await expect(page.locator('.research-selection')).toContainText('Persistence (last hour)');
 await page.getByLabel('Error metric',{exact:true}).selectOption('wmape');
 await expect(page.locator('.research-selection')).toContainText('%');
 await page.getByLabel('Benchmark model').selectOption('GRU (no graph)');
 const profile=page.getByRole('region',{name:'Explore a model across forecast horizons'});
 await expect(profile.locator('tbody tr')).toHaveCount(5);
 await expect(profile.locator('caption')).toHaveText('GRU (no graph) · events · WMAPE');
});

test('opening planner carries the route into Trip costs, where departure controls update the request',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 await page.route('**/api/forecast',route=>route.fulfill({json:{mode:'unavailable',rows:[],message:'Unavailable in this test'}}));
 const requests:{pickup:number;dropoff:number;horizon:number}[]=[];
 await page.route('**/api/fare',route=>{requests.push(route.request().postDataJSON());return route.fulfill({status:503,json:{error:'Test routing service unavailable'}});});
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const world=page.locator('.city-world');
 const rotation=()=>world.evaluate(node=>getComputedStyle(node).getPropertyValue('--city-rotation').trim());
 const original=await rotation();
 await page.getByRole('button',{name:'Rotate city right',exact:true}).click();
 await expect.poll(rotation).not.toBe(original);
 await page.getByRole('button',{name:'Reset city view',exact:true}).click();
 await expect.poll(rotation).toBe(original);
 await page.getByRole('button',{name:'Pause city animation',exact:true}).click();
 await expect(page.getByRole('button',{name:'Play city animation',exact:true})).toBeVisible();
 await page.getByLabel('Pickup zone',{exact:true}).selectOption('132');
 await page.getByLabel('Drop-off zone',{exact:true}).selectOption('161');
 await expect(page.getByRole('group',{name:'Departure time'})).toHaveCount(0);
 expect(requests).toEqual([]);
 await page.getByRole('button',{name:'See trip estimate',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Estimate your yellow taxi fare'})).toBeVisible();
 await expect(page.getByLabel('Pickup location',{exact:true})).toHaveValue('132');
 await expect(page.getByLabel('Drop-off location',{exact:true})).toHaveValue('161');
 await expect.poll(()=>requests).toEqual([{pickup:132,dropoff:161,horizon:1}]);
 await page.getByRole('button',{name:'24 hours ahead',exact:true}).click();
 await expect(page.getByRole('button',{name:'24 hours ahead',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect.poll(()=>requests).toEqual([{pickup:132,dropoff:161,horizon:1},{pickup:132,dropoff:161,horizon:24}]);
});

test('search works with the keyboard, selects actual zones and filters source reports',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[{id:'test-alert',source:'MTA',title:'Test service changes',description:'Test source report',kind:'subway',borough:'Network-wide',severity:'low',start:null,end:null,latitude:null,longitude:null,routes:['A'],url:'https://www.mta.info/alerts',fetchedAt:'2026-11-26T00:00:00Z'}],feeds:[],fetchedAt:'2026-11-26T00:00:00Z'}}));
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('button',{name:'Search zones, reports, and pages'}).click();
 const dialog=page.getByRole('dialog',{name:'Search UrbanFlow'});
 const input=dialog.getByRole('textbox',{name:'Search UrbanFlow'});
 await input.fill('JFK');await input.press('ArrowDown');await page.keyboard.press('Enter');
 await expect(dialog).toHaveCount(0);
 await expect(page.getByLabel('Choose taxi zone',{exact:true})).toHaveValue('132');
 await expect(page.getByLabel('Pickup zone',{exact:true})).toHaveValue('132');
 await page.keyboard.press('Control+k');
 await dialog.getByRole('textbox',{name:'Search UrbanFlow'}).fill('service changes');
 await dialog.getByRole('button',{name:'Test service changes MTA',exact:true}).click();
 await expect(page.getByLabel('Search reports',{exact:true})).toHaveValue('Test service changes');
 await expect(page.getByRole('heading',{name:'Test service changes',exact:true})).toBeVisible();
 const trigger=page.getByRole('button',{name:'Search zones, reports, and pages'});
 await trigger.click();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
});

test('quick planner prevents an identical route and keeps mobile controls within the viewport',async({page})=>{
 await page.route('**/api/alerts',route=>route.fulfill({json:{incidents:[],feeds:[],fetchedAt:''}}));
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByLabel('Drop-off zone',{exact:true}).selectOption('161');
 await expect(page.getByRole('button',{name:'See trip estimate',exact:true})).toBeDisabled();
 await expect(page.getByRole('alert').filter({hasText:'Choose a different drop-off zone'})).toBeVisible();
 await page.getByLabel('Drop-off zone',{exact:true}).selectOption('132');
 await page.getByRole('button',{name:'Swap pickup and drop-off',exact:true}).click();
 await expect(page.getByLabel('Pickup zone',{exact:true})).toHaveValue('132');
 await expect(page.getByLabel('Drop-off zone',{exact:true})).toHaveValue('161');
 expect(await page.locator('.city-flow').evaluate(element=>getComputedStyle(element).animationName)).toBe('none');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Toggle navigation'}).click();
 await expect(page.getByRole('button',{name:'Toggle navigation'})).toHaveAttribute('aria-expanded','true');
 await page.getByRole('button',{name:'Research',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Graph diagnostics'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

test('forecast towers display the selected model and horizon benchmark', async ({page}) => {

 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const gallery = page.getByRole('region', {name:'Forecast horizons'});
 const model = 'GRU (no graph)';
 const score = research.results.rows.find(row => row.model === model && row.subset === 'all' && row.horizon === 12)!.mae.toFixed(3);
 await gallery.getByLabel('Compare a model').selectOption(model);
 const tower = gallery.getByRole('button', {name:`Inspect +12h, MAE ${score}`});
 await tower.focus();
 await tower.press('Enter');
 await expect(tower).toHaveAttribute('aria-pressed','true');
 await expect(gallery.locator('.gallery-reading strong')).toHaveText(score);
 await gallery.getByRole('button', {name:'Explore the full benchmark'}).click();
 await expect(page.getByRole('heading', {name:'Model comparison'})).toBeVisible();
});

test('route presets fill both zones and keep manual choices editable', async ({page}) => {
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 const shortcut=page.getByRole('button',{name:'Midtown → Brooklyn Heights'});
 await shortcut.click();
 await expect(page.getByLabel('Pickup zone',{exact:true})).toHaveValue('161');
 await expect(page.getByLabel('Drop-off zone',{exact:true})).toHaveValue('33');
 await expect(shortcut).toHaveAttribute('aria-pressed','true');
 await page.getByLabel('Pickup zone',{exact:true}).selectOption('132');
 await expect(shortcut).toHaveAttribute('aria-pressed','false');
});

test('Research traces directed connections and distinguishes feed results from design paths', async ({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/forecast',route=>route.fulfill({json:{mode:'live',rows:[]}}));
 await page.route('**/api/alerts',route=>route.fulfill({json:{
   incidents:[],fetchedAt:'2026-12-01T15:00:00Z',
   feeds:[{source:'MTA',state:'live',fetchedAt:'2026-12-01T15:00:00Z'},
          {source:'NYC DOT',state:'unavailable',fetchedAt:'2026-12-01T15:00:00Z'}]
 }}));
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('button',{name:'Research',exact:true}).click();
 const region=page.getByRole('region',{name:'System architecture'});
 await region.getByRole('button',{name:'Inspect Forecast service'}).click();
 await region.getByRole('button',{name:'Trace Forecasting'}).click();
 await expect(region.getByRole('button',{name:'Inspect External provider'})).toBeVisible();
 await expect(region).toContainText('Observed-input forecast');
 await region.getByRole('button',{name:'Transit & roads',exact:true}).click();
 await expect(region.locator('.architecture-wire.verified')).toHaveCount(1);
 await expect(region.locator('.architecture-wire.down')).toHaveCount(1);
 await expect(region.locator('.architecture-readings')).toContainText('NYC DOT Feed unavailable');
 const alerts=region.getByRole('button',{name:'Inspect Alerts API'});
 await alerts.focus();
 await page.keyboard.press('Enter');
 const edges=region.getByRole('list',{name:'Connections for Alerts API'});
 for(const text of ['From MTA alerts','From NYC DOT','To Dashboard'])await expect(edges).toContainText(text);
 await expect(region.locator('.architecture-pulse')).toHaveCSS('animation-name','none');
 await page.setViewportSize({width:390,height:844});
 await region.getByRole('button',{name:'Private workspace',exact:true}).click();
 await region.getByRole('button',{name:'Inspect PostgreSQL'}).click();
 await expect(region.getByRole('list',{name:'Connections for PostgreSQL'})).toContainText('To Hybrid retrieval');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

test('Research presents the paper architecture and experiment months', async ({page})=>{
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Inside the forecast'})).toHaveCount(0);
 await page.getByRole('button',{name:'Research',exact:true}).click();
 const architecture=page.getByRole('region',{name:'System architecture'});
 await expect.poll(()=>architecture.locator('img').evaluate(image=>image instanceof HTMLImageElement && image.naturalWidth)).toBe(1670);
 await architecture.getByText('Online forecasting, mobility APIs and assistant',{exact:true}).click();
 await expect(architecture.getByText('Routes and fares.',{exact:true})).toBeVisible();
 const calendar=page.getByRole('region',{name:'2025 experiment calendar'});
 await calendar.getByRole('button',{name:'May 2025, Validation'}).focus();
 await page.keyboard.press('Enter');
 await expect(calendar.getByRole('heading')).toHaveText('May · Validation');
 await expect(calendar).toContainText('May, Nov 2025');
 await expect(calendar).toContainText('1,082');
});

test('follow-up findings show tradeoffs and holiday errors on desktop and mobile',async({page})=>{
 const evidence=forwardSnapshot as ForwardSnapshot;
 if(evidence.status!=='imported'||!evidence.run.runId.startsWith('t4-'))return;
 await page.goto(baseUrl);
 await page.locator('#primary-sidebar').getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('button',{name:'Research',exact:true}).click();
 await page.getByText('Cross-experiment findings and accuracy–cost tradeoffs',{exact:true}).click();
 const response=page.getByRole('region',{name:'Comparative findings across experiments'});
 await expect(response).toContainText('83,673');await expect(response).toContainText('75,481');
 await expect(response).toContainText('10.85%');await expect(response).toContainText('3.08×');
 await expect(response).toContainText('0.0026%');await expect(response).toContainText('7.66% higher');
 await expect(response).toContainText('no checkpoint manifest');
 const evaluation=page.getByRole('region',{name:'Follow-up validation'});
 await expect(evaluation.getByRole('heading',{name:'Forward holdout · November–December 2025'})).toBeVisible();
 await expect(evaluation.getByRole('link',{name:'Open chronological notebook in Colab'})).toHaveAttribute('href',forwardNotebookLinks.colab);
 await expect(evaluation.getByRole('link',{name:'Complete original notebook archive'})).toHaveAttribute('href',forwardNotebookLinks.archive);
 await evaluation.getByLabel('Forward horizon',{exact:true}).selectOption('24');
 await evaluation.getByLabel('Forward subset',{exact:true}).selectOption('holiday');
 await expect(evaluation.locator('.forward-control')).toContainText('7.66% higher');
 await evaluation.getByLabel('Forward subset',{exact:true}).selectOption('all');
 await expect(evaluation).toContainText('[-0.086, 0.065]');
 await evaluation.getByRole('button',{name:'Random months · published'}).click();
 await expect(evaluation.getByRole('heading',{name:'Published random-month evidence'})).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
