import { createSupabaseAdminClient } from '@/lib/supabaseServer';
import { logger } from '@/lib/logger';
import { withRole, success, apiError, getOrganizationContext, getTargetOrganizationIds } from '@/lib/api';

const LIMIT = 100;

/**
 * GET /api/certificates/unissued: approved certificates of the reviewer's organization that never got a
 * credential (signing failed after the approval was saved). A revoked credential also counts as one:
 * it was withdrawn on purpose. At most LIMIT rows are returned; `total` is the full number.
 */
export const GET = withRole(['faculty', 'admin'], async (_req, { user }) => {
  const targetOrgIds = getTargetOrganizationIds(await getOrganizationContext(user));

  // Service role: a credential hidden from the caller by row level security would look like a missing one.
  const admin = await createSupabaseAdminClient();
  const { data, error, count } = await admin
    .from('certificates')
    .select('id, title, student_id, verifiable_credentials(id)', { count: 'exact' })
    .eq('verification_status', 'verified')
    .in('organization_id', targetOrgIds)
    .is('verifiable_credentials', null)
    .order('updated_at', { ascending: false })
    .limit(LIMIT);
  if (error) {
    logger.error('[certificates/unissued] Failed to list certificates', error);
    throw apiError.internal('The approved certificates without a credential could not be loaded');
  }

  const rows = data ?? [];
  if (rows.length === 0) return success({ items: [], total: 0 });

  const { data: students, error: studentsError } = await admin
    .from('profiles')
    .select('id, full_name')
    .in('id', [...new Set(rows.map((row) => row.student_id))]);
  if (studentsError) {
    logger.error('[certificates/unissued] Failed to load student names', studentsError);
    throw apiError.internal('The students behind these certificates could not be loaded');
  }
  const names = new Map((students ?? []).map((student) => [student.id, student.full_name]));

  return success({
    items: rows.map((row) => ({ id: row.id, title: row.title, student_name: names.get(row.student_id) ?? null })),
    total: count ?? rows.length,
  });
});
