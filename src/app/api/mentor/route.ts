import { handleMentorRequest } from '@/lib/mentor/mentorService';

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * POST /api/mentor: adapter tipis ke `handleMentorRequest`. Semua validasi, pemanggilan LLM,
 * guard overlap, fallback, dan sanitasi error ada di service (kunci LLM tidak pernah keluar).
 * Sengaja tanpa export `runtime`/`dynamic`/`revalidate` (Cache Components aktif).
 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    // JSON malformed: service menjawab 400 untuk body undefined.
    body = undefined;
  }
  const { status, body: payload } = await handleMentorRequest(body);
  return Response.json(payload, { status });
}
