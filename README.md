# Apno Saath: Trusted Local Help for Elders

> **"When children are far away, trusted help should be close."**

Apno Saath is an on-demand local companionship and elder-assistance platform connecting elders and their families worldwide with ID-verified nearby volunteers for planned doctor/hospital visits, medicine pickups, errands, companionship, and full-day help.

> **Important Non-Emergency Notice:** Apno Saath provides verified local volunteers for planned assistance and companionship. It is **not** an emergency or ambulance service. Persistent country-configurable Emergency Numbers (`112`, `108` in India) are provided as a tap-to-call convenience.

---

## Repository Structure

| Path | Description |
|---|---|
| [`packages/core`](packages/core) | Shared domain models, Zod schemas, geohash lookup, integer minor-unit pricing engine, DPDP/GDPR health projection, `en`/`hi` (RTL-ready) i18n |
| [`services/api`](services/api) | AWS Lambda REST router, WebSocket handler, Step Functions dispatch tasks, EventBridge scheduler, Cognito SMS OTP triggers, Google Maps & Razorpay/Stripe adapters |
| [`infra`](infra) | AWS CDK v2 TypeScript IaC for `dev`, `staging`, and `prod` (KMS, Cognito, DynamoDB, S3, API GW REST/WS, Step Functions, EventBridge, WAFv2, CloudWatch, CloudTrail) |
| [`apps/web`](apps/web) | Next.js responsive PWA: Elder/Client Mode (default), Family Mode, Volunteer Dashboard, Admin Panel, Legal & Privacy center |
| [`apps/mobile`](apps/mobile) | React Native (Expo) mobile app for Android & iOS sharing `@apno-saath/core` |
| [`docs`](docs) | Architecture diagrams, DynamoDB access patterns, OpenAPI 3.1 spec, Incident Runbook, Launch Checklist, User Research placeholder |
| [`tests/load`](tests/load) | Concurrent Rapido-style dispatch race & p95 latency load test |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20` (tested on Node `26.x`) and npm `>= 10`
- AWS CLI + CDK (`npx cdk`) for cloud deployments

### Install, Build, and Test Everything
```bash
npm install
npm run build
npm test
npm run cdk:synth
npm run loadtest
```

### Run the Web PWA Locally (with Bihar Staging Seed Data)
```bash
npm run dev:web
```
Open `http://localhost:3000` to explore:
- **Elder / Client Mode** ("I need help" — large fonts, high contrast, Hindi/English toggle)
- **Family Mode** ("Book for my parent" — multi-elder switcher, consent-gated Health & Needs profile)
- **Volunteer Dashboard** (Online toggle, Rapido-style incoming request card, **20-volunteer concurrent race simulator**, Arrival OTP, bill receipt upload, earnings)
- **Admin Panel** (Volunteer verification queue, zone pricing & commission configurator, reports, audit logs)

### Deploy the Web PWA on Vercel
1. Import this GitHub repository into Vercel.
2. Set the **Root Directory** to `apps/web` and enable **Include source files outside of the Root Directory** so the shared `packages/core` workspace is available during the build.
3. Use Node.js `22.x`. The Vercel configuration in `apps/web/vercel.json` installs dependencies from the monorepo root, builds the shared core package, then builds the Next.js app.
4. No environment variables are required for the demo deployment. Add production service configuration in Vercel when connecting live APIs or authentication.

---

## Google Cloud Console & Amazon Cognito Setup

### 1. Google Cloud Console
1. Create a Google Cloud project (`apno-saath-prod`).
2. Enable **Maps JavaScript API**, **Places API (New)**, **Geocoding API**, and **Routes API**.
3. Create two restricted API keys:
   - **Browser Key** (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`): Restrict by HTTP referrer (`https://app.apnosaath.example.com/*`).
   - **Server Key**: Store in AWS Secrets Manager (`apno-saath/<stage>/google-maps` under `apiKey`). Restrict by API to Places/Geocoding/Routes only.
4. Set daily Maps quota caps and Cloud Billing budget alerts (50%, 80%, 100%).
5. Create an **OAuth 2.0 Web Client** under *APIs & Services -> Credentials*:
   - Authorized redirect URI: `https://<cognito-domain>.auth.<region>.amazoncognito.com/oauth2/idpresponse`
   - Save the Client ID (`GOOGLE_OAUTH_CLIENT_ID`) and store `oauthClientSecret` in AWS Secrets Manager (`apno-saath/<stage>/google-maps`).

### 2. Amazon Cognito & Payments Secrets
1. Deploy the CDK stack for your target stage (`dev`, `staging`, or `prod`):
   ```bash
   npx --workspace=@apno-saath/infra cdk deploy ApnoSaath-staging -c stage=staging
   ```
2. Populate secrets in **AWS Secrets Manager** (never commit keys to Git):
   - `apno-saath/<stage>/google-maps` (`apiKey`, `oauthClientSecret`)
   - `apno-saath/<stage>/razorpay` (`keyId`, `keySecret`, `webhookSecret`)
   - `apno-saath/<stage>/stripe` (`secretKey`, `webhookSecret`)
   - `apno-saath/<stage>/voice-proxy` (Exotel / Twilio credentials)
3. Assign verified admins/volunteers to Cognito groups (`client`, `family`, `volunteer`, `admin`).

---

## Safety, Trust & Privacy (DPDP Act 2023 & GDPR)

- **Zero Password Storage**: Authentication uses Cognito + Google OIDC and optional passwordless SMS OTP triggers.
- **No Exposed Phone Numbers**: Calls use a masked voice proxy session; chat runs over authenticated WebSockets.
- **Consent-Gated Health Minimisation**: Elder Health & Needs fields are optional, encrypted at rest with AWS KMS, and projected to an assigned volunteer *only* during an active accepted visit for visit-relevant fields (`projectHealthForVolunteer`).
- **Right to Export & Erasure**: `/v1/privacy/export` and `/v1/privacy/delete` plus footer UI buttons allow immediate export or PII redaction.
- **Draft Legal Pages**: Terms of Service, Privacy Policy, and Volunteer Agreement are live at `/legal` (marked for formal legal review before launch).

---

## Documentation Index
- [Architecture & Sequence Flows](docs/ARCHITECTURE.md)
- [DynamoDB Single-Table Data Model](docs/DATA_MODEL.md)
- [OpenAPI 3.1 Specification](docs/openapi.yaml)
- [Incident Response Runbook](docs/RUNBOOK.md)
- [Phase 1 Launch Checklist](docs/LAUNCH_CHECKLIST.md)
- [User Research Quotes (Placeholder)](docs/USER_RESEARCH.md)
