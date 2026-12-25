import { withAuth, success, apiError } from '@/lib/api';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { logger } from '@/lib/logger';
import { getPrivilegedDb } from '@/lib/services/certificateService';

/**
 * Latest rejection reason per certificate. Students cannot read reviewers' audit rows (RLS), so
 * this uses the service role: pass only certificate ids that belong to the signed-in user.
 */
async function loadRejectionReasons(certificateIds: string[]): Promise<Map<string, string | null>> {
  const reasons = new Map<string, string | null>();
  if (certificateIds.length === 0) return reasons;

  const admin = await getPrivilegedDb();
  const { data, error } = await admin
    .from('audit_logs')
    .select('target_id, details, created_at')
    .eq('target_type', 'certificate')
    .in('target_id', certificateIds)
    .in('action', ['manual_reject', 'batch_reject'])
    .order('created_at', { ascending: false });
  if (error) {
    logger.error('[certificates/mine] Failed to load rejection reasons', error);
    return reasons;
  }
  for (const row of (data ?? []) as Array<{ target_id: string; details: { reason?: unknown } | null }>) {
    // Newest first. A later rejection without a reason must not show an older one.
    if (reasons.has(row.target_id)) continue;
    const reason = row.details?.reason;
    reasons.set(row.target_id, typeof reason === 'string' && reason.trim() ? reason : null);
  }
  return reasons;
}

/**
 * GET /api/certificates/mine
 * Returns all certificates for the authenticated user in every organization they belong to, each with its
 * active credential and, when rejected, the reviewer's reason.
 */
export const GET = withAuth(async (_request, { user }) => {
  const supabase = await createSupabaseServerClient();

  const [certificates, credentials] = await Promise.all([
    supabase
      .from('certificates')
      .select('id, title, institution, date_issued, file_url, verification_status, created_at')
      .eq('student_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('verifiable_credentials')
      .select('id, certificate_id, issuance_date, status')
      .eq('student_id', user.id),
  ]);

  if (certificates.error || credentials.error) {
    logger.error('[certificates/mine] Failed to load certificates', certificates.error ?? credentials.error);
    return apiError.internal('Your certificates could not be loaded');
  }

  const credentialByCertificate = new Map(
    credentials.data.filter(c => c.status === 'active').map(c => [c.certificate_id, { id: c.id, issued_at: c.issuance_date }])
  );
  const revoked = new Set(credentials.data.filter(c => c.status === 'revoked').map(c => c.certificate_id));
  const reasons = await loadRejectionReasons(
    certificates.data.filter(c => c.verification_status === 'rejected').map(c => c.id)
  );

  return success(
    certificates.data.map(c => ({
      ...c,
      credential: credentialByCertificate.get(c.id) ?? null,
      // approved, but its credential was withdrawn and not replaced
      credential_revoked: c.verification_status === 'verified' && !credentialByCertificate.has(c.id) && revoked.has(c.id),
      rejection_reason: reasons.get(c.id) ?? null,
    }))
  );
});
