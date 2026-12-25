import Image from 'next/image';
import Link from 'next/link';

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 text-lg font-bold text-ink [font-stretch:112%]">
      <Image src="/logo-clean.svg" alt="" width={34} height={34} priority />
      CampusSync
    </Link>
  );
}
