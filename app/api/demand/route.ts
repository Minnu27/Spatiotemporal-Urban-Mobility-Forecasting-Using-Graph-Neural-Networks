import { getDemandDay } from '@/lib/demand';
import { nyDate, validateDemandDate } from '@/lib/demand-types';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get('date') || nyDate();
  try { validateDemandDate(date); } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
  try { return Response.json(await getDemandDay(date), { headers: { 'Cache-Control': 'no-store' } }); }
  catch {
    return Response.json({ error: 'Demand forecasting is temporarily unavailable. Please retry the forecast.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
