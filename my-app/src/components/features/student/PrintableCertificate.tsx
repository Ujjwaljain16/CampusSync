import Image from 'next/image';
import { Seal } from '@/components/app';
import { QrCode } from './QrCode';
import { formatDate } from './format';

export interface SignedFields {
  title: string;
  institution: string;
  dateIssued: string;
  issuer: string;
  issuedAt: string;
}

interface Props {
  credentialId: string;
  signed: SignedFields;
  name: string | null;
  nameCanBeChecked: boolean;
  url: string;
}

/** One A4 landscape page. Sizes are relative to the sheet, so the preview and the print look the same. */
export function PrintableCertificate({ credentialId, signed, name, nameCanBeChecked, url }: Props) {
  const titleSize = signed.title.length > 90 ? '2.5cqw' : signed.title.length > 45 ? '3.4cqw' : '4.6cqw';
  return (
    <div className="cs-print-frame">
      <article className="cs-print-sheet" aria-label="Printable certificate">
        <div className="cs-print-seal">
          <Seal seed={credentialId} size={600} />
        </div>
        <div className="cs-print-body">
          <p className="cs-print-brand">
            <Image src="/logo-clean.svg" alt="" width={34} height={34} priority />
            CampusSync
          </p>
          <div className="cs-print-main">
            {name && <p className="cs-print-name">{name}</p>}
            <h2 className="cs-print-title" style={{ fontSize: titleSize }}>
              {signed.title}
            </h2>
            <p className="cs-print-line">
              {signed.institution}
              {signed.dateIssued && `, ${formatDate(signed.dateIssued)}`}
            </p>
          </div>
          <div className="cs-print-check">
            <QrCode value={url} label="QR code that opens the live check of this credential" className="cs-print-qr" />
            <div>
              <p className="cs-print-strong">Scan to check it</p>
              <p>
                Paper can be altered, so trust the page the code opens. It shows the signed title, institution and date, and
                whether the credential was revoked.
                {nameCanBeChecked && ' Type the holder’s name there to see whether it matches.'}
              </p>
              <p className="cs-print-small">
                Signed {formatDate(signed.issuedAt)} by {signed.issuer} after a faculty review. This is a record of the
                certificate, not the original.
              </p>
              <p className="cs-print-small cs-print-url">{url}</p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
