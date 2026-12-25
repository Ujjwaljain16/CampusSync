import Link from 'next/link';
import { Footer, Header } from '@/components/layout';
import { TamperDemo } from '@/components/features/landing/TamperDemo';

const STEPS = [
  { who: 'Student', what: 'Uploads the certificate', detail: 'An image or a PDF, kept in private storage.' },
  { who: 'Google Gemini', what: 'Reads the fields', detail: 'Title, issuer and date. The student corrects any mistakes.' },
  { who: 'Faculty', what: 'Compares it with the original', detail: 'A person decides. Nothing is approved automatically.' },
  { who: 'CampusSync', what: 'Signs the approved record', detail: 'Anyone can now check it with the public key.' },
];

const ROLES = [
  { role: 'Students', can: 'Keep certificates in one place, see where each review stands, and choose what recruiters and the public may see.' },
  { role: 'Faculty', can: 'Work through a review queue for their own institution, one at a time or in bulk, and undo an approval. That revokes the credential.' },
  { role: 'Recruiters', can: 'Search verified students in the institutions that granted them access, and keep a shortlist.' },
  { role: 'Administrators', can: 'Approve faculty and recruiters, and manage roles inside their own institution.' },
];

const NAME_CHECK = Boolean(process.env.HOLDER_NAME_SECRET);

export default function LandingPage() {
  return (
    <div className="cs-page flex flex-col">
      <Header />
      <main className="flex-1">
        <section className="cs-wrap grid items-center gap-10 py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-20">
          <div>
            <h1 className="cs-display">Change one letter and this certificate stops being valid.</h1>
            <p className="cs-lead mt-6">
              CampusSync turns certificates that faculty have checked into signed credentials. An employer can verify
              one without an account and without calling the university.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="cs-btn cs-btn-primary">
                Create account
              </Link>
              <Link href="/verify" className="cs-btn cs-btn-quiet">
                Verify a credential
              </Link>
            </div>
          </div>
          <TamperDemo />
        </section>

        <section className="border-y border-rule bg-sheet">
          <div className="cs-wrap py-14 lg:py-20">
            <h2 className="cs-h1">From paper to proof</h2>
            <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
              {STEPS.map((step, i) => (
                <li key={step.who} className="border-t-[3px] border-action pt-4 lg:pr-8">
                  <p className="cs-muted text-sm">
                    {i + 1}. {step.who}
                  </p>
                  <h3 className="cs-h2 mt-1">{step.what}</h3>
                  <p className="cs-muted mt-2">{step.detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="cs-wrap grid gap-10 py-14 lg:grid-cols-[1fr_1.7fr] lg:py-20">
          <h2 className="cs-h1">What each person can do</h2>
          <dl className="divide-y divide-rule border-y border-rule">
            {ROLES.map(({ role, can }) => (
              <div key={role} className="grid gap-1 py-5 sm:grid-cols-[10rem_1fr] sm:gap-6">
                <dt className="font-bold">{role}</dt>
                <dd className="cs-muted">{can}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-ink text-white">
          <div className="cs-wrap grid gap-10 py-14 md:grid-cols-2 lg:py-20">
            <div>
              <h2 className="cs-h1">What a valid result tells you</h2>
              <p className="mt-4 max-w-lg leading-relaxed text-[#d5deec]">
                The record was signed with the issuer&apos;s key, it has not been altered since, and the issuer has not
                revoked it.
              </p>
            </div>
            <div>
              <h2 className="cs-h1">What it does not</h2>
              <p className="mt-4 max-w-lg leading-relaxed text-[#d5deec]">
                It cannot tell you how carefully the original was reviewed, or whether you should trust that issuer. {NAME_CHECK
                  ? 'To make sure it belongs to the person in front of you, type their name on the Verify page. It answers yes or no.'
                  : 'It also carries no student name, so confirm whose it is.'}
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
