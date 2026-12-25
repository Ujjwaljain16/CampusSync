import { formatDate } from './api';
import { confidenceText, type PendingCertificate } from './types';

/** What will be signed if this certificate is approved. */
export function CertificateFields({ cert }: { cert: PendingCertificate }) {
  // The upload stores the current day when no issue date could be read.
  const dateMayBeGuess = !!cert.date_issued && cert.date_issued.slice(0, 10) === cert.created_at.slice(0, 10);

  return (
    <div>
      <section aria-label="Uploaded by" className="mb-5 border-b border-rule pb-5">
        <h3 className="cs-muted text-sm">Uploaded by</h3>
        {cert.student_name?.trim() && <p className="cs-h2 break-words">{cert.student_name}</p>}
        {cert.student_email && <p className="cs-muted break-all text-sm">{cert.student_email}</p>}
        {cert.student_name?.trim() ? (
          <NameOnCertificate cert={cert} />
        ) : (
          <p className="cs-note cs-note-bad mt-2">
            This account has no name, so the certificate cannot be matched to a person.
          </p>
        )}
      </section>
      <h3 className="font-semibold">Fields on the credential</h3>
      <p className="cs-muted mt-1 text-sm">Read by Gemini or typed by the student. Compare each one with the original.</p>
      <dl className="mt-4 space-y-4">
        <Field label="Title">{cert.title}</Field>
        <Field label="Institution">{cert.institution || 'Not read'}</Field>
        <Field label="Issue date">
          {formatDate(cert.date_issued, 'Not read')}
          {dateMayBeGuess && (
            <span className="mt-1 block text-sm font-normal text-waiting">
              Same as the upload day. That day is stored when no date could be read, so check it on the original.
            </span>
          )}
        </Field>
        {cert.description && (
          <Field label="Description">
            <span data-own-arrows tabIndex={0} className="block max-h-56 overflow-y-auto whitespace-pre-wrap font-normal">
              {cert.description}
            </span>
          </Field>
        )}
      </dl>
      <dl className="mt-5 space-y-3 border-t border-rule pt-4 text-sm">
        <div>
          <dt className="cs-muted">Gemini&apos;s own confidence</dt>
          <dd>{confidenceText(cert)}</dd>
        </div>
        <div>
          <dt className="cs-muted">Uploaded</dt>
          <dd>{formatDate(cert.created_at)}</dd>
        </div>
        <div>
          <dt className="cs-muted">Student id</dt>
          <dd className="break-all">{cert.student_id}</dd>
        </div>
      </dl>
    </div>
  );
}

function NameOnCertificate({ cert }: { cert: PendingCertificate }) {
  const read = cert.certificate_name;
  if (read?.comparison === 'different') {
    return (
      <div role="alert" className="cs-note cs-note-bad mt-3">
        <p className="font-semibold">The certificate seems to name someone else.</p>
        <p className="mt-1 break-words">
          Gemini read <strong>{read.name}</strong>. The account belongs to <strong>{cert.student_name}</strong>. Check the
          original before you approve it.
        </p>
      </div>
    );
  }
  if (read?.name) {
    return (
      <p className="mt-2 break-words text-sm">
        Gemini read <strong>{read.name}</strong> on the certificate
        {read.comparison === 'same' ? ', the same name.' : ', a close match.'} Confirm it on the original.
      </p>
    );
  }
  return (
    <p className="mt-2 text-sm font-semibold">
      {read && 'No name was read from this file. '}Check that this is the name on the certificate.
    </p>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="cs-muted text-sm">{label}</dt>
      <dd className="break-words font-semibold">{children}</dd>
    </div>
  );
}
