import { expect, test, type Browser, type Page } from '@playwright/test';

const EXAMPLE_UNIVERSITY = '00000000-0000-4000-8000-000000000900';

test.beforeEach(async ({ request }) => {
  await request.post('http://127.0.0.1:54399/demo/reset');
});

async function signIn(browser: Browser, who: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await page.getByLabel('Email address').fill(`${who}@demo.test`);
  await page.getByLabel('Password', { exact: true }).fill('demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/(student|faculty|recruiter|admin)\//);
  return page;
}

test('a revoked recruiter no longer finds students', async ({ browser }) => {
  const recruiter = await signIn(browser, 'recruiter');
  await expect(recruiter.getByText('Asha Verma').first()).toBeVisible();

  const admin = await signIn(browser, 'admin');
  await admin.goto('/admin/faculty-approvals');
  await admin.getByRole('button', { name: 'Show recruiters with access' }).click();
  await admin.getByRole('button', { name: 'Revoke access of Mira Shah to Example University' }).click();
  const dialog = admin.getByRole('dialog');
  await expect(dialog).toContainText('can no longer search the students of Example University');
  await dialog.getByLabel('Reason (optional)').fill('The placement season is over.');
  await dialog.getByRole('button', { name: 'Revoke access' }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByText('No recruiter has access yet.')).toBeVisible();

  await recruiter.reload();
  await expect(recruiter.getByRole('heading', { name: 'First, get access to an institution' })).toBeVisible();
  await expect(recruiter.getByText('Asha Verma')).toHaveCount(0);
  const search = await recruiter.evaluate(async () => (await fetch('/api/recruiter/search-students')).status);
  expect(search).toBe(403);
  await recruiter.goto('/recruiter/organizations');
  await expect(recruiter.getByText('Reason: The placement season is over.')).toBeVisible();
});

test('a domain added by the platform administrator opens sign-up for it', async ({ browser }) => {
  const platform = await signIn(browser, 'platform');
  const organizationsFor = (email: string) =>
    platform.evaluate(async (address) => {
      const answer = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address }),
      });
      return ((await answer.json()).matches as Array<{ name: string }>).map((o) => o.name);
    }, email);
  expect(await organizationsFor('new@labs.example.edu')).toEqual([]);

  await platform.goto(`/admin/super/organizations/${EXAMPLE_UNIVERSITY}/settings`);
  const domains = platform.getByRole('region', { name: 'Email domains' });
  await expect(domains.getByRole('listitem')).toHaveText([/demo\.test/]);
  await domains.getByLabel('New domain').fill('second.test');
  await domains.getByRole('button', { name: 'Add domain' }).click();
  await expect(domains.getByRole('alert')).toContainText('already claimed by another organization');
  await domains.getByLabel('New domain').fill('Labs.Example.edu');
  await domains.getByRole('button', { name: 'Add domain' }).click();
  await expect(domains.getByRole('listitem')).toHaveCount(2);

  await platform.reload();
  await expect(domains.getByRole('listitem')).toHaveText([/demo\.test/, /labs\.example\.edu/]);
  expect(await organizationsFor('new@labs.example.edu')).toEqual(['Example University']);
});
