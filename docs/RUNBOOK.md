# Apno Saath — Incident Response Runbook

## Severity Levels
- **SEV-1 (Critical)**: API 5xx > 2%, Dispatch Step Functions failing, Payment webhook outage, or Active Visit safety incident. Response SLA: **< 10 min**.
- **SEV-2 (High)**: Unaccepted request spike in a live zone, WebSocket broadcast latency > 3s, or Google Maps quota warning. Response SLA: **< 30 min**.

## Playbook 1: Active Safety Incident Reported During Visit
1. Open **Admin Panel -> Reports & Disputes** (`GET /v1/admin/reports`) and inspect the booking's live status and assigned volunteer.
2. **Never advise medical treatment**: If medical emergency is reported, confirm caller has dialed local emergency numbers (`112` / `108` in India).
3. Contact family emergency contact and local referral listed on the volunteer profile.
4. Immediately suspend the volunteer if misconduct is suspected: `POST /v1/admin/volunteers/{id}/verify` with `{ "status": "SUSPENDED" }` (auto-logged to `AUDIT#`).
5. Preserve CloudTrail + DynamoDB audit records; document timeline in incident log.

## Playbook 2: Dispatch Escalation Spike (`apno-saath-<stage>-dispatch-sfn-failed` or Unaccepted Alerts)
1. Check CloudWatch Dashboard `apno-saath-<stage>-ops` -> Step Functions & REST Latency.
2. Inspect `GET /v1/admin/bookings/live` for `UNASSIGNED_ESCALATED` bookings.
3. Verify online verified volunteer density in the zone (`GSI1`: `VOL_GEO#IN#<geohash5>`).
4. If Google Routes API is returning `429` / quota errors, check AWS Secrets Manager rotation & GCP Billing alerts; the backend automatically degrades gracefully to Haversine ETA fallback so dispatch does not halt.

## Playbook 3: Payment Webhook / Gateway Failure (Razorpay or Stripe)
1. Check Lambda logs for `/v1/webhooks/razorpay` or `/v1/webhooks/stripe` (`INVALID_WEBHOOK_SIGNATURE` vs `502`).
2. Verify webhook secret in Secrets Manager matches Razorpay/Stripe dashboard.
3. Enable fallback instruction to clients to select **Cash to Volunteer** (`CASH_RECORDED`) so elder visits are never blocked.

## Playbook 4: Security / PII Exposure Concern
1. Revoke compromised Cognito user sessions (`aws cognito-idp admin-user-global-sign-out`).
2. Rotate affected API key in AWS Secrets Manager and Google Cloud Console.
3. Query `GET /v1/admin/audit-logs` and AWS CloudTrail for actor access history under DPDP Act 2023 breach notification timelines.
