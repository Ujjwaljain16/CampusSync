// What signed-in users may write directly, and when a credential row may exist.
const CERT = '99999999-9999-4999-8999-999999999990';
const VC = 'urn:uuid:99999999-9999-4999-8999-999999999991';

export default async function ({ db, as, q, check, expectError }) {
  const [faculty] = await q(`select user_id, organization_id from public.user_roles where role = 'faculty' and approval_status = 'approved' limit 1`);
  const asFaculty = (sql) => () => as(faculty.user_id, (d) => d.query(sql));
  const asService = (sql, params) => db.query(sql, params);
  const issue = () => asService(
    `insert into public.verifiable_credentials (id, issuer, issuance_date, credential, student_id, certificate_id, organization_id, status)
     values ($1, 'i', now(), '{}', $2, $3, $4, 'active')`, [VC, faculty.user_id, CERT, faculty.organization_id]);

  await db.exec('set role service_role');
  await asService(
    `insert into public.certificates (id, student_id, organization_id, title, institution, date_issued, file_url)
     values ($1, $2, $3, 't', 'X', '2020-01-01', 'x')`, [CERT, faculty.user_id, faculty.organization_id]);
  await expectError('a pending certificate cannot have an active credential', issue, /not verified/);
  await asService(`update public.certificates set verification_status = 'verified' where id = $1`, [CERT]);
  await issue();
  check('a verified certificate can', (await q(`select 1 from public.verifiable_credentials where id = '${VC}' and status = 'active'`)).length === 1);
  await asService(`update public.verifiable_credentials set status = 'revoked', revoked_at = now() where id = $1`, [VC]);
  check('the service role can revoke', (await q(`select status from public.verifiable_credentials where id = '${VC}'`))[0].status === 'revoked');
  await db.exec('reset role');

  await expectError('faculty cannot insert a certificate directly', asFaculty(
    `insert into public.certificates (student_id, organization_id, title, institution, date_issued, file_url)
     values ('${faculty.user_id}', '${faculty.organization_id}', 't', 'X', '2020-01-01', 'x')`), /permission denied/);
  await expectError('nor change its status', asFaculty(`update public.certificates set verification_status = 'verified' where id = '${CERT}'`), /permission denied/);
  await expectError('nor change a credential', asFaculty(`update public.verifiable_credentials set status = 'active' where id = '${VC}'`), /permission denied/);

  await db.exec(`insert into storage.objects (bucket_id, name) values ('certificates', '${faculty.user_id}/a.pdf')`);
  const removed = await as(faculty.user_id, (d) => d.query(`delete from storage.objects where name = '${faculty.user_id}/a.pdf' returning 1`));
  check('an owner cannot delete a stored file directly', removed.rows.length === 0);
  await expectError('nor add one', asFaculty(`insert into storage.objects (bucket_id, name) values ('certificates', '${faculty.user_id}/b.pdf')`), /row-level security/);

  await db.exec(`update auth.users set email = 'someone@a.test' where id = '${faculty.user_id}'`);
  const lookup = `select public.auth_user_id_by_email(' Someone@A.test ') as id`;
  const found = await as(faculty.user_id, (d) => d.query(lookup), 'service_role');
  check('the service role finds a user id by email', found.rows[0].id === faculty.user_id);
  await expectError('a signed-in user cannot', asFaculty(lookup), /permission denied/);
}
