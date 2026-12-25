const STATES = {
  pending: { label: 'Waiting for review', className: 'bg-waiting-wash text-waiting' },
  verified: { label: 'Verified', className: 'bg-verified-wash text-verified' },
  rejected: { label: 'Rejected', className: 'bg-refused-wash text-refused' },
  revoked: { label: 'Revoked', className: 'bg-refused-wash text-refused' },
  approved: { label: 'Approved', className: 'bg-verified-wash text-verified' },
  denied: { label: 'Denied', className: 'bg-refused-wash text-refused' },
} as const;

export type Status = keyof typeof STATES;

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const state = STATES[status as Status] ?? { label: status, className: 'bg-paper text-ink-soft' };
  return <span className={`cs-status ${state.className}`}>{label ?? state.label}</span>;
}
