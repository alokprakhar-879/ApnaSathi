# Apno Saath — Production Architecture

> **"When children are far away, trusted help should be close."**

## 1. High-Level System Architecture

Apno Saath is a serverless-first, globally deployable platform built on AWS (`ap-south-1` Mumbai primary for India Phase 1, parameterized for multi-region data residency under India's DPDP Act 2023 and GDPR).

```mermaid
flowchart TB
    subgraph Clients["Client, Family, Volunteer & Admin Surfaces"]
        Web["Web PWA + Admin (Next.js on Amplify Hosting)"]
        Mobile["Mobile Apps (React Native Expo: iOS & Android)"]
    end

    subgraph Edge["Edge & Security"]
        CF["Amazon CloudFront + AWS WAFv2"]
        Auth["Amazon Cognito User Pool\n(Google OIDC + Phone OTP Custom Auth)\nGroups: client, family, volunteer, admin"]
    end

    subgraph API["API & Real-Time Layer"]
        RestAPI["API Gateway REST (v1)\nOpenAPI Validated + Authorizer"]
        WsAPI["API Gateway WebSocket\nSub-2s Broadcast & Live Tracking"]
    end

    subgraph Compute["Serverless Compute & Orchestration"]
        Lambdas["AWS Lambda (Node.js 22 / TypeScript)\nBookings, Matching, Pricing, Payments, Admin, Privacy"]
        SFN["AWS Step Functions\nDispatch Escalation: 3km -> 5km -> 8km -> Escalate"]
        EB["Amazon EventBridge\nScheduled Booking Triggers, Reminders, Expiry"]
    end

    subgraph Data["Encrypted Data & Storage (AWS KMS)"]
        DDB["Amazon DynamoDB (Single Table + GSIs)\nGeohash Volunteer Lookup, Atomic Conditional Accept,\nBookings, Ratings, Audit Logs, WS Connections"]
        S3["Amazon S3 (KMS Encrypted)\nID Documents, Selfies, Receipts, Exports"]
        Secrets["AWS Secrets Manager\nGoogle Maps, Razorpay, Stripe, Exotel/Twilio Keys"]
    end

    subgraph External["External Services"]
        Google["Google Cloud Platform\nMaps SDK, Places, Geocoding, Routes API, OAuth 2.0"]
        Pay["Payments Abstraction\nRazorpay (India UPI/Cards) | Stripe (Global) | Cash"]
        Notify["Amazon SNS + SES + FCM\nPush, SMS, Email, Masked Voice Proxy"]
    end

    subgraph Obs["Observability & Audit"]
        CW["CloudWatch Logs, Metrics & Alarms"]
        XRay["AWS X-Ray Distributed Tracing"]
        CT["AWS CloudTrail"]
    end

    Clients --> CF --> Web
    Web --> Auth
    Mobile --> Auth
    Clients --> RestAPI
    Clients <--> WsAPI
    RestAPI --> Lambdas
    WsAPI --> Lambdas
    Lambdas --> DDB
    Lambdas --> S3
    Lambdas --> Secrets
    Lambdas --> SFN
    SFN --> Lambdas
    EB --> Lambdas
    Lambdas --> Google
    Lambdas --> Pay
    Lambdas --> Notify
    Lambdas --> CW
    Lambdas --> XRay
    DDB --> CT
```

## 2. Core Flows

### A. Rapido-Style Simultaneous Dispatch & Atomic First-Accept
1. **Booking Creation (`POST /v1/bookings`)**:
   - Validates input via Zod, verifies zone pricing & currency from DynamoDB config, calculates upfront price breakdown in **integer minor units** (paise/cents).
   - Geocodes pickup/destination using Google Geocoding API (if coordinates aren't already resolved from Places).
   - Writes `BOOKING#<id>` with `status = "SEARCHING"`, generates a 4-digit arrival OTP (stored hashed/encrypted for verification, shown to elder/family), and starts the **Step Functions Dispatch State Machine**.
2. **Wave 1 Broadcast (3 km radius)**:
   - Queries `GSI1` (`VOL_GEO#<country>#<geohash5>`) across the center geohash cell and its 8 neighbors to retrieve online, verified volunteers matching required service capabilities and language.
   - Calls **Google Routes API** (`computeRouteMatrix`) **only** on shortlisted top candidates (max 25) to compute accurate ETA/distance and control Google Maps API cost.
   - Simultaneously pushes the request card to **all** eligible volunteers via API Gateway WebSocket (`booking.offer`) and SNS/FCM push notification (< 2s SLA).
3. **Atomic First-Accept (`POST /v1/bookings/{id}/accept`)**:
   - Executes a DynamoDB `UpdateItem` with:
     `ConditionExpression: "#status = :searching AND attribute_not_exists(assignedVolunteerId)"`
   - Exactly **one** volunteer succeeds; concurrent contenders receive `409 Conflict` (`ALREADY_TAKEN`) and an immediate WebSocket `booking.taken` event dismisses their offer card.
4. **Escalation & Re-dispatch**:
   - If no volunteer accepts within `N` seconds (default 45s per wave), Step Functions widens the search radius (`3 km -> 5 km -> 8 km`) and re-broadcasts.
   - If all waves exhaust, Step Functions transitions the booking to `UNASSIGNED_ESCALATED`, creates an Admin unaccepted alert, and notifies the client and family with retry/reschedule options.
   - If an assigned volunteer cancels before arrival or fails SLA, the booking returns to `SEARCHING` and automatically re-dispatches.

### B. Safety, Privacy & DPDP Act 2023 / GDPR Compliance
- **Zero Emergency Misrepresentation**: Onboarding, booking screens, and volunteer guidance explicitly state Apno Saath is **not** an emergency service. A persistent "Emergency Numbers" bar offers tap-to-call local numbers (`112`, `108` in India; configurable per country) without "SOS" wording.
- **Masked Communication**: Phone numbers are never shared between elders/families and volunteers. Voice calls route through a masked-number proxy interface (Exotel / Twilio) and chat goes over authenticated WebSocket channels.
- **Health & Needs Minimisation**: Optional elder Health & Needs fields require explicit granular consent, are encrypted at rest via KMS, and only visit-relevant fields are projected to the assigned volunteer **after** booking acceptance.
- **Audit & Rights**: Every admin view of ID documents or elder health profiles writes an immutable `AUDIT#<timestamp>#<id>` record. Users can trigger `/v1/privacy/export` and `/v1/privacy/delete` at any time.

## 3. Environment & Deployment Topology

| Environment | AWS Account / Stage | Purpose | Deployment Trigger |
|---|---|---|---|
| `dev` | `apno-saath-dev` | Feature validation, fast iteration | Push to `develop` or manual |
| `staging` | `apno-saath-staging` | Pre-prod QA, Bihar seed data, load tests | Merge to `main` |
| `prod` | `apno-saath-prod` | Live production (`ap-south-1` + regional stacks) | Manual approval after `staging` smoke tests |
