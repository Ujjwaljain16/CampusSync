'use client';

import { useEffect, useState } from 'react';
import { useSignedFileUrl } from '@/hooks/useSignedFileUrl';

type View = { kind: 'loading' | 'unavailable' | 'blocked' } | { kind: 'image' | 'pdf'; url: string };

/** Stepping through the queue quickly must not ask for a signed URL per certificate passed. */
const SETTLE_MS = 150;

/** The student's original file, shown in place. Mount it with `key={certificateId}`. */
export function DocumentPreview({ certificateId, title }: { certificateId: string; title: string }) {
  const { getUrl } = useSignedFileUrl(certificateId);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setView({ kind: 'loading' });
    const timer = setTimeout(async () => {
      const url = await getUrl();
      if (!live) return;
      if (!url) setView({ kind: 'unavailable' });
      else setView({ kind: new URL(url).pathname.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image', url });
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [getUrl, attempt]);

  // A frame refused by the Content-Security-Policy stays blank and fires no error event on the element.
  useEffect(() => {
    const onViolation = (e: SecurityPolicyViolationEvent) => {
      if (e.effectiveDirective === 'frame-src') setView({ kind: 'blocked' });
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    return () => document.removeEventListener('securitypolicyviolation', onViolation);
  }, []);

  if (view.kind === 'image') {
    return (
      <div className="max-h-[75vh] overflow-auto border border-rule bg-paper">
        {/* A signed URL is private and short-lived, so it must not go through the image optimizer's cache. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={view.url}
          alt={`Original document: ${title}`}
          className="mx-auto h-auto max-w-full"
          onError={() => setView({ kind: 'unavailable' })}
        />
      </div>
    );
  }
  if (view.kind === 'pdf') {
    return <iframe src={view.url} title={`Original document: ${title}`} className="h-[75vh] w-full border border-rule bg-paper" />;
  }
  return (
    <div className="grid min-h-48 place-items-center border border-rule bg-paper p-6 text-center" role="status">
      {view.kind === 'loading' && <p className="cs-muted">Loading the original</p>}
      {view.kind === 'blocked' && (
        <p className="max-w-sm">This PDF cannot be shown inside the page. Open the original in a new tab and compare it with the fields.</p>
      )}
      {view.kind === 'unavailable' && (
        <div>
          <p className="mb-3 max-w-sm">The original could not be loaded. Do not approve a certificate you have not seen.</p>
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" onClick={() => setAttempt((n) => n + 1)}>
            Load it again
          </button>
        </div>
      )}
    </div>
  );
}
