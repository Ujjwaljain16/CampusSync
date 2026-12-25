/**
 * In-memory stand-in for the parts of Supabase the app calls, used by `npm run demo` and the browser
 * tests. It accepts any password and has no row level security, so it only listens on this computer.
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createTables, users } from './data.mjs';

export const BACKEND_PORT = 54399;

const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and']);
const OWNER_COLUMNS = ['student_id', 'user_id', 'recruiter_id', 'faculty_id'];

let tables;
let ready = false;
const files = new Map();

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function sessionFor(user) {
  const expires = Math.floor(Date.now() / 1000) + 36_000;
  const claims = { sub: user.id, email: user.email, aud: 'authenticated', role: 'authenticated', exp: expires };
  return {
    access_token: `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(claims)}.ZGVtbw`,
    refresh_token: user.id,
    token_type: 'bearer',
    expires_in: 36_000,
    expires_at: expires,
    user,
  };
}

function userFrom(request) {
  try {
    const payload = JSON.parse(Buffer.from(request.headers.authorization.split('.')[1], 'base64url'));
    return users.find((u) => u.id === payload.sub);
  } catch {
    return undefined;
  }
}

/** One PostgREST filter such as `status=eq.pending` as a predicate. */
function predicate(column, expression) {
  const negated = expression.startsWith('not.');
  const [operator, ...rest] = (negated ? expression.slice(4) : expression).split('.');
  const wanted = rest.join('.');
  if (column === 'verifiable_credentials') {
    // `is.null` on an embedded table keeps the rows that have no related one
    const none = (row) => !tables[column].some((credential) => credential.certificate_id === row.id);
    return negated ? (row) => !none(row) : none;
  }
  const read = (row) => column.split(/->>?/).reduce((value, key) => value?.[key], row);
  const test = (row) => {
    const value = read(row);
    switch (operator) {
      case 'eq':
        return String(value) === wanted;
      case 'neq':
        return String(value) !== wanted;
      case 'is':
        return String(value ?? null) === wanted;
      case 'in':
        return wanted.slice(1, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).includes(String(value));
      case 'like':
      case 'ilike':
        return String(value ?? '').toLowerCase().includes(wanted.replace(/[%*]/g, '').toLowerCase());
      case 'gte':
        return value >= wanted;
      case 'lte':
        return value <= wanted;
      case 'gt':
        return value > wanted;
      case 'lt':
        return value < wanted;
      default:
        throw new Error(`demo backend: filter "${operator}" is not supported`);
    }
  };
  return negated ? (row) => !test(row) : test;
}

function filtersFrom(params) {
  const filters = [...params].filter(([key]) => !NOT_FILTERS.has(key) && !key.includes('.')).map(([k, v]) => predicate(k, v));
  const either = params.get('or');
  if (either) {
    const options = either.slice(1, -1).split(/,(?![^()]*\))/).map((part) => {
      const dot = part.indexOf('.');
      return predicate(part.slice(0, dot), part.slice(dot + 1));
    });
    filters.push((row) => options.some((matches) => matches(row)));
  }
  return filters;
}

/** Adds related rows for embeds such as `select=*,organizations(name)`. */
function embed(row, select) {
  const result = { ...row };
  for (const [, alias, table] of select.matchAll(/(?:(\w+):)?(\w+)(?:!\w+)*\(/g)) {
    const related = tables[table] ?? [];
    if (table === 'verifiable_credentials') {
      result[alias ?? table] = related.filter((r) => r.certificate_id === row.id);
      continue;
    }
    const key = table === 'profiles' ? OWNER_COLUMNS.find((c) => row[c]) : `${table.replace(/s$/, '')}_id`;
    result[alias ?? table] = related.find((r) => r.id === row[key]) ?? null;
  }
  return result;
}

function insert(table, payload, conflict) {
  return [payload].flat().map((row) => {
    const existing = conflict && table.find((r) => conflict.split(',').every((c) => r[c] === row[c]));
    if (existing) return Object.assign(existing, row);
    const created = { id: randomUUID(), created_at: new Date().toISOString(), ...row };
    table.push(created);
    return created;
  });
}

/** What the database trigger trg_sync_org_domains does. */
function syncDomains(organization) {
  const wanted = organization.settings?.allowed_email_domains ?? [];
  const kept = tables.organization_domains.filter((d) => d.organization_id !== organization.id || wanted.includes(d.domain));
  const added = wanted.filter((domain) => !kept.some((d) => d.organization_id === organization.id && d.domain === domain));
  tables.organization_domains = kept;
  insert(kept, added.map((domain) => ({ organization_id: organization.id, domain })));
}

function rest(request, url, body, send) {
  const name = url.pathname.split('/').pop();
  const table = (tables[name] ??= []);
  const params = url.searchParams;
  const matches = (row) => filtersFrom(params).every((filter) => filter(row));

  let rows = request.method === 'POST' ? insert(table, body, params.get('on_conflict')) : table.filter(matches);
  if (request.method === 'PATCH') rows.forEach((row) => Object.assign(row, body));
  if (request.method === 'DELETE') tables[name] = table.filter((row) => !rows.includes(row));

  if (name === 'organizations' && ['POST', 'PATCH'].includes(request.method)) rows.forEach(syncDomains);

  const total = rows.length;
  const [column, direction] = params.get('order')?.split(',')[0].split('.') ?? [];
  if (column) {
    const sign = direction === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => sign * (a[column] === b[column] ? 0 : a[column] > b[column] ? 1 : -1));
  }
  const offset = Number(params.get('offset') ?? 0);
  rows = rows.slice(offset, offset + Number(params.get('limit') ?? 1000)).map((row) => embed(row, params.get('select') ?? ''));

  const range = { 'content-range': `${offset}-${offset + rows.length - 1}/${total}` };
  if (request.headers.accept?.includes('pgrst.object')) {
    if (rows.length !== 1) return send({ code: 'PGRST116', message: 'Expected one row', details: `The result contains ${rows.length} rows` }, 406);
    return send(rows[0], 200, range);
  }
  return send(rows, request.method === 'POST' ? 201 : 200, range);
}

const escapeXml = (text) => text.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

function drawCertificate(path) {
  const row = tables.certificates.find((c) => c.storage_path === path);
  const student = tables.profiles.find((p) => p.id === row?.student_id);
  const line = (y, size, text) => `<text x="500" y="${y}" font-size="${size}">${escapeXml(text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" font-family="Georgia, serif" fill="#13264b" text-anchor="middle"><rect width="1000" height="700" fill="#fff"/><rect x="28" y="28" width="944" height="644" fill="none" stroke="#13264b" stroke-width="3"/>${line(150, 34, row?.institution ?? 'Demo')}${line(260, 24, 'This certifies that')}${line(320, 44, row?.verification_details?.recipient?.name ?? student?.full_name ?? '')}${line(385, 24, 'has completed')}${line(450, 38, row?.title ?? '')}${line(560, 24, row?.date_issued ?? '')}${line(640, 18, 'Demo document, not a real certificate')}</svg>`;
}

function auth(request, url, body, send) {
  if (url.pathname === '/auth/v1/token') {
    const user = users.find((u) => u.email === body?.email || u.id === body?.refresh_token);
    return user ? send(sessionFor(user)) : send({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
  }
  if (url.pathname === '/auth/v1/user') {
    const user = userFrom(request);
    return user ? send(user) : send({ msg: 'No session' }, 401);
  }
  if (url.pathname === '/auth/v1/admin/users') return send({ users });
  if (url.pathname.startsWith('/auth/v1/admin/users/')) {
    const user = users.find((u) => u.id === url.pathname.split('/').pop());
    return user ? send(user) : send({ msg: 'User not found' }, 404);
  }
  return send({});
}

async function handle(request, response) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const url = new URL(request.url, `http://127.0.0.1:${BACKEND_PORT}`);
  const send = (data, status = 200, headers = {}) => {
    response.writeHead(status, { 'content-type': 'application/json', ...headers });
    response.end(request.method === 'HEAD' ? undefined : JSON.stringify(data));
  };
  let body = null;
  try {
    body = JSON.parse(raw.toString());
  } catch {
    // uploads and empty bodies are not JSON
  }

  if (url.pathname === '/demo/ready') return send({ ready }, ready ? 200 : 503);
  if (url.pathname === '/demo/reset') {
    tables = createTables();
    files.clear();
    return send({ ok: true });
  }
  if (url.pathname.startsWith('/auth/v1/')) return auth(request, url, body, send);
  // the per-process limits of the app still apply
  if (url.pathname === '/rest/v1/rpc/rate_limit_hit') {
    return send([{ allowed: true, remaining: body.p_limit, reset_at: new Date(Date.now() + body.p_window_seconds * 1000).toISOString() }]);
  }
  if (url.pathname === '/rest/v1/rpc/auth_user_id_by_email') return send(users.find((u) => u.email === body.p_email)?.id ?? null);
  if (url.pathname.startsWith('/rest/v1/rpc/')) return send(null);
  if (url.pathname.startsWith('/rest/v1/')) return rest(request, url, body, send);

  const signed = url.pathname.match(/^\/storage\/v1\/object\/sign\/[^/]+\/(.+)$/);
  if (signed && request.method === 'POST') return send({ signedURL: `/object/sign/certificates/${signed[1]}?token=demo` });
  if (signed) {
    const path = decodeURIComponent(signed[1]);
    const file = files.get(path);
    response.writeHead(200, { 'content-type': file?.type ?? 'image/svg+xml' });
    return response.end(file?.data ?? drawCertificate(path));
  }
  const stored = url.pathname.match(/^\/storage\/v1\/object\/[^/]+\/(.+)$/);
  if (stored && ['POST', 'PUT'].includes(request.method)) {
    files.set(decodeURIComponent(stored[1]), { data: raw, type: request.headers['content-type'] });
    return send({ Key: stored[1] });
  }
  return send({});
}

/** The app is up and the demo credentials are issued. */
export const markReady = () => {
  ready = true;
};

export function startBackend() {
  tables = createTables();
  const server = http.createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error(error.message);
      response.writeHead(500, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ message: error.message }));
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(BACKEND_PORT, '127.0.0.1', () => resolve(server));
  });
}
