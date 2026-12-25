import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabaseServer';
import { holderCode } from '@/lib/holderName';
import { certificateName } from '@/lib/recipientName';
import { logger } from '@/lib/logger';
import { REVIEWER_ROLES } from '@/lib/services/certificateService';
import { withRole, success, apiError, getOrganizationContext, getTargetOrganizationIds } from '@/lib/api';

const LIMIT = 200;
const COLUMNS =
  'id, title, institution, date_issued, description, file_url, storage_path, student_id, organization_id, verification_status, confidence_score, auto_approved, verification_details, created_at';

export const GET = withRole([...REVIEWER_ROLES], async (_req, { user }) => {
  const supabase = await createSupabaseServerClient();
  const orgContext = await getOrganizationContext(user);
  const targetOrgIds = getTargetOrganizationIds(orgContext);
  
  // Fetch pending certificates (filtered by organization)
  // The confidence_score and auto_approved fields are stored directly on the certificates table
  const { data, error } = await supabase
    .from('certificates')
    .select(COLUMNS)
    .eq('verification_status', 'pending')
    .in('organization_id', targetOrgIds) // Multi-org filter
    .order('created_at', { ascending: false })
    .limit(LIMIT);

  if (error) {
    logger.error('[certificates/pending] Failed to load the queue', error);
    throw apiError.internal('The review queue could not be loaded');
  }

  const queue = (data || []).filter((cert) => cert.auto_approved !== true);
  if (queue.length === 0) return success([]);

  // The reviewer has to compare the name on the document with the person who uploaded it. Only the
  // students in this already organization-scoped queue are looked up.
  const admin = await createSupabaseAdminClient();
  const { data: students, error: studentsError } = await admin
    .from('profiles')
    .select('id, full_name, email')
    .in('id', [...new Set(queue.map((cert) => cert.student_id))]);
  if (studentsError) {
    logger.error('[certificates/pending] Failed to load student names', studentsError);
    throw apiError.internal('The students behind these certificates could not be loaded');
  }
  const byId = new Map((students ?? []).map((student) => [student.id, student]));

  return success(
    queue.map((cert) => ({
      ...cert,
      student_name: byId.get(cert.student_id)?.full_name ?? null,
      name_check: Boolean(holderCode(cert.id, byId.get(cert.student_id)?.full_name)),
      certificate_name: certificateName(
        cert.storage_path,
        cert.verification_details?.recipient,
        byId.get(cert.student_id)?.full_name
      ),
      student_email: byId.get(cert.student_id)?.email ?? null,
    }))
  );
});
