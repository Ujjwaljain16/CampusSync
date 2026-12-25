"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app";
import { EMPTY_PROFILE, ProfileFields, profilePayload } from "@/components/features/student/ProfileFields";
import { toast } from "@/components/ui/toast";

export default function OnboardingPage() {
	const router = useRouter();
	const [values, setValues] = useState(EMPTY_PROFILE);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);
		try {
			const resp = await fetch('/api/profile/complete', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(profilePayload(values)),
			});
			if (!resp.ok) {
				const js = await resp.json().catch(() => ({ error: undefined })) as { error?: string };
				throw new Error(js?.error || 'Try again.');
			}
			toast.success('Profile saved');
			router.replace('/dashboard');
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : 'Try again.');
		} finally {
			setLoading(false);
		}
	}

	return (
		<AppShell role="none" title="Complete your profile" description="Only your name is required. You can add the rest later.">
			<form onSubmit={submit} className="cs-sheet max-w-2xl space-y-6 p-5 sm:p-7">
				<ProfileFields values={values} onChange={setValues} />
				{error && (
					<p role="alert" className="cs-note cs-note-bad">
						Your profile was not saved. {error}
					</p>
				)}
				<button type="submit" disabled={loading || !values.full_name.trim()} className="cs-btn cs-btn-primary">
					{loading ? 'Saving…' : 'Save and continue'}
				</button>
			</form>
		</AppShell>
	);
}
