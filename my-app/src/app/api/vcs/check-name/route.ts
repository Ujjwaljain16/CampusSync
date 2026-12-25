import { NextRequest } from 'next/server';
import { success, apiError } from '@/lib/api';
import { checkHolderName } from '@/lib/holderName';
import { enforceRateLimit } from '@/lib/rateLimit';
import { enforceGlobalRateLimit } from '@/lib/rateLimitGlobal';
import { verifyCredential } from '@/lib/vcVerify';

/**
 * POST /api/vcs/check-name   body: { vcId, name }
 * Public. Answers match, no_match or unavailable, and never returns the name.
 * Limited per client and per credential, because each answer is one guess at a name.
 */
export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'vcs-check-name', { interval: 60_000, uniqueTokenPerInterval: 10 });
  if (limited) return limited;
  const clientLimited = await enforceGlobalRateLimit(req, 'vcs-check-name', { limit: 10, windowSeconds: 60 });
  if (clientLimited) return clientLimited;

  const body = (await req.json().catch(() => null)) as { vcId?: unknown; name?: unknown } | null;
  const vcId = body?.vcId;
  const name = body?.name;
  if (typeof vcId !== 'string' || !vcId || vcId.length > 200) return apiError.badRequest('Missing vcId');
  if (typeof name !== 'string' || !name.trim() || name.length > 120) {
    return apiError.badRequest('Enter a name of up to 120 characters');
  }

  const credentialLimited = await enforceGlobalRateLimit(req, 'vcs-check-name-credential', { limit: 30, windowSeconds: 3600 }, vcId);
  if (credentialLimited) return credentialLimited;

  const result = await verifyCredential({ vcId });
  return success({ result: result.valid ? checkHolderName(result.credentialSubject, name) : 'unavailable' });
}
