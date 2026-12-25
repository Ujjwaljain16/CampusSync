'use client';

import { useEffect, useState } from 'react';

/** The student's own copy of the file, shown from a local object URL: the storage bucket is private. */
export function FilePreview({ url, type, name }: { url: string; type: string; name: string }) {
  const isPdf = type === 'application/pdf';
  const [frame, setFrame] = useState<'preparing' | 'shown' | 'blocked'>('preparing');

  // The site's Content-Security-Policy may not allow blob: frames. Listen first, then load the frame.
  useEffect(() => {
    if (!isPdf) return;
    const onViolation = (e: SecurityPolicyViolationEvent) => {
      if (/^(frame|child|default)-src/.test(e.effectiveDirective) && e.blockedURI.startsWith('blob')) setFrame('blocked');
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    setFrame('shown');
    return () => document.removeEventListener('securitypolicyviolation', onViolation);
  }, [isPdf, url]);

  return (
    <figure>
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">Your original</span>
        <a href={url} target="_blank" rel="noreferrer" className="cs-link text-sm">
          Open in a new tab
        </a>
      </figcaption>
      {!isPdf && (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob URL cannot go through the image optimizer
        <img src={url} alt={`Original: ${name}`} className="max-h-[60vh] w-full border border-rule bg-sheet object-contain lg:max-h-[75vh]" />
      )}
      {isPdf && frame === 'shown' && (
        <iframe src={url} title={`Original: ${name}`} className="h-[60vh] w-full border border-rule bg-sheet lg:h-[75vh]" />
      )}
      {isPdf && frame === 'blocked' && (
        <p className="cs-note">This PDF cannot be shown inside the page. Open it in a new tab to compare it with the fields.</p>
      )}
    </figure>
  );
}
