import { verificationUrl } from './format';
import type { StudentCertificate } from './types';

/** LinkedIn's "add a certification" form, filled in. Nothing is sent until the student saves it there. */
export function linkedInUrl(certificate: StudentCertificate, credentialId: string): string {
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: certificate.title,
    organizationName: certificate.institution,
    certId: credentialId,
    certUrl: verificationUrl(credentialId),
  });
  const issued = /^(\d{4})-(\d{2})/.exec(certificate.date_issued ?? '');
  if (issued) {
    params.set('issueYear', issued[1]);
    params.set('issueMonth', String(Number(issued[2])));
  }
  return `https://www.linkedin.com/profile/add?${params}`;
}
