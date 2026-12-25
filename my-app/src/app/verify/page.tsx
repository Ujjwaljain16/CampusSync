'use client';

/**
 * Public credential verifier. A pasted credential is
 * parsed and checked with `jose` (via the shared offline verifier module) and is never uploaded.
 * When it has no revocation entry of its own, only its id is sent to this site to ask whether it
 * was revoked. `/verify?id=...` (the link a student shares) looks a credential up by that id.
 */
import { useCallback, useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { Header, Footer } from '@/components/layout';
import { Seal } from '@/components/app/Seal';
import { verifyCredentialOffline, type VerifyResult } from '@/lib/offlineVerify/verify.mjs';

const MAX_FILE_BYTES = 100_000;

const REASON_TEXT: Record<string, string> = {
	missing_input: 'Paste a credential or choose a file first.',
	malformed_token: 'This is not a valid compact JWS credential.',
	alg_not_allowed: 'The credential uses a signature algorithm this verifier does not accept.',
	no_key_source: 'No issuer keys were available. Enter the issuer keys URL or paste a JWKS.',
	key_fetch_failed: 'The issuer keys could not be fetched (https only, 5 s timeout, 1 MB limit). Browsers can only reach servers that allow it; you can paste the JWKS instead.',
	jwks_invalid: 'The issuer keys are not a valid JWKS.',
	unknown_key: 'None of the issuer keys matches the key id (kid) used to sign this credential.',
	invalid_signature: 'The signature does not match. The credential was altered or was not signed by these keys.',
	expired: 'The credential has expired.',
	not_yet_valid: 'The credential is not valid yet.',
	invalid_claims: 'The signed claims are malformed.',
	issuer_mismatch: 'The issuer does not match the expected issuer.',
	invalid_payload: 'The signed payload is not a credential this verifier understands.',
	status_entry_invalid: 'The credential has a malformed revocation status entry.',
	status_list_unavailable: 'The revocation status list could not be fetched, so revocation could not be checked.',
	status_list_invalid: 'The revocation status list is invalid.',
	status_list_signature_invalid: 'The revocation status list is not signed by the issuer keys.',
	status_list_stale: 'The revocation status list is too old.',
	status_index_out_of_range: 'The credential status index is outside its status list.',
	revoked: 'The issuer has revoked this credential.',
};

/** Answer of GET /api/vcs/verify. */
interface ServerResult {
	valid: boolean;
	revoked?: boolean;
	reason?: string;
	credentialId?: string;
	issuer?: string;
	issuedAt?: string;
	expiresAt?: string;
	credentialSubject?: Record<string, unknown>;
	revokedAt?: string | null;
}

type Revocation = 'clear' | 'revoked' | 'unknown';

async function lookUp(id: string): Promise<ServerResult | null> {
	try {
		const res = await fetch(`/api/vcs/verify?vcId=${encodeURIComponent(id)}`, { cache: 'no-store' });
		if (!res.ok) return null;
		return ((await res.json()) as { data?: ServerResult }).data ?? null;
	} catch {
		return null;
	}
}

/** The site's answer only counts for credentials of the same issuer: an id can be copied into a forged one. */
async function askRevocation(r: VerifyResult): Promise<Revocation> {
	if (r.revoked !== null) return r.revoked ? 'revoked' : 'clear';
	if (!r.credentialId) return 'unknown';
	const answer = await lookUp(r.credentialId);
	if (!answer || answer.issuer !== r.issuer) return 'unknown';
	if (answer.revoked) return 'revoked';
	return answer.valid ? 'clear' : 'unknown';
}

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'long' }) : '-');

export default function VerifyPage() {
	const uid = useId();
	const [credential, setCredential] = useState('');
	const [keysUrl, setKeysUrl] = useState('');
	const [jwksText, setJwksText] = useState('');
	const [issuer, setIssuer] = useState('');
	const [busy, setBusy] = useState(false);
	const [formError, setFormError] = useState<string | null>(null);
	const [result, setResult] = useState<{ check: VerifyResult; revocation: Revocation } | null>(null);
	const [linked, setLinked] = useState<ServerResult | 'loading' | 'unreachable' | null>(null);

	const openLink = useCallback(async (id: string) => {
		setLinked('loading');
		setLinked((await lookUp(id)) ?? 'unreachable');
	}, []);

	useEffect(() => {
		const id = new URLSearchParams(window.location.search).get('id');
		if (id) void openLink(id);
	}, [openLink]);

	async function onFile(e: ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		if (!file) return;
		if (file.size > MAX_FILE_BYTES) {
			setFormError('That file is too large for a credential (limit 100 KB).');
			return;
		}
		setFormError(null);
		setCredential(await file.text());
	}

	async function onSubmit(e: FormEvent) {
		e.preventDefault();
		setFormError(null);
		setResult(null);
		setLinked(null);

		let jwks: { keys: unknown[] } | undefined;
		if (jwksText.trim()) {
			try {
				jwks = JSON.parse(jwksText);
			} catch {
				setFormError('The pasted issuer keys are not valid JSON.');
				return;
			}
		}

		setBusy(true);
		try {
			const check = await verifyCredentialOffline(credential, {
				jwks,
				jwksUrl: !jwks && keysUrl.trim() ? keysUrl.trim() : undefined,
				expectedIssuer: issuer.trim() || undefined,
			});
			setResult({ check, revocation: check.valid ? await askRevocation(check) : 'unknown' });
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="cs-page flex flex-col">
			<Header />
			<main className="cs-wrap flex-1 py-10">
				<div className="mx-auto max-w-3xl">
					<h1 className="cs-h1">Verify a credential</h1>
					{linked && (
						<section aria-live="polite" aria-label="Linked credential" className="mt-6">
							<Linked r={linked} />
						</section>
					)}
					{linked && <h2 className="cs-h2 mt-12">Check a credential file</h2>}
					<p className="cs-muted mt-2 max-w-2xl">
						The signature is checked in your browser and the credential is not uploaded. Only its id is sent here, to ask
						whether it was revoked. A valid result does not tell you whether to trust the issuer.
					</p>

					<form onSubmit={onSubmit} className="cs-sheet mt-6 space-y-5 p-5 sm:p-7" aria-describedby={formError ? `${uid}-error` : undefined}>
						<div>
							<label htmlFor={`${uid}-file`} className="cs-label">
								Credential file
							</label>
							<input id={`${uid}-file`} type="file" accept=".json,.jws,.txt,application/json,text/plain" onChange={onFile} className="block w-full text-sm file:mr-3 file:cursor-pointer file:rounded file:border file:border-solid file:border-[#a9b8c6] file:bg-sheet file:px-4 file:py-2 file:font-semibold file:text-ink" />
						</div>
						<div>
							<label htmlFor={`${uid}-cred`} className="cs-label">
								Credential (compact JWS, or JSON containing proof.jws)
							</label>
							<textarea id={`${uid}-cred`} className="cs-input h-36 font-mono text-sm" value={credential} onChange={(e) => setCredential(e.target.value)} spellCheck={false} />
						</div>

						<details className="border-t border-rule pt-4">
							<summary className="cursor-pointer font-semibold">Issuer keys (optional)</summary>
							<p className="cs-muted mt-3 text-sm">
								Keys come from the address named in the credential. If you know who the issuer should be, enter it here so a
								credential from anyone else is refused.
							</p>
							<div className="mt-4 space-y-4">
								<div>
									<label htmlFor={`${uid}-issuer`} className="cs-label">
										Expected issuer
									</label>
									<input id={`${uid}-issuer`} className="cs-input" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="did:web:university.example" autoComplete="off" />
								</div>
								<div>
									<label htmlFor={`${uid}-url`} className="cs-label">
										Issuer keys URL (https)
									</label>
									<input id={`${uid}-url`} className="cs-input" value={keysUrl} onChange={(e) => setKeysUrl(e.target.value)} placeholder="https://university.example/.well-known/jwks.json" autoComplete="off" />
								</div>
								<div>
									<label htmlFor={`${uid}-jwks`} className="cs-label">
										Or paste a JWKS
									</label>
									<textarea id={`${uid}-jwks`} className="cs-input h-24 font-mono text-sm" value={jwksText} onChange={(e) => setJwksText(e.target.value)} spellCheck={false} />
								</div>
							</div>
						</details>

						{formError && (
							<p id={`${uid}-error`} role="alert" className="cs-note cs-note-bad">
								{formError}
							</p>
						)}

						<button type="submit" disabled={busy} className="cs-btn cs-btn-primary">
							{busy ? 'Verifying…' : 'Verify credential'}
						</button>
					</form>

					<section aria-live="polite" aria-label="Verification result" className="mt-8">
						{result && <Result r={result.check} revocation={result.revocation} />}
					</section>
				</div>
			</main>
			<Footer />
		</div>
	);
}

type Tone = 'good' | 'unsure' | 'bad';
const TONE: Record<Tone, string> = {
	good: 'bg-verified-wash text-verified',
	unsure: 'bg-waiting-wash text-waiting',
	bad: 'bg-refused-wash text-refused',
};

function Verdict({ tone, title, text, seed }: { tone: Tone; title: string; text: string; seed?: string }) {
	return (
		<div className={`flex items-center justify-between gap-4 p-5 ${TONE[tone]}`}>
			<div>
				<h2 className="cs-h2">{title}</h2>
				<p className="mt-1">{text}</p>
			</div>
			{seed && <Seal seed={seed} size={84} broken={tone === 'bad'} className="shrink-0" />}
		</div>
	);
}

function Fields({ rows }: { rows: Array<[string, string]> }) {
	return (
		<dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
			{rows.map(([k, v]) => (
				<div key={k} className="contents">
					<dt className="cs-muted">{k}</dt>
					<dd className="mb-2 break-words font-semibold sm:mb-0">{v}</dd>
				</div>
			))}
		</dl>
	);
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : '-');

function Linked({ r }: { r: ServerResult | 'loading' | 'unreachable' }) {
	if (r === 'loading') return <p>Checking the credential…</p>;
	if (r === 'unreachable') return <p className="cs-note cs-note-bad">The check could not be completed. Reload the page to try again.</p>;
	const s = r.credentialSubject;
	return (
		<div className="cs-sheet overflow-hidden">
			{r.valid ? (
				<Verdict tone="good" title="Valid credential" text="Signed by the issuer, unaltered, and not revoked." seed={r.credentialId} />
			) : (
				<Verdict
					tone="bad"
					title="Not valid"
					text={
						r.revoked
							? 'The issuer has revoked this credential.'
							: r.reason === 'unknown_credential'
								? 'No credential with this id was issued here. Check that the link is complete.'
								: REASON_TEXT[r.reason ?? ''] ?? 'The credential could not be verified.'
					}
					seed={r.credentialId}
				/>
			)}
			{s && (
				<div className="p-5">
					<Fields
						rows={[
							['Certificate', text(s.title)],
							['Awarded by', text(s.institution)],
							['Date', date(typeof s.dateIssued === 'string' ? s.dateIssued : undefined)],
							['Signed by', r.issuer ?? '-'],
							['Signed on', date(r.issuedAt)],
						]}
					/>
					{r.valid && r.credentialId && <NameCheck credentialId={r.credentialId} supported={typeof s.holderCode === 'string'} />}
				</div>
			)}
		</div>
	);
}

type NameAnswer = 'match' | 'no_match' | 'unavailable' | 'limited' | 'failed';
const NAME_TEXT: Record<NameAnswer, { text: string; tone: string }> = {
	match: { text: 'Yes. This is the name on the account the certificate was approved for.', tone: 'cs-note-good' },
	no_match: { text: 'No. The certificate was approved for someone with a different name. Check the spelling and use the full name.', tone: 'cs-note-bad' },
	unavailable: { text: 'This credential cannot be checked by name.', tone: '' },
	limited: { text: 'Too many names were tried. Wait before trying again.', tone: 'cs-note-bad' },
	failed: { text: 'The name could not be checked. Try again.', tone: 'cs-note-bad' },
};

/** Asks whether a typed name is the student's. The name on record is never shown. */
function NameCheck({ credentialId, supported }: { credentialId: string; supported: boolean }) {
	const uid = useId();
	const [name, setName] = useState('');
	const [busy, setBusy] = useState(false);
	const [answer, setAnswer] = useState<NameAnswer | null>(null);

	if (!supported) {
		return (
			<p className="cs-muted mt-5 border-t border-rule pt-4 text-sm">
				This credential was issued without a name check. Ask the person who sent it to confirm it is theirs.
			</p>
		);
	}

	async function onSubmit(e: FormEvent) {
		e.preventDefault();
		setBusy(true);
		setAnswer(null);
		try {
			const res = await fetch('/api/vcs/check-name', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ vcId: credentialId, name }),
			});
			if (res.status === 429) return setAnswer('limited');
			if (!res.ok) return setAnswer('failed');
			setAnswer(((await res.json()) as { data: { result: NameAnswer } }).data.result);
		} catch {
			setAnswer('failed');
		} finally {
			setBusy(false);
		}
	}

	return (
		<form onSubmit={onSubmit} className="mt-6 border-t border-rule pt-5">
			<label htmlFor={`${uid}-name`} className="cs-label">
				Whose certificate should this be?
			</label>
			<div className="flex flex-wrap gap-2">
				<input
					id={`${uid}-name`}
					className="cs-input max-w-sm flex-1"
					value={name}
					onChange={(e) => {
						setName(e.target.value);
						setAnswer(null);
					}}
					placeholder="Full name"
					autoComplete="off"
					maxLength={120}
					required
				/>
				<button type="submit" disabled={busy || !name.trim()} className="cs-btn cs-btn-quiet">
					{busy ? 'Checking…' : 'Check name'}
				</button>
			</div>
			<p className="cs-muted mt-2 text-sm">You get a yes or no. The name on record is never shown.</p>
			<div aria-live="polite">{answer && <p className={`cs-note mt-3 ${NAME_TEXT[answer].tone}`}>{NAME_TEXT[answer].text}</p>}</div>
		</form>
	);
}

function Result({ r, revocation }: { r: VerifyResult; revocation: Revocation }) {
	const subject = r.credential?.credentialSubject as Record<string, unknown> | undefined;
	const revoked = r.reason === 'revoked' || revocation === 'revoked';
	const reason = revoked ? 'revoked' : r.reason;
	return (
		<div className="cs-sheet overflow-hidden">
			{r.valid && revocation === 'clear' ? (
				<Verdict tone="good" title="Valid credential" text="The signature, validity period and revocation status all check out." seed={r.credentialId} />
			) : r.valid && !revoked ? (
				<Verdict
					tone="unsure"
					title="Signature is valid, revocation not checked"
					text="The text is unaltered, but this page could not find out whether the issuer has revoked it. Ask the issuer before relying on it."
					seed={r.credentialId}
				/>
			) : (
				<Verdict tone="bad" title="Not valid" text={REASON_TEXT[reason] ?? `Verification failed (${reason}).`} seed={r.credentialId} />
			)}

			<div className="space-y-6 p-5">
				{r.signatureVerified && (
					<Fields
						rows={[
							['Issuer', r.issuer ?? '-'],
							['Subject', r.subject ?? '-'],
							['Credential id', r.credentialId ?? '-'],
							['Signed on', date(r.issuedAt)],
							['Expires', r.expiresAt ? date(r.expiresAt) : 'No expiry'],
							['Signing key', r.keyId ?? '-'],
							['Revoked', revoked ? 'Yes' : revocation === 'clear' ? 'No' : 'Not checked'],
						]}
					/>
				)}
				<details open={!r.valid}>
					<summary className="cursor-pointer font-semibold">Technical details</summary>
					<p className="mt-3 text-sm">
						Reason code: <code>{reason}</code>
					</p>
					<ul className="mt-2 space-y-1 text-sm">
						{r.checks.map((c, i) => (
							<li key={`${c.id}-${i}`}>
								<span className={`font-semibold ${c.ok ? 'text-verified' : 'text-refused'}`}>{c.ok ? 'Passed' : 'Failed'}</span>{' '}
								<span className="font-semibold">{c.id}</span>
								{c.detail ? <span className="cs-muted">: {c.detail}</span> : null}
							</li>
						))}
					</ul>
					{subject && (
						<pre className="mt-3 overflow-x-auto bg-paper p-3 text-xs" aria-label="Credential subject">
							{JSON.stringify(subject, null, 2)}
						</pre>
					)}
				</details>
			</div>
		</div>
	);
}
