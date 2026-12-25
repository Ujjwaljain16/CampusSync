'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import LogoutButton from '@/components/LogoutButton';
import { Brand } from './Brand';

const NAV = {
  student: [
    { href: '/student/dashboard', label: 'Certificates' },
    { href: '/student/upload', label: 'Upload' },
    { href: '/student/privacy', label: 'Privacy' },
  ],
  faculty: [
    { href: '/faculty/dashboard', label: 'Review' },
    { href: '/faculty/history', label: 'History' },
  ],
  recruiter: [
    { href: '/recruiter/dashboard', label: 'Candidates' },
    { href: '/recruiter/organizations', label: 'Organizations' },
  ],
  admin: [
    { href: '/admin/dashboard', label: 'People' },
    { href: '/admin/faculty-approvals', label: 'Approvals' },
    { href: '/admin/vc-management', label: 'Credentials' },
    { href: '/admin/analytics', label: 'Analytics' },
  ],
  super: [
    { href: '/admin/super', label: 'Organizations' },
    { href: '/admin/faculty-approvals', label: 'Approvals' },
    { href: '/admin/vc-management', label: 'Credentials' },
    { href: '/admin/analytics', label: 'Analytics' },
  ],
  none: [],
} as const;

export type ShellRole = keyof typeof NAV;

interface AppShellProps {
  role: ShellRole;
  title: string;
  description?: ReactNode;
  /** Buttons shown beside the title. */
  actions?: ReactNode;
  children: ReactNode;
}

/** Frame of every signed-in page: brand, the role's navigation, sign out, page title. */
export function AppShell({ role, title, description, actions, children }: AppShellProps) {
  const pathname = usePathname() ?? '';
  const items: ReadonlyArray<{ href: string; label: string }> = NAV[role];
  const current = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="cs-page">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-sheet focus:p-3">
        Skip to content
      </a>
      <header className="border-b border-rule bg-sheet">
        <div className="cs-wrap flex flex-wrap items-center gap-x-8 gap-y-1 py-2">
          <Brand href="/dashboard" />
          {items.length > 0 && (
            <nav aria-label="Main" className="order-3 -mx-3 flex w-full overflow-x-auto md:order-none md:mx-0 md:w-auto">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current === item.href ? 'page' : undefined}
                  className={`whitespace-nowrap border-b-[3px] px-3 py-2.5 font-semibold ${
                    current === item.href ? 'border-action text-ink' : 'border-transparent text-ink-soft hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
          <div className="ml-auto">
            <LogoutButton />
          </div>
        </div>
      </header>
      <main id="main" className="cs-wrap py-8 md:py-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="cs-h1">{title}</h1>
            {description && <div className="cs-muted mt-1.5 max-w-2xl">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}
