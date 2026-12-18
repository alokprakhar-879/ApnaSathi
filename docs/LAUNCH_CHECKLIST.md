# Apno Saath — Production Launch Checklist (Phase 1: Bihar Town MVP)

## Security, Privacy & Legal
- [ ] Counsel sign-off obtained on **Terms of Service**, **Privacy Policy (DPDP Act 2023 & GDPR)**, **Volunteer Agreement**, and Insurance/Liability policy.
- [ ] Non-emergency disclaimer verified on onboarding, booking flow, and Emergency Numbers modal (zero "SOS" wording).
- [ ] AWS KMS key rotation enabled; Secrets Manager populated for Google Maps, Razorpay, and Masked Voice Proxy.
- [ ] Google Maps API keys restricted (HTTP referrer for browser key; IP/server restriction + daily budget alerts for server key).
- [ ] AWS WAFv2 rate limits and Cognito Google OIDC redirect URLs verified for `prod` domain.

## Operations & Bihar Field Readiness
- [ ] Minimum **15 verified volunteers** onboarded and approved in Begusarai zone (`IN-BIHAR-BEGUSARAI`) across morning and evening shifts.
- [ ] All volunteers completed in-person/video orientation on dignity, mobility safety, zero medical advice, and prescription-only medicine pickup.
- [ ] Local hospital helpdesk number (`06243-222200`) and `112` / `108` tested with tap-to-call on Android & iOS.
- [ ] Staging seed & load test (`npm run loadtest`) passed with 0 duplicate accepts and p95 < 500 ms.
- [ ] CloudWatch Alarms wired to on-call PagerDuty / SNS email+SMS topic.
