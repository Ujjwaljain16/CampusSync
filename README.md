<div align="center">

<img src="./my-app/public/logo-clean.svg" alt="CampusSync" width="260" />

# CampusSync

### Multi-tenant campus recruitment with verifiable digital credentials

A platform for universities to validate student achievements, issue
cryptographically signed credentials, and connect recruiters with
verified candidates.

[![CI](https://github.com/Ujjwaljain16/CampusSync/actions/workflows/ci.yml/badge.svg)](https://github.com/Ujjwaljain16/CampusSync/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Preview](#preview) · [Features](#features) · [Architecture](#architecture) · [Credential Verification](#credential-verification) · [Benchmarks](#database-performance) · [Getting Started](#getting-started)

</div>

---

## Overview

Students collect certificates from courses, internships, competitions,
and professional training. Universities need to validate those
achievements, while recruiters need a reliable way to verify them.

CampusSync brings these workflows into a single multi-tenant platform.

Students upload certificates, Google Gemini extracts structured
information, and faculty review the submitted documents. Approved
certificates can then be issued as digitally signed credentials that
can be independently verified.

Recruiters discover verified candidates within organizations that
have explicitly granted them access.

```text
Upload → Extract → Review → Approve → Sign → Verify → Recruit
```

**Project status:** Working pilot with documented authorization
policies, automated tests, database benchmarks, and a standalone
credential verifier.

## Preview

![CampusSync application preview](https://github.com/user-attachments/assets/2215fee3-3ac0-4c8f-b8eb-ff49635fce14)

| Platform preview | Application workflow |
|---|---|
| ![CampusSync interface](https://github.com/user-attachments/assets/68fe9b65-0400-404e-a4b6-76833c241d39) | ![CampusSync workflow](https://github.com/user-attachments/assets/365776ff-9902-4b67-b613-b35819277e85) |

<details>
<summary><strong>View the complete screenshot gallery</strong></summary>

![CampusSync application screen](https://github.com/user-attachments/assets/7165c7d0-a63c-4544-90f4-428abee3f0e6)

![CampusSync application screen](https://github.com/user-attachments/assets/e6934b5d-c6b8-408a-9711-b36e68709600)

![CampusSync application screen](https://github.com/user-attachments/assets/0156943f-6e78-4a4d-ad3d-3eebbd52e15b)

![CampusSync application screen](https://github.com/user-attachments/assets/81c5f47c-ac9a-47d5-9e0a-b8eadf2234e0)

![CampusSync application screen](https://github.com/user-attachments/assets/6bd9b53e-c107-4662-9aaf-d38b8c3c02a7)

![CampusSync application screen](https://github.com/user-attachments/assets/c955233f-8da1-4a2f-b59a-cc332dfc0942)

![CampusSync application screen](https://github.com/user-attachments/assets/20e8ffda-c656-41ed-96c2-170131375313)

![CampusSync application screen](https://github.com/user-attachments/assets/d7a95f63-d3e6-47b3-a3fb-5a9254614513)

![CampusSync application screen](https://github.com/user-attachments/assets/1e5defe6-8002-48c1-82e4-de5cf8392d7e)

![CampusSync application screen](https://github.com/user-attachments/assets/2eaeb796-fc84-43b7-9b05-c506ad408e75)

</details>

## Engineering highlights

| Area | Implementation or measured result |
|---|---|
| Multi-tenancy | Organization-scoped authorization with PostgreSQL Row-Level Security |
| Authorization | Six application roles with explicit organization membership |
| Credential issuance | JWS signatures, `did:web` issuer identity, and public verification keys |
| Independent verification | Standalone Node.js verifier |
| Credential lookup | **1,172 ms → 0.207 ms** median database latency |
| Pending certificate retrieval | **1.85 ms → 0.476 ms** median database latency |
| Benchmark dataset | **1,000,006 certificates** across 43 simulated organizations |
| File access | Private storage with authorized, five-minute signed URLs |
| API surface | 100 route files containing 134 HTTP handlers |

The database figures come from controlled PostgreSQL benchmarks using
seeded data. They measure SQL performance independently of HTTP,
Supabase API, and frontend latency.

[Benchmark report](./my-app/docs/BENCHMARKS.md) ·
[System architecture](./my-app/docs/ARCHITECTURE.md) ·
[Security architecture](./my-app/docs/Security-Auth-flow.md)

## Features

### Student portal

Students maintain a portfolio of academic and professional achievements.

- Upload certificate images and PDF documents.
- Review automatically extracted certificate information.
- Track faculty review and approval status.
- Access issued digital credentials.
- Manage profile information and privacy preferences.
- Publish an optional verified-credentials portfolio.

### Faculty portal

Faculty members provide the human review stage of credential issuance.

- Review certificate submissions.
- Inspect original documents alongside extracted information.
- Approve or reject submitted certificates.
- Manage verification requests within their organization.

### Recruiter portal

Recruiters discover candidates through permission-based access to
participating organizations.

- Search students by institution, skills, and verification status.
- Inspect verified achievements.
- Access multiple approved organizations.
- Verify credential authenticity and revocation status.
- View student-controlled profile information.

### Organization administration

Administrators manage their institution's users and access policies.

- Manage organization memberships.
- Approve and delegate roles.
- Control recruiter access.
- Review organization activity and audit records.
- Manage administrative permissions.

[Complete user workflows](./my-app/docs/User-Workflow.md)

## Architecture

CampusSync uses the Next.js App Router for its application interface
and server-side API handlers, with Supabase providing authentication,
PostgreSQL, and private document storage.

```mermaid
flowchart TB
    subgraph Users
        A[Student]
        B[Faculty]
        C[Recruiter]
        D[Administrator]
    end

    subgraph Application
        E[Next.js and React]
        F[API Route Handlers]
        G[Authentication]
        H[Role and Organization Checks]
    end

    subgraph Services
        I[Certificate Service]
        J[Credential Issuer]
        K[Recruitment Service]
        L[Audit Logging]
    end

    subgraph Infrastructure
        M[(PostgreSQL)]
        N[Supabase Auth]
        O[Private Storage]
        P[Google Gemini]
    end

    A --> E
    B --> E
    C --> E
    D --> E

    E --> F
    F --> G
    G --> N
    G --> H

    H --> I
    H --> J
    H --> K
    H --> L

    I --> O
    I --> P
    I --> M
    J --> M
    K --> M
    L --> M

    J --> Q[Signed Credential]
    Q --> R[Independent Verifier]
```

Application routes enforce authentication, role permissions, and
organization boundaries. PostgreSQL Row-Level Security provides
an additional enforcement layer for user-session database queries.

[Detailed architecture](./my-app/docs/ARCHITECTURE.md) ·
[Database query flow](./my-app/docs/DB-Query-flow.md)

## Certificate lifecycle

### 1. Upload and extraction

A student uploads a certificate to private storage.

The application sends the document to Google Gemini for structured
field extraction.

| Extracted field | Example |
|---|---|
| Certificate title | Cloud Computing Fundamentals |
| Issuing institution | Example University |
| Recipient | Student name |
| Issue date | 2026-01-15 |
| Description | Course completion details |

The extracted information is advisory. Faculty members review the
original document before approving a certificate.

### 2. Human verification

```mermaid
flowchart TD
    A[Certificate Upload] --> B[Private Storage]
    B --> C[Gemini Extraction]
    C --> D[Structured Certificate Data]
    D --> E[Faculty Review]

    E -->|Rejected| F[Rejected Submission]
    E -->|Approved| G[Verified Certificate]

    G --> H[Credential Issuance]
    H --> I[Digital Signature]
    I --> J[Student Credential]
```

### 3. Credential issuance

Once a certificate is approved, the backend can issue a signed
credential containing the verified achievement.

The database enforces a maximum of one active credential per
certificate.

### 4. Verification and revocation

A recipient or recruiter can inspect a credential through the public
verification interface or the standalone verifier.

Credentials can be revoked by the issuing system. Verification checks
both the signature and available revocation information.

## Credential verification

CampusSync issues credentials modeled on the W3C Verifiable
Credentials Data Model 1.0, using JSON Web Signatures (JWS).

### Trust architecture

```mermaid
flowchart LR
    A[Verified Certificate] --> B[Credential Issuer]
    C[Private Signing Key] --> B

    B --> D[Signed Credential]
    D --> E[Verifier]

    F[Public JWKS] --> E
    G[Revocation Information] --> E

    E --> H{Verification Result}
    H --> I[Valid]
    H --> J[Invalid or Revoked]
    H --> K[Status Unavailable]
```

| Component | Implementation |
|---|---|
| Credential format | W3C VC Data Model-inspired structure |
| Digital signature | JSON Web Signature |
| Signing library | JOSE |
| Supported algorithms | EdDSA, ES256, RS256 |
| Issuer identity | `did:web` |
| Public key discovery | JSON Web Key Set |
| Credential revocation | Database status and optional signed status list |
| Key rotation | Current signing key with retained previous public keys |

The application publishes issuer identity and verification keys through:

```text
/.well-known/did.json
/.well-known/jwks.json
```

A valid signature establishes that the credential was signed by the
corresponding key and that the signed content has not been altered.

The accuracy of the underlying achievement depends on the issuer's
review process and the verifier's trust in that issuer.

CampusSync does not implement JSON-LD proof suites or claim independent
W3C conformance certification.

[Credential design](./my-app/docs/VERIFIABLE-CREDENTIALS.md) ·
[Key rotation runbook](./my-app/docs/KEY-ROTATION.md)

### Independent verification

The repository includes a standalone Node.js verifier that can validate
credentials using public issuer keys without accessing the application
database.

```bash
git clone https://github.com/Ujjwaljain16/CampusSync.git
cd CampusSync/verifier

npm install
```

Verify an existing credential using a trusted local JWKS file:

```bash
node bin/campussync-verify.mjs credential.jws \
  --jwks issuer-jwks.json \
  --issuer did:web:issuer.example
```

Replace the example credential, key file, and issuer identifier with
the values for the issuer you trust.

The verifier checks supported algorithms, signing key selection,
signature integrity, and applicable credential claims.

Offline revocation checks require credentials with a supported status
entry and the corresponding status information. Older credentials may
require an online status check.

[Standalone verifier documentation](./verifier/README.md)

### Optional credential modules

Additional credential capabilities are available behind feature flags
and are disabled by default.

| Module | Purpose |
|---|---|
| [Selective disclosure](./my-app/docs/SELECTIVE-DISCLOSURE.md) | Share selected credential attributes using an SD-JWT-style implementation |
| [Transparency log](./my-app/docs/TRANSPARENCY-LOG.md) | Record issuance in an append-only Merkle log with signed tree heads |
| [Signed status list](./my-app/docs/VERIFIABLE-CREDENTIALS.md) | Publish signed credential revocation information |

## Multi-tenant authorization

Each organization operates within a shared application and database
while maintaining its own memberships and access boundaries.

```mermaid
flowchart TD
    A[Authenticated User] --> B[Approved Role Lookup]
    B --> C[Route Permission Check]
    C --> D[Organization Access Check]

    D -->|Denied| E[Reject Request]
    D -->|Allowed| F[Authorized Operation]

    F --> G[Organization-Scoped Query]
    G --> H[PostgreSQL RLS for User Sessions]
```

### Role model

| Role | Primary responsibility |
|---|---|
| `super_admin` | Platform-wide administration |
| `org_admin` | Organization management |
| `admin` | Delegated administrative operations |
| `faculty` | Certificate review and verification |
| `student` | Personal credentials and profile management |
| `recruiter` | Authorized candidate discovery |

Recruiters receive access through approved organization-specific
role assignments.

A recruiter authorized for one university does not automatically
receive access to another university's candidate pool.

### Enforcement layers

1. **Authentication** — Validate the server-managed session.
2. **Authorization** — Check the user's approved role.
3. **Tenant isolation** — Verify organization membership.
4. **Database policies** — Apply RLS to user-session queries.
5. **Audit logging** — Record relevant backend activity.

Privileged service-role operations bypass PostgreSQL RLS and therefore
depend on explicit server-side authorization.

[Multi-organization architecture](./my-app/docs/Multi-Org-Arch.md) ·
[Database schema and RLS matrix](./my-app/docs/DATABASE-SCHEMA.md)

## Security and privacy

### Authentication

- Supabase Auth with email/password and Google OAuth.
- Server-managed HttpOnly session cookies.
- Secure cookie configuration.
- Server-side password reset handling.
- Route-level authentication and permission checks.

### Document security

Certificates are stored in a private Supabase Storage bucket.

The application verifies access permissions before generating a
short-lived signed URL for a document.

| Control | Behavior |
|---|---|
| Storage visibility | Private |
| Signed URL validity | 300 seconds |
| Document access | Authorization required |
| Public portfolio | Disabled by default |
| Personal information | Controlled through student privacy preferences |

### Application protection

- PostgreSQL-backed rate limiting with an in-memory fallback.
- Rate-limited public credential verification.
- Backend-only audit log writes.
- Automated route authorization checks.
- Dependency auditing and CodeQL analysis.
- Optional redacted error notifications.
- Issuer key rotation procedures.

Rate limiting falls back to local enforcement when its shared
PostgreSQL-backed mechanism is unavailable.

### Data processing

Certificate documents are sent to Google's Gemini API for extraction.
This external processing should be considered when evaluating the
platform for institutional deployment.

[Security policy](./SECURITY.md) ·
[Security audit report](./my-app/docs/AUDIT-CLOSURE.md) ·
[Private storage](./my-app/docs/PRIVATE-STORAGE.md) ·
[Session management](./my-app/docs/SESSION-COOKIES.md)

## Database performance

CampusSync's schema changes were benchmarked using PostgreSQL 17
against a reconstructed baseline schema and an optimized schema.

Both configurations used identical seeded data.

### Benchmark dataset

| Entity | Records |
|---|---:|
| Certificates | 1,000,006 |
| Audit records | 1,000,003 |
| Credentials | 280,005 |
| Users and profiles | 102,007 |
| Organizations | 43 |

### Query latency

Median transaction latency across three benchmark rounds.

| Query | Original | Optimized | Speedup |
|---|---:|---:|---:|
| Credential lookup by certificate | 1,172 ms | **0.207 ms** | **5,662×** |
| Latest 50 pending certificates | 1.85 ms | **0.476 ms** | **3.89×** |
| Student certificate retrieval | 0.398 ms | 0.272 ms | 1.46× |
| Organization audit history | 0.406 ms | 0.356 ms | 1.14× |
| Role lookup | 0.259 ms | 0.220 ms | 1.18× |

### Credential lookup optimization

The original lookup searched within a JSON credential document to
identify its associated certificate.

The optimized schema exposes the relationship through a dedicated
`certificate_id` column and an indexed lookup.

| Metric | Original | Optimized |
|---|---:|---:|
| Median latency | 1,172 ms | **0.207 ms** |
| P95 latency | 2,499 ms | **0.231 ms** |
| Query throughput | 6 queries/s | **37,280 queries/s** |

This improvement applies to a specific database lookup. Credential
signature validation, network requests, and application processing
are outside the benchmark.

### Regression identified

The unpaginated query retrieving all pending certificates became
slower after the schema changes.

| Query | Original p50 | Optimized p50 |
|---|---:|---:|
| All pending certificates | 9.90 ms | 10.90 ms |

The paginated query returned substantially faster results, while
the existing unbounded application query remained an optimization
opportunity.

### Methodology

- PostgreSQL 17.11.
- Four-vCPU GitHub Actions runner.
- `pgbench` with eight clients and four threads.
- Three interleaved benchmark rounds.
- Five-second warm-up followed by twenty-second measurement windows
  for read queries.
- Identical seeded datasets and warm caches.

An earlier single-run insert performance improvement could not be
reproduced consistently and was withdrawn.

[Full benchmark report](./my-app/docs/BENCHMARKS.md) ·
[Raw measurements](./my-app/docs/benchmarks/) ·
[Benchmark workflow](./.github/workflows/benchmark-db.yml)

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15.5, React 19, TypeScript |
| Styling | Tailwind CSS 4, Radix UI |
| Backend | Node.js, Next.js Route Handlers |
| Database | PostgreSQL, Supabase |
| Authentication | Supabase Auth, Google OAuth |
| Authorization | Role-based access control, PostgreSQL RLS |
| Document extraction | Google Gemini Vision |
| Digital credentials | JOSE, JWS, JWKS, `did:web` |
| Storage | Supabase Storage |
| Document processing | Sharp, jsPDF, PDF-lib |
| Testing | Vitest, database migration tests |
| Security analysis | CodeQL, dependency auditing |
| CI/CD | GitHub Actions |

## Getting started

### Prerequisites

- Node.js 20.9 or newer, with Node.js 22 recommended
- npm 10+
- A configured Supabase project
- Google Gemini API access for certificate extraction
- An issuer signing key for credential issuance

> [!IMPORTANT]
> The repository contains migrations applied to an existing database
> schema. The original baseline production schema is not included.
> A fresh Supabase project cannot currently be initialized from the
> repository alone.
>
> The standalone verifier and automated migration tests can be explored
> independently of the full application deployment.

### 1. Clone and install

```bash
git clone https://github.com/Ujjwaljain16/CampusSync.git
cd CampusSync/my-app

npm ci
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Configure the required values in `.env.local`.

```dotenv
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-key

# Certificate extraction
GEMINI_API_KEY=your-gemini-api-key

# Credential issuer
VC_ISSUER_JWK=your-private-jwk-json
NEXT_PUBLIC_ISSUER_DID=did:web:your-domain.example

# Application
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Supply `VC_ISSUER_JWK` as a valid single-line private JWK JSON object.
Generate a separate signing key for each environment.

Never expose the service-role key, Gemini API key, or private issuer
key through browser-accessible environment variables.

[Environment template](./my-app/.env.example)

### 3. Configure the database

For an existing compatible Supabase environment:

1. Confirm that the baseline application schema is present.
2. Review the documented migration order.
3. Apply the required schema and security migrations.
4. Configure the private `certificates` storage bucket.
5. Review authentication redirect URLs.

[Database schema](./my-app/docs/DATABASE-SCHEMA.md) ·
[Migration guide](./my-app/docs/MIGRATIONS.md) ·
[Storage configuration](./my-app/docs/PRIVATE-STORAGE.md)

### 4. Configure the initial administrator

Review the administrator setup requirements before running:

```bash
node --env-file=.env.local scripts/setup-superadmin.mjs
```

[Administration scripts](./my-app/scripts/README.md)

### 5. Start the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Testing

Run the application checks from the `my-app` directory.

```bash
# Type checking
npm run typecheck

# Linting
npm run lint

# Unit and integration tests
npm test

# Test coverage
npm run test:coverage

# Production build
npm run build

# Dependency audit
npm run audit:prod
```

### Database migration tests

The migration tests run against an in-process PostgreSQL model of
the application schema.

```bash
cd supabase/tests

npm ci
npm test
```

### Continuous integration

| Workflow | Purpose |
|---|---|
| [CI](./.github/workflows/ci.yml) | Application checks and automated tests |
| [CodeQL](./.github/workflows/codeql.yml) | Static security analysis |
| [Database benchmarks](./.github/workflows/benchmark-db.yml) | Reproducible PostgreSQL performance measurements |
| [Migrations](./.github/workflows/migrate.yml) | Database migration workflow |

## Repository structure

```text
CampusSync/
├── my-app/
│   ├── src/                  Next.js application and API handlers
│   ├── public/               Branding and static assets
│   ├── tests/                Application and authorization tests
│   ├── scripts/              Administration and benchmark tooling
│   ├── supabase/
│   │   ├── migrations/       Versioned database changes
│   │   ├── migrate/          Migration tooling
│   │   └── tests/            Database migration tests
│   └── docs/                 Architecture and engineering documentation
├── verifier/
│   ├── bin/                  Command-line entry point
│   └── src/                  Independent credential verification
├── .github/                  CI and security workflows
├── SECURITY.md               Security and disclosure policy
└── LICENSE
```

## Documentation

### Architecture

| Resource | Description |
|---|---|
| [System architecture](./my-app/docs/ARCHITECTURE.md) | Components, services, and request lifecycle |
| [Multi-organization architecture](./my-app/docs/Multi-Org-Arch.md) | Tenant isolation and access boundaries |
| [Database schema](./my-app/docs/DATABASE-SCHEMA.md) | Tables, indexes, policies, and migrations |
| [Database query flow](./my-app/docs/DB-Query-flow.md) | Application data-access patterns |
| [User workflows](./my-app/docs/User-Workflow.md) | End-to-end user journeys |

### Credentials and security

| Resource | Description |
|---|---|
| [Verifiable credentials](./my-app/docs/VERIFIABLE-CREDENTIALS.md) | Issuance, signing, and revocation |
| [Standalone verifier](./verifier/README.md) | Independent credential verification |
| [Selective disclosure](./my-app/docs/SELECTIVE-DISCLOSURE.md) | Attribute-level sharing |
| [Transparency log](./my-app/docs/TRANSPARENCY-LOG.md) | Merkle log and signed tree heads |
| [Authentication](./my-app/docs/Security-Auth-flow.md) | Authentication and authorization |
| [Key rotation](./my-app/docs/KEY-ROTATION.md) | Issuer and service key management |
| [Security audit](./my-app/docs/AUDIT-CLOSURE.md) | Audit findings and remediation |

### Operations

| Resource | Description |
|---|---|
| [Benchmarks](./my-app/docs/BENCHMARKS.md) | Database performance analysis |
| [Rate limiting](./my-app/docs/RATE-LIMITING.md) | Request protection and fallback behavior |
| [Monitoring](./my-app/docs/MONITORING.md) | Health checks and alerting |
| [Private storage](./my-app/docs/PRIVATE-STORAGE.md) | Certificate access controls |
| [Session cookies](./my-app/docs/SESSION-COOKIES.md) | Server-managed sessions |
| [Error handling](./my-app/docs/ERROR-HANDLING-ARCHITECTURE.md) | Error boundaries and application feedback |

## Current scope

### Implemented

- [x] Multi-organization account management
- [x] Role-based authorization
- [x] AI-assisted certificate extraction
- [x] Faculty approval workflows
- [x] Cryptographically signed credentials
- [x] Independent credential verification
- [x] Credential revocation
- [x] Permission-based recruiter access
- [x] Student privacy controls
- [x] Private document storage
- [x] PostgreSQL performance benchmarks

### Experimental

- [x] Selective credential disclosure
- [x] Signed revocation status lists
- [x] Merkle-based transparency log

Experimental modules require explicit configuration and are disabled
by default.

### Known limitations

- Fresh database initialization requires the original baseline schema.
- Credential extraction depends on an external AI provider.
- Automated field extraction requires human review.
- Offline revocation checks depend on available status information.
- Signing key rotation requires operator intervention.
- Database benchmarks do not establish end-to-end application capacity.

## Contributing

Contributions are welcome, particularly in database reproducibility,
credential interoperability, accessibility, testing, and documentation.

Before submitting an application change, run:

```bash
npm run typecheck
npm run lint
npm test
```

For security-sensitive changes, review the authorization model and
credential verification documentation.

Report vulnerabilities through the [security policy](./SECURITY.md).

## License

Distributed under the [MIT License](./LICENSE).

---

<div align="center">

Built by [Ujjwal Jain](https://github.com/Ujjwaljain16)

</div>
