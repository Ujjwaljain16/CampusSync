# CampusSync: the product and its design

## What the product is

Students upload a certificate. Gemini reads the fields. A faculty member checks the original and approves it. The server
signs the result. Anyone can then check that signature without an account.

The valuable moment is the last one. Everything else exists to make that check trustworthy.

## What really happens, per role

| Role | Works end to end in the UI |
|---|---|
| Student | Sign up with an allowed email domain, upload, correct extracted fields or type them, track review, open, print and share the credential, delete, privacy switches |
| Faculty | Wait for approval, review the queue with a warning when names differ, approve or reject (one or many), see history, revert an approval (revokes the credential) |
| Recruiter | Wait for platform approval, request access per organization, search students, favourites, pipeline, contact log, PDF export |
| Org admin | Approve faculty and recruiter requests, revoke recruiter access and credentials, change roles, organization analytics |
| Super admin | Create organizations, manage their admins, settings and email domains, approve recruiters |
| Anyone | Check a credential at `/verify` and whether a name matches it, open a portfolio the student made public |

## Design direction

**Idea: security printing.** Real certificates and banknotes carry a guilloche, a fine line pattern that is hard to copy.
Every CampusSync credential gets one, drawn from its id. It helps people recognise a credential; only the
signature proves anything. It is the one decorative element; everything around it stays quiet.

- **Colour:** ink `#13264B`, paper `#F1F5F6`, white sheet, blue `#1D4FC4` for actions, blue to green line work from the
  existing logo. Green, ochre and red appear only as verified, waiting and rejected or revoked.
- **Type:** Archivo, one family. Its width axis does the work: wide for headings, normal for text.
- **Words:** one name per state everywhere: Waiting for review, Verified, Rejected, Revoked.
- **Rules:** left aligned, tables for records, no glow, no floating particles, no number that is not measured.

## Next

- A public demo that needs no clone, on a database of its own.
- Proof that an organization owns an email domain before it can add it.
- Next.js 16.
- A baseline schema, so a new database can be created from the repository alone.
