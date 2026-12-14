import { getOnnxDemand } from './onnx-demand';
import { validateDemandDate, type DemandDay } from './demand-types';

const cache = new Map<string, { expires: number; promise: Promise<DemandDay> }>();
export function getDemandDay(date: string): Promise<DemandDay> {
  validateDemandDate(date);
  const existing = cache.get(date);
  if (existing && existing.expires > Date.now()) return existing.promise;
  const promise = getOnnxDemand(date);
  if (cache.size >= 32) cache.delete(cache.keys().next().value!);
  cache.set(date, { expires: Date.now() + 10 * 60_000, promise });
  void promise.catch(() => { if (cache.get(date)?.promise === promise) cache.delete(date); });
  return promise;
}
