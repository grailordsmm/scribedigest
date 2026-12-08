import { signedIn } from '@/lib/auth';
import { reportCsv } from '@/lib/analytics/csv';
import { isSection } from '@/lib/analytics/model';
import { getAnalytics, ReportError } from '@/lib/analytics/reports';

export const runtime = 'nodejs';
const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function GET(req: Request, { params }: { params: Promise<{ section: string }> }) {
  if (!await signedIn()) return Response.json({ error: 'Sign in to view analytics.' }, { status: 401, headers: privateHeaders });
  const { section } = await params;
  if (section !== 'summary' && !isSection(section)) return Response.json({ error: 'Report not found.' }, { status: 404, headers: privateHeaders });

  const query = new URL(req.url).searchParams;
  try {
    const report = await getAnalytics(section, query);
    if (query.get('format') === 'csv') return new Response(reportCsv(report), { headers: {
      ...privateHeaders, 'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="scribedigest-' + section + '.csv"',
    } });
    return Response.json(report, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof ReportError) return Response.json({ error: error.message }, { status: error.status, headers: privateHeaders });
    return Response.json({ error: 'Analytics is temporarily unavailable.' }, { status: 500, headers: privateHeaders });
  }
}
