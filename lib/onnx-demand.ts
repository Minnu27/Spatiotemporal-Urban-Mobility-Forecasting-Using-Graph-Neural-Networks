import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { z } from 'zod';
import { fetchJson } from './http';
import { isModelHoliday } from './model-calendar';
import { nyDate, type DemandDay } from './demand-types';
import source from '@/data/demand-source.json';

const wxKeys = ['temperature_2m', 'precipitation', 'snowfall', 'wind_speed_10m'] as const;
const columns = ['hour_sin','hour_cos','dow_sin','dow_cos','is_weekend','is_holiday','pre_holiday','post_holiday','dst_flag',...wxKeys,'is_raining'];
const scale = z.object({ mean: z.number().finite(), std: z.number().finite().positive() });
const metadataSchema = z.object({ format: z.literal('raw-counts-v1'), model: z.string(), history_hours: z.literal(168),
  horizons: z.array(z.number().int().positive()).length(6), context_columns: z.array(z.string()).length(14),
  zones: z.array(z.object({ id: z.number().int().min(1).max(263) })).length(263),
  notebook_sha256: z.string().regex(/^[a-f0-9]{64}$/), onnx_sha256: z.string().regex(/^[a-f0-9]{64}$/), reference_profile_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  weather_scaling: z.object({ temperature_2m: scale, precipitation: scale, snowfall: scale, wind_speed_10m: scale }),
});
const profileSchema = z.object({ source: z.string(), reference_end: z.string(), zone_ids: z.array(z.number().int()).length(263),
  rows: z.array(z.array(z.number().finite().nonnegative()).length(263)).length(168) });
const directory = join(process.cwd(), 'model/random-months');
let loaded: ReturnType<typeof load> | undefined;
async function load() {
  const metadata = metadataSchema.parse(JSON.parse(await readFile(join(directory, 'metadata.json'), 'utf8')));
  const profileBytes = await readFile(join(directory, 'reference-profile.json'));
  const profile = profileSchema.parse(JSON.parse(profileBytes.toString('utf8')));
  const model = await readFile(join(directory, 'forecast.onnx'));
  if (metadata.notebook_sha256 !== source.notebookSha256 ||
      createHash('sha256').update(profileBytes).digest('hex') !== metadata.reference_profile_sha256 ||
      createHash('sha256').update(model).digest('hex') !== metadata.onnx_sha256 ||
      JSON.stringify(metadata.context_columns) !== JSON.stringify(columns) ||
      JSON.stringify(metadata.horizons) !== JSON.stringify([1,2,3,4,5,6]) ||
      new Set(profile.zone_ids).size !== 263 ||
      JSON.stringify(profile.zone_ids) !== JSON.stringify(metadata.zones.map(zone => zone.id))) {
    throw Error('The random-month ONNX bundle does not match its experiment or input contract.');
  }
  const session = await InferenceSession.create(model, { executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1 });
  return { metadata, profile, session };
}

function holiday(at: number) {
  const d = new Date(at), m = d.getUTCMonth() + 1, day = d.getUTCDate();
  // holidays.US includes the actual fixed date as well as its observed date.
  return Number(isModelHoliday(d.getUTCFullYear(), m, day) || [[1,1],[6,19],[7,4],[11,11],[12,25]].some(([a,b]) => m === a && day === b));
}
export function demandCalendar(at: number) {
  // at encodes a New York local clock label, matching the notebook's naive index.
  const d = new Date(at), hour = d.getUTCHours(), dow = (d.getUTCDay() + 6) % 7;
  const day = d.getUTCDate(), month = d.getUTCMonth() + 1;
  const dst = Number(d.getUTCDay() === 0 && ((month === 3 && day >= 8 && day <= 14 && hour === 2) || (month === 11 && day <= 7 && hour === 1)));
  return [Math.sin(2*Math.PI*hour/24), Math.cos(2*Math.PI*hour/24), Math.sin(2*Math.PI*dow/7), Math.cos(2*Math.PI*dow/7), Number(dow >= 5), holiday(at), holiday(at+86_400_000), holiday(at-86_400_000), dst];
}

export async function getOnnxDemand(date: string): Promise<DemandDay> {
  loaded ??= load().catch(error => { loaded = undefined; throw error; });
  const { metadata, profile, session } = await loaded;
  const times = Array.from({ length: 192 }, (_, i) => Date.parse(`${date}T00:00:00Z`) + (i-168)*3_600_000);
  const typical = times.map(at => { const d = new Date(at); return profile.rows[((d.getUTCDay()+6)%7)*24+d.getUTCHours()]; });
  let weatherSource = 'Open-Meteo hourly forecast';
  let wx: number[][];
  try {
    const historic = date < nyDate(new Date(Date.now()-5*86_400_000));
    const endpoint = historic ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    const url = new URL(endpoint);
    url.search = new URLSearchParams({ latitude: '40.7128', longitude: '-74.006', hourly: wxKeys.join(','), timezone: 'America/New_York',
      start_date: new Date(times[0]).toISOString().slice(0,10), end_date: date, temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm' }).toString();
    const hourly = z.object({ hourly: z.object({ time: z.array(z.string()), temperature_2m: z.array(z.number().nullable()),
      precipitation: z.array(z.number().nullable()), snowfall: z.array(z.number().nullable()), wind_speed_10m: z.array(z.number().nullable()) }) }).parse(await fetchJson(url.toString(), {}, 200_000, 8000)).hourly;
    wx = times.map(at => { const index = hourly.time.indexOf(new Date(at).toISOString().slice(0,16));
      const row = wxKeys.map(key => hourly[key][index]);
      if (row.some(v => v == null || !Number.isFinite(v))) throw Error('Weather does not cover every input hour.');
      return row as number[];
    });
    if (historic) weatherSource = 'Open-Meteo historical weather';
  } catch {
    wx = times.map(() => wxKeys.map(key => metadata.weather_scaling[key].mean));
    weatherSource = 'Weather unavailable; training-period averages used';
  }
  const context = times.map((at, i) => [...demandCalendar(at), ...wxKeys.map((key, j) => (wx[i][j]-metadata.weather_scaling[key].mean)/metadata.weather_scaling[key].std), Number(wx[i][1] > 0.1)]);
  const window = typical.slice(0,168).map(row => [...row]), predictions: number[][] = [];
  for (let k = 0; k < 24; k++) {
    const output = await session.run({ demand: new Tensor('float32', Float32Array.from(window.slice(-168).flat()), [1,168,263]),
      context: new Tensor('float32', Float32Array.from(context.slice(k,k+168).flat()), [1,168,14]) });
    const pickups = output.pickups;
    if (!pickups || pickups.dims.join(',') !== '1,6,263' || !(pickups.data instanceof Float32Array) || pickups.data.some(n => !Number.isFinite(n) || n < 0)) throw Error('Invalid random-month prediction tensor.');
    const next = Array.from(pickups.data.slice(0,263));
    predictions.push(next); window.push(next);
  }
  return { date, model: metadata.model, source: 'onnx', generatedAt: new Date().toISOString(), zoneIds: profile.zone_ids,
    predictions, typical: typical.slice(168), summary: `Forecast for ${date}\nWeather: ${Math.min(...wx.slice(168).map(row=>row[0])).toFixed(0)}–${Math.max(...wx.slice(168).map(row=>row[0])).toFixed(0)} °C · rain ${wx.slice(168).reduce((sum,row)=>sum+row[1],0).toFixed(1)} mm · snow ${wx.slice(168).reduce((sum,row)=>sum+row[2],0).toFixed(1)} cm (${weatherSource})\nHoliday: ${holiday(Date.parse(date+'T12:00:00Z'))?'US holiday calendar flag active':'none'}\nNormal pattern from: ${profile.source}; reference ends ${profile.reference_end}.`,
    qualification: 'Random-month ONNX model. A 24-hour recursive demand estimate from a historical normal pattern, calendar and weather. Current observed pickups are not connected; later daily hours have no direct 24-hour benchmark in this run.' };
}
