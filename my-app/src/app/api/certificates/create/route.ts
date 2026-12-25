import { NextRequest } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabaseServer';
import { withAuth, success, apiError } from '@/lib/api';
import { enforceRateLimit, RateLimitPresets } from '@/lib/rateLimit';
import { parseCertificateFileUrl } from '@/lib/services/storageUrl';
import { normalizeIsoDate, sanitizeModelText } from '@/lib/uploadValidation';
import { readConfidence, readRecipient, signRecipient } from '@/lib/recipientName';
import type { OcrExtractionResult } from '../../../../types';
import type { User } from '@supabase/supabase-js';

interface CreateCertificateBody {
  filePath?: string;
  publicUrl?: string;
  ocr?: OcrExtractionResult;
  recipientReading?: unknown;
  confidenceReading?: unknown;
}

export const POST = withAuth(async (req: NextRequest, { user: authUser }) => {
  const supabase = await createSupabaseServerClient();

  const user: User = authUser;

  const body = await req.json().catch(() => null) as CreateCertificateBody | null;

  if (!body || !body.publicUrl) {
    throw apiError.badRequest('Invalid payload: publicUrl is required');
  }

  // The file must be one the caller uploaded to our own storage: exactly
  // <SUPABASE_URL>/storage/v1/object/public/<bucket>/<user.id>/<file> (see storageUrl.ts).
  const parsedFile = parseCertificateFileUrl(body.publicUrl, { expectedUserId: user.id });
  if (!parsedFile) {
    throw apiError.badRequest('Invalid file URL');
  }

  const dateIssued = normalizeIsoDate(body.ocr?.date_issued);
  if (!dateIssued) {
    throw apiError.badRequest('Enter the date on the certificate as YYYY-MM-DD');
  }

  const limited = enforceRateLimit(req, 'certificate-create', RateLimitPresets.standard, user.id);
  if (limited) return limited;

  // Get user's organization_id from their profile
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.organization_id) {
    throw apiError.badRequest('User profile not found or organization not set. Please complete your profile first.');
  }

  const recipient = readRecipient(parsedFile.path, body.recipientReading);

  const now = new Date().toISOString();

  const certificateData = {
    student_id: user.id,
    organization_id: profile.organization_id,
    title: sanitizeModelText(body.ocr?.title, 200) || 'Untitled Certificate',
    institution: sanitizeModelText(body.ocr?.institution, 200),
    date_issued: dateIssued,
    description: sanitizeModelText(body.ocr?.description ?? body.ocr?.raw_text, 2000),
    file_url: body.publicUrl,
    // object path inside the bucket (<uid>/<file>): what storage calls need once the bucket is private
    storage_path: parsedFile.path,
    verification_status: 'pending' as const,
    confidence_score: readConfidence(parsedFile.path, body.confidenceReading),
    // kept with its proof, so a reviewer only ever sees a name the server read itself
    ...(recipient ? { verification_details: { recipient: signRecipient(parsedFile.path, recipient) } } : {}),
    created_at: now,
    updated_at: now,
  };

  const admin = await createSupabaseAdminClient();
  const { error } = await admin.from('certificates').insert(certificateData);

  if (error) {
    console.error('Certificate creation error:', error);
    throw apiError.internal('Failed to create certificate');
  }

  return success({ status: 'created' }, 'Certificate created successfully', 201);
});
