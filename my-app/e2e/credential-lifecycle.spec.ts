import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Page } from '@playwright/test';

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

test('approve, share, check the name, tamper, revoke', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Introduction to Machine Learning/ }).click();
  await expect(faculty.getByLabel('Uploaded by')).toContainText('Asha Verma');
  await faculty.getByRole('button', { name: 'Approve and issue credential' }).click();
  await expect(faculty.getByRole('heading', { name: 'Introduction to Machine Learning' })).toHaveCount(0);

  const student = await signIn(browser, 'student');
  await student.getByRole('button', { name: 'View credential' }).first().click();
  const link = await student.getByLabel('Verification link').inputValue();
  const [download] = await Promise.all([
    student.waitForEvent('download'),
    student.getByRole('button', { name: 'Download credential file' }).click(),
  ]);
  const file = await readFile(await download.path(), 'utf8');

  // an employer: no account, no cookies
  const employer = await (await browser.newContext()).newPage();
  await employer.goto(link);
  const shared = employer.getByRole('region', { name: 'Linked credential' });
  await expect(shared.getByRole('heading', { name: 'Valid credential' })).toBeVisible();
  await expect(shared).toContainText('Introduction to Machine Learning');
  await expect(shared).not.toContainText('Asha');
  await shared.getByLabel('Whose certificate should this be?').fill('Kabir Nair');
  await shared.getByRole('button', { name: 'Check name' }).click();
  await expect(shared).toContainText('approved for someone with a different name');
  await shared.getByLabel('Whose certificate should this be?').fill('verma asha');
  await shared.getByRole('button', { name: 'Check name' }).click();
  await expect(shared).toContainText('Yes. This is the name');

  // the downloaded file, untouched and then with one character of the signed text changed
  const keys = JSON.stringify(await (await employer.request.get('/.well-known/jwks.json')).json());
  const result = employer.getByRole('region', { name: 'Verification result' });
  const check = async (text: string) => {
    await employer.goto('/verify');
    await employer.getByLabel(/^Credential \(compact JWS/).fill(text);
    await employer.getByText('Issuer keys (optional)').click();
    await employer.getByLabel('Or paste a JWKS').fill(keys);
    await employer.getByRole('button', { name: 'Verify credential' }).click();
  };
  await check(file);
  await expect(result.getByRole('heading', { name: 'Valid credential' })).toBeVisible();

  const jws: string = JSON.parse(file).proof.jws;
  const [header, payload, signature] = jws.split('.');
  const altered = Buffer.from(Buffer.from(payload, 'base64url').toString().replace('Machine', 'Marine')).toString('base64url');
  await check([header, altered, signature].join('.'));
  await expect(result.getByRole('heading', { name: 'Not valid' })).toBeVisible();

  // faculty undo the approval, and the same link and file stop being valid
  await faculty.goto('/faculty/history');
  await faculty.getByRole('row', { name: /Introduction to Machine Learning/ }).getByRole('button', { name: 'Revert' }).click();
  await faculty.getByRole('dialog').getByLabel('Reason').fill('Approved by mistake.');
  await faculty.getByRole('dialog').getByRole('button', { name: /revert/i }).click();
  await expect(faculty.getByRole('dialog')).toBeHidden();
  await employer.goto(link);
  await expect(shared.getByRole('heading', { name: 'Not valid' })).toBeVisible();
  await expect(shared).toContainText('revoked');
  await check(file);
  await expect(result.getByRole('heading', { name: 'Not valid' })).toBeVisible();
});

test('the student sees why a certificate was rejected', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Introduction to Machine Learning/ }).click();
  await faculty.getByRole('button', { name: 'Reject', exact: true }).click();
  const dialog = faculty.getByRole('dialog');
  await dialog.getByRole('textbox').fill('The photo is too blurred to read.');
  await dialog.getByRole('button', { name: /reject/i }).click();
  await expect(dialog).toBeHidden();

  const student = await signIn(browser, 'student');
  await expect(student.getByText('The photo is too blurred to read.').first()).toBeVisible();
});

test('the sample on the landing page fails after one edit', async ({ page }) => {
  await page.goto('/');
  const sample = page.getByRole('region', { name: /signed sample/ });
  await expect(sample.getByRole('status')).toContainText('Valid. The text matches');
  await sample.getByLabel('Certificate', { exact: true }).fill('Cloud Computings');
  await expect(sample.getByRole('status')).toContainText('Not valid');
  await sample.getByRole('button', { name: 'Undo edits' }).click();
  await expect(sample.getByRole('status')).toContainText('Valid. The text matches');
});

test('a student uploads without Gemini and faculty see it beside the original', async ({ browser }) => {
  const student = await signIn(browser, 'student');
  await student.goto('/student/upload');
  const picture = await student.screenshot();
  await student.getByLabel('Certificate file').setInputFiles({ name: 'networks.png', mimeType: 'image/png', buffer: picture });
  await student.getByRole('button', { name: 'Type the fields myself' }).click();
  await student.getByLabel('Certificate title').fill('Computer Networks');
  await student.getByLabel('Awarded by').fill('Example University');
  await student.getByLabel('Date on certificate').fill('2026-09-01');
  await student.getByRole('button', { name: /submit/i }).click();
  await expect(student.getByRole('heading', { name: 'Submitted for review' })).toBeVisible();

  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Computer Networks/ }).click();
  await expect(faculty.getByLabel('Uploaded by')).toContainText('Asha Verma');
  const original = faculty.getByRole('img', { name: /Computer Networks/ });
  await expect.poll(() => original.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(300);
});

test('an admin revokes a credential and the student cannot replace it', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Introduction to Machine Learning/ }).click();
  await faculty.getByRole('button', { name: 'Approve and issue credential' }).click();
  await expect(faculty.getByRole('heading', { name: 'Introduction to Machine Learning' })).toHaveCount(0);
  const student = await signIn(browser, 'student');
  await student.getByRole('button', { name: 'View credential' }).first().click();
  const link = await student.getByLabel('Verification link').inputValue();

  const admin = await signIn(browser, 'admin');
  await admin.goto('/admin/vc-management');
  await admin.getByRole('textbox').first().fill(link);
  await admin.keyboard.press('Enter');
  await admin.getByRole('button', { name: 'Revoke credential' }).click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Issued to the wrong person.');
  await dialog.getByRole('button', { name: /revoke/i }).click();
  await expect(dialog).toBeHidden();

  await student.reload();
  const row = student.getByRole('row', { name: /Introduction to Machine Learning/ });
  await expect(row).toContainText('Revoked');
  await expect(row.getByRole('button', { name: /credential/i })).toHaveCount(0);
});

test('faculty are warned when the certificate names someone else', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Digital Signal Processing/ }).click();
  await expect(faculty.getByLabel('Uploaded by').getByRole('alert')).toContainText('Gemini read Arjun Mehta. The account belongs to Kabir Nair.');
  await faculty.getByRole('button', { name: /Introduction to Machine Learning/ }).click();
  await expect(faculty.getByLabel('Uploaded by')).toContainText('the same name');
  await expect(faculty.getByLabel('Uploaded by').getByRole('alert')).toHaveCount(0);
});

test('a student prints one page that leads to the public check', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  await faculty.getByRole('button', { name: /Introduction to Machine Learning/ }).click();
  await faculty.getByRole('button', { name: 'Approve and issue credential' }).click();
  await expect(faculty.getByRole('heading', { name: 'Introduction to Machine Learning' })).toHaveCount(0);

  const student = await signIn(browser, 'student');
  await student.getByRole('button', { name: 'View credential' }).first().click();
  const link = await student.getByLabel('Verification link').inputValue();
  await expect(student.getByRole('link', { name: 'Add to LinkedIn' })).toHaveAttribute('href', new RegExp(encodeURIComponent(link).slice(0, 60)));
  await student.getByRole('link', { name: 'Print with QR code' }).click();
  const sheet = student.getByRole('article', { name: 'Printable certificate' });
  await expect(sheet).toContainText('Asha Verma');
  await expect(sheet).toContainText(link);
  await expect(sheet.getByRole('img', { name: /QR code/ })).toBeVisible();
  const pdf = (await student.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

test('approved certificates without a credential stay listed until one is issued', async ({ browser }) => {
  const faculty = await signIn(browser, 'faculty');
  const issue = faculty.getByRole('button', { name: /^Issue credential for/ });
  await expect(issue).toHaveCount(3);
  await issue.first().click();
  await expect(issue).toHaveCount(2);
  await faculty.reload();
  await expect(faculty.getByText('2 certificates approved without a credential')).toBeVisible();
  await expect(issue).toHaveCount(2);
});
