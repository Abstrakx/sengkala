import { summonService, type SummonRequest } from '@/lib/summon/summonService';

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * POST /api/summon: adapter tipis ke `summonService`. Validasi input, fetch GitHub, scoring,
 * dan sanitasi error ada di service (GITHUB_TOKEN tidak pernah keluar dari server).
 * Sengaja tanpa export `runtime`/`dynamic`/`revalidate` (Cache Components aktif).
 */
export async function POST(request: Request): Promise<Response> {
  let body: SummonRequest;
  try {
    const parsed: unknown = await request.json();
    body =
      typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as SummonRequest)
        : {};
  } catch {
    // JSON malformed: fallback aman, service menjawab invalid-url 400.
    body = {};
  }
  const { status, body: payload } = await summonService(body);
  return Response.json(payload, { status });
}
