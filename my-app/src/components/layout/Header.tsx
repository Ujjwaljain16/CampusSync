import Link from 'next/link';
import { Brand } from '@/components/app/Brand';

export function Header() {
  return (
    <header className="border-b border-rule bg-sheet">
      <div className="cs-wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <Brand />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-3">
          <Link href="/verify" className="px-2 py-2 font-semibold hover:underline">
            Verify
          </Link>
          <Link href="/login" className="px-2 py-2 font-semibold hover:underline">
            Sign in
          </Link>
          <Link href="/signup" className="cs-btn cs-btn-primary cs-btn-small max-sm:hidden">
            Create account
          </Link>
        </nav>
      </div>
    </header>
  );
}
