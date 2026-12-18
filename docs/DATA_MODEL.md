# Apno Saath — DynamoDB Single-Table Data Model

All primary operational entities live in a single Amazon DynamoDB table (`ApnoSaathMainTable`) with KMS CMK encryption, Point-in-Time Recovery (PITR), DynamoDB Streams, and TTL enabled on ephemeral items.

## Key Design & Global Secondary Indexes

- **Primary Key**: `PK` (String), `SK` (String)
- **GSI1 (`GSI1PK`, `GSI1SK`)**: Geohash volunteer lookup, zone configs, and role-based queues
- **GSI2 (`GSI2PK`, `GSI2SK`)**: User/Family/Volunteer booking history & status time-series
- **GSI3 (`GSI3PK`, `GSI3SK`)**: Country/Region & status operational queries (Admin live map, unaccepted alerts, audit logs)

## Entity Access Patterns

| Entity | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK | GSI3PK / GSI3SK |
|---|---|---|---|---|---|
| **User Profile** | `USER#<userId>` | `PROFILE` | `PHONE#<e164>` / `USER#<userId>` | — | `ROLE#<role>` / `CREATED#<iso>` |
| **Elder Profile (Family-managed)** | `FAMILY#<familyUserId>` | `ELDER#<elderId>` | `ELDER#<elderId>` / `PROFILE` | — | — |
| **Health & Needs (Consent-gated)** | `ELDER#<elderId>` | `HEALTH_PROFILE` | — | — | — |
| **Volunteer Profile** | `VOLUNTEER#<volId>` | `PROFILE` | `VOL_GEO#<country>#<gh5>` / `ONLINE#<0\|1>#<volId>` | `VOL_STATUS#<verificationStatus>` / `UPDATED#<iso>` | `COUNTRY#<cc>#VOL` / `RATING#<score>` |
| **Volunteer Verification Doc** | `VOLUNTEER#<volId>` | `DOC#<docType>` | — | — | `VERIFY_QUEUE#<status>` / `CREATED#<iso>` |
| **Booking** | `BOOKING#<bookingId>` | `META` | `ZONE#<zoneId>#STATUS#<status>` / `CREATED#<iso>` | `CLIENT#<clientUserId>` / `BOOKING#<iso>#<id>` | `COUNTRY#<cc>#STATUS#<status>` / `CREATED#<iso>` |
| **Booking Volunteer Index** | `BOOKING#<bookingId>` | `ASSIGNMENT` | — | `VOL#<volId>` / `BOOKING#<iso>#<id>` | — |
| **Booking Timeline Event** | `BOOKING#<bookingId>` | `EVENT#<iso>#<seq>` | — | — | — |
| **Booking Chat Message** | `BOOKING#<bookingId>` | `CHAT#<iso>#<msgId>` | — | — | — |
| **Rating & Feedback** | `BOOKING#<bookingId>` | `RATING` | `VOL_RATING#<volId>` / `<iso>#<bookingId>` | — | — |
| **Favourite Volunteer** | `CLIENT#<clientUserId>` | `FAV#<volId>` | — | — | — |
| **Payment & Receipt** | `BOOKING#<bookingId>` | `PAYMENT#<payId>` | `PAY_STATUS#<status>` / `<iso>` | `CLIENT_PAY#<clientId>` / `<iso>` | `VOL_EARN#<volId>` / `<iso>` |
| **Report / Dispute** | `REPORT#<reportId>` | `META` | `BOOKING#<bookingId>` / `REPORT#<reportId>` | — | `REPORT_STATUS#<status>` / `<iso>` |
| **Country / Zone / Pricing Config** | `CONFIG#COUNTRY#<cc>` | `ZONE#<zoneId>` | `CONFIG#ALL` / `<cc>#<zoneId>` | — | — |
| **WebSocket Connection** | `WS#<connectionId>` | `META` | `WS_USER#<userId>` / `WS#<connectionId>` | `WS_VOL#<country>#<gh5>` / `<connectionId>` | TTL (`ttlEpoch`) |
| **Immutable Audit Log** | `AUDIT#<yyyy-mm>` | `<iso>#<auditId>` | `AUDIT_ACTOR#<actorId>` / `<iso>` | `AUDIT_TARGET#<targetId>` / `<iso>` | — |
| **Consent Record** | `USER#<userId>` | `CONSENT#<purpose>#<iso>` | — | — | — |

## Critical Consistency & Race-Condition Guarantees

1. **Atomic First-Accept**:
   ```text
   UpdateItem on PK = BOOKING#<id>, SK = META
   ConditionExpression: #status = :searching AND attribute_not_exists(assignedVolunteerId)
   UpdateExpression: SET #status = :accepted, assignedVolunteerId = :volId, acceptedAt = :now, version = version + :one
   ```
   Guarantees at most one volunteer wins even under 1,000+ concurrent accepts.

2. **Duplicate Volunteer / Idempotent Booking**:
   - Booking creation uses `idempotencyKey` (`PK = IDEM#<clientId>#<key>`) with `attribute_not_exists(PK)` and 24-hour TTL.
   - Volunteer onboarding checks `GSI1PK = PHONE#<e164>` and `govIdHash` uniqueness index (`PK = GOVID#<sha256>`) to prevent duplicate accounts.

3. **Geohash Candidate Lookup**:
   - Precision-5 geohash cells (~4.9 km × 4.9 km) cover 3 km wave via center cell + 8 adjacent cells (9 parallel DynamoDB `Query` calls on `GSI1` with `begins_with(GSI1SK, "ONLINE#1#")`), then filtered by exact Haversine distance before calling Google Routes API on up to 25 shortlisted volunteers.
