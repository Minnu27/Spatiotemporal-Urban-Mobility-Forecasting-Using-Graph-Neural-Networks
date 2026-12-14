export type DemandDay = {
  date: string;
  model: string;
  source: 'gradio' | 'onnx';
  generatedAt: string;
  summary: string;
  qualification: string;
  zoneIds: number[];
  // 24 New York local clock hours, with columns in zoneIds order.
  predictions: number[][];
  typical: number[][];
  cityForecast?: number[];
  cityTypical?: number[];
};
export type DemandZone = {
  id: number; name: string; borough: string;
  forecast: number; typical: number; change: number | null; peakHour: number;
};

export function demandTotals(day: DemandDay) {
  const forecast = day.cityForecast || day.predictions.map(row => row.reduce((sum, n) => sum + n, 0));
  const typical = day.cityTypical || day.typical.map(row => row.reduce((sum, n) => sum + n, 0));
  const total = forecast.reduce((sum, n) => sum + n, 0);
  const normal = typical.reduce((sum, n) => sum + n, 0);
  return { forecast, typical, total, normal, change: normal > 0 ? (total / normal - 1) * 100 : null,
    peakHour: forecast.indexOf(Math.max(...forecast)) };
}

export function demandZones(day: DemandDay, zones: { id: number; name: string; borough: string }[]): DemandZone[] {
  return day.zoneIds.map((id, j) => {
    const zone = zones.find(zone => zone.id === id);
    if (!zone) throw Error('Forecast contains an unknown taxi zone.');
    const forecast = day.predictions.reduce((sum, row) => sum + row[j], 0);
    const typical = day.typical.reduce((sum, row) => sum + row[j], 0);
    const hourly = day.predictions.map(row => row[j]);
    return { ...zone, forecast, typical, change: typical > 0 ? (forecast / typical - 1) * 100 : null,
      peakHour: hourly.indexOf(Math.max(...hourly)) };
  });
}

export const nyDate = (at = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(at);

export function validateDemandDate(date: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Enter a date as YYYY-MM-DD.');
  const at = Date.parse(date + 'T12:00:00Z');
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== date) throw Error('Choose a valid calendar date.');
  const delta = (at - Date.parse(nyDate(now) + 'T12:00:00Z')) / 86_400_000;
  if (delta < -60 || delta > 14) throw Error('Choose a date from the last 60 days through the next 14 days.');
  return date;
}
