'use client';

import { useEffect, useRef } from 'react';
import { formatDate } from './api';
import { confidenceText, MAX_BATCH, type PendingCertificate } from './types';

interface ReviewQueueProps {
  certificates: PendingCertificate[];
  openId: string | null;
  checked: ReadonlySet<string>;
  disabled: boolean;
  onOpen: (id: string) => void;
  onCheck: (ids: string[]) => void;
}

export function ReviewQueue({ certificates, openId, checked, disabled, onOpen, onCheck }: ReviewQueueProps) {
  const openRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    openRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [openId]);

  const selectable = certificates.slice(0, MAX_BATCH);
  const allChecked = selectable.length > 0 && selectable.every((c) => checked.has(c.id));

  return (
    <div className="cs-sheet">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-rule px-4 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-4 accent-action"
          checked={allChecked}
          disabled={disabled}
          onChange={() => onCheck(allChecked ? [] : selectable.map((c) => c.id))}
        />
        {certificates.length > MAX_BATCH ? `Select the first ${MAX_BATCH}` : 'Select all'}
      </label>
      <ul className="max-h-72 overflow-y-auto lg:max-h-[70vh]" aria-label="Certificates waiting for review">
        {certificates.map((cert) => {
          const isOpen = cert.id === openId;
          return (
            <li
              key={cert.id}
              ref={isOpen ? openRef : undefined}
              className={`flex border-b border-rule last:border-b-0 ${isOpen ? 'bg-[#e6edfb] shadow-[inset_4px_0_0_var(--color-action)]' : ''}`}
            >
              <label className="flex cursor-pointer items-start px-4 pt-4">
                <span className="sr-only">Select {cert.title}</span>
                <input
                  type="checkbox"
                  className="size-4 accent-action"
                  checked={checked.has(cert.id)}
                  disabled={disabled || (!checked.has(cert.id) && checked.size >= MAX_BATCH)}
                  onChange={() =>
                    onCheck(checked.has(cert.id) ? [...checked].filter((id) => id !== cert.id) : [...checked, cert.id])
                  }
                />
              </label>
              <button
                type="button"
                aria-current={isOpen ? 'true' : undefined}
                onClick={() => onOpen(cert.id)}
                className="min-w-0 flex-1 cursor-pointer py-3 pr-4 text-left -outline-offset-4"
              >
                <span className="block break-words font-semibold">{cert.title}</span>
                <span className="block break-words text-sm">{cert.student_name?.trim() || 'No name on the account'}</span>
                {cert.certificate_name?.comparison === 'different' && (
                  <span className="block text-sm font-semibold text-refused">Name does not match</span>
                )}
                <span className="cs-muted block break-words text-sm">{cert.institution || 'No institution'}</span>
                <span className="cs-muted block text-sm">
                  Uploaded {formatDate(cert.created_at)}, confidence {confidenceText(cert).toLowerCase()}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
