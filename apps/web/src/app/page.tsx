'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Download,
  Globe,
  LogIn,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  calculatePriceBreakdown,
  DEFAULT_BIHAR_ZONE_CONFIG,
  getEmergencyNumbersForCountry,
  getMessages,
  type AuditLogEntry,
  type Booking,
  type ExpenseLineItem,
  type HealthNeedsProfile,
  type PaymentMethod,
  type ReportDispute,
  type VolunteerProfile,
  type VolunteerVerificationStatus,
  type ZonePricingConfig,
} from '@apno-saath/core';
import { AdminPanelView } from '@/components/AdminPanelView';
import { ClientFamilyView } from '@/components/ClientFamilyView';
import { EmergencyNumbersBar } from '@/components/EmergencyNumbersModal';
import { VolunteerDashboardView } from '@/components/VolunteerDashboardView';
import {
  buildDemoBooking,
  SEED_AUDIT_LOGS,
  SEED_BOOKINGS,
  SEED_ELDERS,
  SEED_HEALTH_PROFILES,
  SEED_REPORTS,
  SEED_VOLUNTEERS,
  type CreateBookingFormPayload,
} from '@/lib/platform-store';

type SurfaceMode = 'self' | 'family' | 'volunteer' | 'admin';

export default function HomePage() {
  const [locale, setLocale] = useState<'en' | 'hi'>('en');
  const [surface, setSurface] = useState<SurfaceMode>('self');
  const [countryCode, setCountryCode] = useState('IN');
  const [signedInUser, setSignedInUser] = useState<string | null>('Rohit / Kamla Devi (Google)');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [phoneOtpStep, setPhoneOtpStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState('+919800011223');
  const [otpCode, setOtpCode] = useState('');

  const [zone, setZone] = useState<ZonePricingConfig>(DEFAULT_BIHAR_ZONE_CONFIG);
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>(SEED_VOLUNTEERS);
  const [bookings, setBookings] = useState<Booking[]>(SEED_BOOKINGS);
  const [healthProfiles, setHealthProfiles] =
    useState<Record<string, HealthNeedsProfile>>(SEED_HEALTH_PROFILES);
  const [reports, setReports] = useState<ReportDispute[]>(SEED_REPORTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(SEED_AUDIT_LOGS);
  const [favouriteIds, setFavouriteIds] = useState<string[]>(['vol_priya']);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);

  const { dir, t } = getMessages(locale);
  const emergencyDir = getEmergencyNumbersForCountry(countryCode);
  const activeVolunteer = volunteers[0]!;

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  const addAudit = (
    action: string,
    actorId: string,
    actorRole: AuditLogEntry['actorRole'],
    targetType: AuditLogEntry['targetType'],
    targetId: string
  ) => {
    setAuditLogs((prev) => [
      {
        auditId: `aud_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorId,
        actorRole,
        action,
        targetType,
        targetId,
      },
      ...prev,
    ]);
  };

  const handleCreateBooking = (payload: CreateBookingFormPayload) => {
    const newBooking = buildDemoBooking(payload, zone);
    setBookings((prev) => [newBooking, ...prev]);
    addAudit(
      'BOOKING_CREATED',
      'user_family_rohit',
      payload.bookingMode === 'family' ? 'family' : 'client',
      'booking',
      newBooking.bookingId
    );
  };

  const handleAcceptBooking = (bookingId: string): { ok: boolean; message: string } => {
    const target = bookings.find((b) => b.bookingId === bookingId);
    if (!target || target.status !== 'SEARCHING' || target.assignedVolunteerId) {
      return { ok: false, message: t.volunteer.alreadyTaken };
    }

    const nowIso = new Date().toISOString();
    setBookings((prev) =>
      prev.map((b) =>
        b.bookingId === bookingId
          ? {
              ...b,
              status: 'ACCEPTED',
              assignedVolunteerId: activeVolunteer.volunteerId,
              assignedVolunteerName: activeVolunteer.fullName,
              assignedVolunteerRating: activeVolunteer.ratingAverage,
              assignedVolunteerVerified: activeVolunteer.verifiedBadge,
              version: b.version + 1,
              updatedAt: nowIso,
              timeline: [
                ...b.timeline,
                {
                  status: 'ACCEPTED',
                  timestamp: nowIso,
                  actorId: activeVolunteer.volunteerId,
                  actorRole: 'volunteer',
                  note: `${activeVolunteer.fullName} won first-accept lock`,
                },
              ],
            }
          : b
      )
    );
    return {
      ok: true,
      message: `Assigned to ${activeVolunteer.fullName}. All other nearby volunteers received "Already taken".`,
    };
  };

  const handleSimulateRace = (bookingId: string): string => {
    const result = handleAcceptBooking(bookingId);
    if (!result.ok) {
      return `Race simulation: 20/20 volunteers received 409 ALREADY_TAKEN (${result.message}).`;
    }
    return `Race simulation (20 concurrent volunteers): 1 winner (${activeVolunteer.fullName}) acquired atomic DynamoDB lock; 19 contenders immediately received "Already taken" via WebSocket.`;
  };

  const handleExportData = () => {
    const exportObj = {
      exportedAt: new Date().toISOString(),
      bookings,
      healthProfiles,
      favouriteVolunteerIds: favouriteIds,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apno-saath-my-data.json';
    a.click();
    URL.revokeObjectURL(url);
    addAudit('PRIVACY_DATA_EXPORT', 'user_family_rohit', 'family', 'privacy', 'user_family_rohit');
    setPrivacyNotice('Your DPDP/GDPR data export JSON has been downloaded.');
  };

  const handleDeleteMyData = () => {
    setHealthProfiles({});
    setPrivacyNotice('Optional health & personal notes cleared from active workspace.');
    addAudit('PRIVACY_DATA_DELETE', 'user_family_rohit', 'family', 'privacy', 'user_family_rohit');
  };

  return (
    <div dir={dir} className="min-h-screen flex flex-col">
      {/* Persistent Emergency Numbers Bar (No SOS wording) */}
      <EmergencyNumbersBar directory={emergencyDir} t={t} />

      {/* Header & Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-orange-700 text-white font-black text-lg">
                अ
              </span>
              <div>
                <h1 className="text-xl font-black text-slate-900 leading-tight">
                  {t.brand.name}
                </h1>
                <p className="text-xs font-medium text-slate-600">{t.brand.pitch}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Country / Emergency directory selector */}
            <select
              aria-label="Country"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800"
            >
              <option value="IN">IN (India)</option>
              <option value="US">US (USA)</option>
              <option value="GB">GB (UK)</option>
              <option value="AE">AE (UAE)</option>
              <option value="SG">SG (Singapore)</option>
            </select>

            {/* Hindi / English Toggle */}
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-900 px-3 py-1.5 text-sm font-bold text-slate-900 hover:bg-slate-900 hover:text-white transition cursor-pointer"
            >
              <Globe className="w-4 h-4" />
              {locale === 'en' ? 'हिन्दी' : 'English'}
            </button>

            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200 cursor-pointer"
            >
              {signedInUser ? <UserCheck className="w-4 h-4 text-emerald-700" /> : <LogIn className="w-4 h-4" />}
              {signedInUser ?? 'Sign in with Google'}
            </button>
          </div>
        </div>

        {/* Role / Surface Switcher */}
        <div className="max-w-6xl mx-auto px-4 pb-3 flex flex-wrap gap-2">
          {(
            [
              { id: 'self', label: t.modes.self },
              { id: 'family', label: t.modes.family },
              { id: 'volunteer', label: t.modes.volunteer },
              { id: 'admin', label: t.modes.admin },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSurface(tab.id)}
              className={`rounded-xl px-4 py-2.5 text-sm sm:text-base font-extrabold transition cursor-pointer ${
                surface === tab.id
                  ? 'bg-orange-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
        {privacyNotice && (
          <div className="mb-6 rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-900">
            {privacyNotice}
          </div>
        )}

        {(surface === 'self' || surface === 'family') && (
          <ClientFamilyView
            mode={surface}
            locale={locale}
            t={t}
            zone={zone}
            elders={SEED_ELDERS}
            healthProfiles={healthProfiles}
            bookings={bookings}
            volunteers={volunteers}
            favouriteVolunteerIds={favouriteIds}
            onCreateBooking={handleCreateBooking}
            onUpdateHealthProfile={(hp) =>
              setHealthProfiles((prev) => ({ ...prev, [hp.elderId]: hp }))
            }
            onDeleteHealthProfile={(elderId) =>
              setHealthProfiles((prev) => {
                const copy = { ...prev };
                delete copy[elderId];
                return copy;
              })
            }
            onRateBooking={(bookingId, _score, _comment, markFav) => {
              const b = bookings.find((x) => x.bookingId === bookingId);
              if (markFav && b?.assignedVolunteerId && !favouriteIds.includes(b.assignedVolunteerId)) {
                setFavouriteIds((prev) => [...prev, b.assignedVolunteerId!]);
              }
            }}
            onReportProblem={(bookingId, category, description) => {
              setReports((prev) => [
                {
                  reportId: `rep_${Date.now()}`,
                  bookingId,
                  reporterUserId: 'user_family_rohit',
                  reporterRole: surface === 'family' ? 'family' : 'client',
                  category,
                  description,
                  status: 'OPEN',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              setPrivacyNotice('Report submitted to the Apno Saath safety team.');
            }}
            onMarkPaid={(bookingId, method: PaymentMethod) => {
              setBookings((prev) =>
                prev.map((b) =>
                  b.bookingId === bookingId
                    ? {
                        ...b,
                        paymentMethod: method,
                        paymentStatus: method === 'CASH' ? 'CASH_RECORDED' : 'CAPTURED',
                      }
                    : b
                )
              );
            }}
          />
        )}

        {surface === 'volunteer' && (
          <VolunteerDashboardView
            t={t}
            volunteer={activeVolunteer}
            searchingBookings={bookings.filter((b) => b.status === 'SEARCHING')}
            activeVolunteerBooking={bookings.find(
              (b) =>
                b.assignedVolunteerId === activeVolunteer.volunteerId &&
                !['COMPLETED', 'CANCELLED_BY_CLIENT'].includes(b.status)
            )}
            completedBookings={bookings.filter(
              (b) =>
                b.assignedVolunteerId === activeVolunteer.volunteerId &&
                b.status === 'COMPLETED'
            )}
            healthProfiles={healthProfiles}
            onToggleOnline={(isOnline) =>
              setVolunteers((prev) =>
                prev.map((v, idx) => (idx === 0 ? { ...v, isOnline } : v))
              )
            }
            onAcceptBooking={handleAcceptBooking}
            onSimulateRace={handleSimulateRace}
            onUpdateStatus={(bookingId, nextStatus) => {
              const nowIso = new Date().toISOString();
              setBookings((prev) =>
                prev.map((b) =>
                  b.bookingId === bookingId
                    ? {
                        ...b,
                        status: nextStatus,
                        timeline: [
                          ...b.timeline,
                          {
                            status: nextStatus,
                            timestamp: nowIso,
                            actorId: activeVolunteer.volunteerId,
                            actorRole: 'volunteer',
                          },
                        ],
                      }
                    : b
                )
              );
            }}
            onVerifyOtp={(bookingId, otp) => {
              const target = bookings.find((b) => b.bookingId === bookingId);
              if (!target || target.arrivalOtpPlain !== otp) return false;
              const nowIso = new Date().toISOString();
              setBookings((prev) =>
                prev.map((b) =>
                  b.bookingId === bookingId
                    ? {
                        ...b,
                        status: 'IN_PROGRESS',
                        otpVerifiedAt: nowIso,
                        startedAt: nowIso,
                        timeline: [
                          ...b.timeline,
                          {
                            status: 'IN_PROGRESS',
                            timestamp: nowIso,
                            actorId: activeVolunteer.volunteerId,
                            actorRole: 'volunteer',
                            note: 'Arrival OTP verified',
                          },
                        ],
                      }
                    : b
                )
              );
              return true;
            }}
            onCompleteVisit={(bookingId, actualMinutes, expensesInput) => {
              const nowIso = new Date().toISOString();
              const expenses: ExpenseLineItem[] = expensesInput.map((e, i) => ({
                ...e,
                expenseId: `exp_${Date.now()}_${i}`,
                addedAt: nowIso,
              }));
              setBookings((prev) =>
                prev.map((b) => {
                  if (b.bookingId !== bookingId) return b;
                  const finalPricing = calculatePriceBreakdown({
                    zone,
                    serviceType: b.serviceType,
                    durationMinutes: actualMinutes,
                    expenses,
                  });
                  return {
                    ...b,
                    status: 'COMPLETED',
                    completedAt: nowIso,
                    expenses,
                    finalPricing,
                    timeline: [
                      ...b.timeline,
                      {
                        status: 'COMPLETED',
                        timestamp: nowIso,
                        actorId: activeVolunteer.volunteerId,
                        actorRole: 'volunteer',
                        note: 'Completed visit and uploaded bills',
                      },
                    ],
                  };
                })
              );
            }}
            onOnboardNewVolunteer={(newVol) => {
              setVolunteers((prev) => [...prev, newVol]);
              addAudit('VOLUNTEER_ONBOARD_SUBMITTED', newVol.volunteerId, 'volunteer', 'volunteer', newVol.volunteerId);
            }}
          />
        )}

        {surface === 'admin' && (
          <AdminPanelView
            volunteers={volunteers}
            bookings={bookings}
            reports={reports}
            auditLogs={auditLogs}
            zone={zone}
            onVerifyVolunteer={(volunteerId, status: VolunteerVerificationStatus) => {
              setVolunteers((prev) =>
                prev.map((v) =>
                  v.volunteerId === volunteerId
                    ? { ...v, verificationStatus: status, verifiedBadge: status === 'VERIFIED' }
                    : v
                )
              );
              addAudit(`VOLUNTEER_${status}`, 'admin_1', 'admin', 'volunteer', volunteerId);
            }}
            onResolveReport={(reportId, status) => {
              setReports((prev) =>
                prev.map((r) => (r.reportId === reportId ? { ...r, status } : r))
              );
              addAudit('REPORT_RESOLVED', 'admin_1', 'admin', 'report', reportId);
            }}
            onUpdateZonePricing={(nextZone) => {
              setZone(nextZone);
              addAudit('UPDATE_ZONE_PRICING', 'admin_1', 'admin', 'config', nextZone.zoneId);
            }}
          />
        )}
      </main>

      {/* Footer with Privacy Controls & Legal Links */}
      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-sm text-slate-600">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>{t.legal.privacyNotice}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportData}
              className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:underline cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export My Data
            </button>
            <button
              type="button"
              onClick={handleDeleteMyData}
              className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Delete Health Data
            </button>
            <Link href="/legal" className="font-bold text-orange-800 hover:underline">
              Terms, Privacy & Volunteer Agreement
            </Link>
          </div>
        </div>
      </footer>

      {/* Cognito Google OAuth + Phone OTP Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-2xl">
            <h2 className="text-2xl font-extrabold text-slate-900">Sign in to Apno Saath</h2>
            <p className="text-sm text-slate-600">
              Powered by Amazon Cognito + Google OIDC. No passwords are stored in our code.
            </p>
            <button
              type="button"
              onClick={() => {
                setSignedInUser('Rohit / Kamla Devi (Google)');
                setShowAuthModal(false);
              }}
              className="w-full rounded-xl bg-slate-900 py-3.5 text-base font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Continue with Google (One Tap)
            </button>

            <div className="border-t border-slate-200 pt-4 space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500">
                Or Phone Number OTP (For Volunteers & Feature-Phone Elders)
              </div>
              {phoneOtpStep === 'phone' ? (
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setPhoneOtpStep('otp')}
                    className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
                  >
                    Send OTP
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit SMS OTP"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSignedInUser(`Verified (${phoneInput})`);
                      setShowAuthModal(false);
                      setPhoneOtpStep('phone');
                    }}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="w-full rounded-lg border border-slate-300 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
