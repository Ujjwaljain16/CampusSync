import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/rateLimit';
import { enforceGlobalRateLimit } from '@/lib/rateLimitGlobal';

const MAX_BODY = 4096;

/**
 * POST /api/client-error: writes a crash seen in the browser to the server log.
 * Anyone can call it, so the text is shortened, kept on one line and never raises an alert.
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, 'client-error', { interval: 60 * 1000, uniqueTokenPerInterval: 5 });
  if (limited) return limited;
  const globalLimited = await enforceGlobalRateLimit(request, 'client-error', { limit: 5, windowSeconds: 60 });
  if (globalLimited) return globalLimited;

  const raw = await request.text().catch(() => '');
  if (!raw || raw.length > MAX_BODY) return new NextResponse(null, { status: 400 });
  let body: { message?: unknown; path?: unknown; stack?: unknown } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // answered below
  }
  if (typeof body?.message !== 'string' || !body.message) return new NextResponse(null, { status: 400 });

  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : undefined);
  console.error('[client-error]', JSON.stringify({
    message: text(body.message, 300),
    path: text(body.path, 200),
    stack: text(body.stack, 1500),
  }));
  return new NextResponse(null, { status: 204 });
}
