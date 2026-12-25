import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-rule bg-sheet">
      <div className="cs-wrap flex flex-wrap items-center justify-between gap-4 py-6 text-sm">
        <p className="cs-muted">CampusSync is an open source pilot project under the MIT licence.</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href="/verify" className="cs-link">
            Verify a credential
          </Link>
          <a href="https://github.com/Ujjwaljain16/CampusSync" className="cs-link">
            Source code
          </a>
        </nav>
      </div>
    </footer>
  );
}

export default Footer;
