'use client';

import { useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  Hospital,
  MapPin,
  MessageSquare,
  Phone,
  Pill,
  ShieldCheck,
  ShoppingBag,
  Star,
  UserCheck,
  Users,
  AlertTriangle,
} from 'lucide-react';
import {
  calculatePriceBreakdown,
  formatMinorCurrency,
  type Booking,
  type ElderProfile,
  type HealthNeedsProfile,
  type PaymentMethod,
  type ReasonForVisit,
  type ReportDispute,
  type ServiceType,
  type TranslationBundle,
  type VolunteerProfile,
  type ZonePricingConfig,
} from '@apno-saath/core';
import {
  BEGUSARAI_PRESET_PLACES,
  type CreateBookingFormPayload,
} from '@/lib/platform-store';

interface Props {
  mode: 'self' | 'family';
  locale: string;
  t: TranslationBundle;
  zone: ZonePricingConfig;
  elders: ElderProfile[];
  healthProfiles: Record<string, HealthNeedsProfile>;
  bookings: Booking[];
  volunteers: VolunteerProfile[];
  favouriteVolunteerIds: string[];
  onCreateBooking: (payload: CreateBookingFormPayload) => void;
  onUpdateHealthProfile: (profile: HealthNeedsProfile) => void;
  onDeleteHealthProfile: (elderId: string) => void;
  onRateBooking: (bookingId: string, score: number, comment: string, markFavourite: boolean) => void;
  onReportProblem: (
    bookingId: string,
    category: ReportDispute['category'],
    description: string
  ) => void;
  onMarkPaid: (bookingId: string, method: PaymentMethod) => void;
}

const SERVICE_ICONS: Record<ServiceType, typeof Hospital> = {
  hospital_accompany: Hospital,
  medicine_pickup: Pill,
  errand_groceries: ShoppingBag,
  companionship: Heart,
  full_day: Clock,
};

export function ClientFamilyView({
  mode,
  locale,
  t,
  zone,
  elders,
  healthProfiles,
  bookings,
  favouriteVolunteerIds,
  onCreateBooking,
  onUpdateHealthProfile,
  onDeleteHealthProfile,
  onRateBooking,
  onReportProblem,
  onMarkPaid,
}: Props) {
  const [selectedElderId, setSelectedElderId] = useState(elders[0]?.elderId ?? 'elder_kamla');
  const [serviceType, setServiceType] = useState<ServiceType>('hospital_accompany');
  const [reasonForVisit, setReasonForVisit] = useState<ReasonForVisit>('planned_checkup');
  const [pickupIdx, setPickupIdx] = useState(0);
  const [destIdx, setDestIdx] = useState(1);
  const [customPickup, setCustomPickup] = useState('');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('2026-12-19T10:00');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [notes, setNotes] = useState('');

  const [showHealthEditor, setShowHealthEditor] = useState(false);
  const [maskedCallMsg, setMaskedCallMsg] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [localChats, setLocalChats] = useState<{ sender: string; text: string; ts: string }[]>([
    { sender: 'System', text: 'In-app chat is encrypted and hides phone numbers.', ts: 'Now' },
  ]);
  const [reportModalBookingId, setReportModalBookingId] = useState<string | null>(null);
  const [reportCategory, setReportCategory] = useState<ReportDispute['category']>('safety_concern');
  const [reportDesc, setReportDesc] = useState('');
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingFav, setRatingFav] = useState(true);

  const selectedElder = elders.find((e) => e.elderId === selectedElderId) ?? elders[0];
  const currentHealth = healthProfiles[selectedElderId];

  const [healthDraft, setHealthDraft] = useState<HealthNeedsProfile>(
    currentHealth ?? {
      elderId: selectedElderId,
      ownerUserId: 'user_family_rohit',
      consentGranted: false,
      consentVersion: '2026-01',
      preferredLanguages: ['hi'],
      emergencyContacts: [],
      updatedAt: new Date().toISOString(),
    }
  );

  const pickupBase = BEGUSARAI_PRESET_PLACES[pickupIdx] ?? BEGUSARAI_PRESET_PLACES[0]!;
  const destBase = BEGUSARAI_PRESET_PLACES[destIdx] ?? BEGUSARAI_PRESET_PLACES[1]!;

  const estimate = calculatePriceBreakdown({
    zone,
    serviceType,
    durationMinutes,
  });

  const activeBooking = bookings.find(
    (b) => !['COMPLETED', 'CANCELLED_BY_CLIENT'].includes(b.status)
  );
  const latestCompleted = bookings.find((b) => b.status === 'COMPLETED');

  const handleConfirmBooking = () => {
    const pickup = customPickup.trim()
      ? { ...pickupBase, addressLine: customPickup.trim() }
      : pickupBase;

    onCreateBooking({
      bookingMode: mode,
      elderId: mode === 'family' ? selectedElderId : 'self_elder',
      elderName: mode === 'family' ? selectedElder?.fullName ?? 'Parent' : 'Self (Elder)',
      serviceType,
      reasonForVisit,
      isScheduled,
      scheduledFor: isScheduled ? new Date(scheduledDateTime).toISOString() : undefined,
      estimatedDurationMinutes: durationMinutes,
      pickup,
      destination:
        serviceType === 'hospital_accompany' || serviceType === 'errand_groceries'
          ? destBase
          : undefined,
      paymentMethod,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="space-y-8">
      {/* Family Elder Selector + Health Profile Toggle */}
      {mode === 'family' && (
        <section className="rounded-2xl bg-white p-6 shadow-sm border-2 border-orange-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-orange-100 p-3 text-orange-800">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {locale === 'hi' ? 'परिवार मोड — माता-पिता चुनें' : 'Family Mode — Book From Anywhere'}
                </h2>
                <p className="text-sm text-slate-600">
                  {locale === 'hi'
                    ? 'एक खाते से कई बुज़ुर्गों की सेवा बुक और ट्रैक करें'
                    : 'Manage multiple elders, track visits live, and pay online'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setHealthDraft(
                  currentHealth ?? {
                    elderId: selectedElderId,
                    ownerUserId: 'user_family_rohit',
                    consentGranted: false,
                    consentVersion: '2026-01',
                    preferredLanguages: ['hi'],
                    emergencyContacts: [],
                    updatedAt: new Date().toISOString(),
                  }
                );
                setShowHealthEditor(!showHealthEditor);
              }}
              className="rounded-xl border-2 border-slate-900 px-4 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-900 hover:text-white transition cursor-pointer"
            >
              {showHealthEditor ? 'Close Health & Needs' : 'Health & Needs Profile (Optional)'}
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {elders.map((elder) => {
              const selected = elder.elderId === selectedElderId;
              return (
                <button
                  key={elder.elderId}
                  type="button"
                  onClick={() => setSelectedElderId(elder.elderId)}
                  className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition cursor-pointer ${
                    selected
                      ? 'border-orange-600 bg-orange-50'
                      : 'border-slate-200 bg-white hover:border-slate-400'
                  }`}
                >
                  <div>
                    <div className="text-lg font-bold text-slate-900">{elder.fullName}</div>
                    <div className="text-sm text-slate-600">
                      Age {elder.age ?? '—'} • {elder.homeLocation?.addressLine}
                    </div>
                  </div>
                  {selected && <CheckCircle2 className="w-6 h-6 text-orange-700 shrink-0" />}
                </button>
              );
            })}
          </div>

          {showHealthEditor && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900">
                  Optional Health & Needs ({selectedElder?.fullName})
                </h3>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                  Shared ONLY after volunteer accepts • Relevant fields only
                </span>
              </div>

              <label className="flex items-start gap-3 rounded-lg bg-white p-3 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={healthDraft.consentGranted}
                  onChange={(e) =>
                    setHealthDraft({ ...healthDraft, consentGranted: e.target.checked })
                  }
                  className="mt-1 h-5 w-5 accent-orange-700"
                />
                <span className="text-sm text-slate-800">
                  <strong>Explicit Consent (DPDP Act 2023 & GDPR):</strong> Share only visit-relevant
                  mobility, language, allergies, and hospital preference with the assigned volunteer
                  during an active visit. Editable or deletable anytime.
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700">
                  Mobility Need
                  <select
                    value={healthDraft.mobilityNeed ?? 'none'}
                    onChange={(e) =>
                      setHealthDraft({
                        ...healthDraft,
                        mobilityNeed: e.target.value as HealthNeedsProfile['mobilityNeed'],
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="none">No mobility aid</option>
                    <option value="walking_stick">Walking stick</option>
                    <option value="walker">Walker</option>
                    <option value="wheelchair">Wheelchair needed</option>
                    <option value="assistance_stairs">Needs help on stairs</option>
                  </select>
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Preferred Doctor / Hospital
                  <input
                    type="text"
                    value={healthDraft.preferredDoctorOrHospital ?? ''}
                    onChange={(e) =>
                      setHealthDraft({ ...healthDraft, preferredDoctorOrHospital: e.target.value })
                    }
                    placeholder="e.g., Sadar Hospital OPD"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Allergies (optional)
                  <input
                    type="text"
                    value={healthDraft.allergies ?? ''}
                    onChange={(e) =>
                      setHealthDraft({ ...healthDraft, allergies: e.target.value })
                    }
                    placeholder="e.g., Penicillin"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Regular Medicines (optional)
                  <input
                    type="text"
                    value={healthDraft.regularMedicines ?? ''}
                    onChange={(e) =>
                      setHealthDraft({ ...healthDraft, regularMedicines: e.target.value })
                    }
                    placeholder="Kept private unless needed"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateHealthProfile({
                      ...healthDraft,
                      elderId: selectedElderId,
                      updatedAt: new Date().toISOString(),
                    });
                    setShowHealthEditor(false);
                  }}
                  className="rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-800 cursor-pointer"
                >
                  Save Health & Needs Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteHealthProfile(selectedElderId);
                    setShowHealthEditor(false);
                  }}
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-800 hover:bg-red-100 cursor-pointer"
                >
                  Delete Profile Immediately
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Active Visit Live Tracker */}
      {activeBooking && (
        <section className="rounded-2xl bg-white p-6 shadow-md border-2 border-emerald-600 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">
                <ShieldCheck className="w-4 h-4" />
                {t.status[activeBooking.status]}
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                {t.services[activeBooking.serviceType]} — {activeBooking.elderName}
              </h2>
              <p className="text-base text-slate-700">
                {activeBooking.pickup.addressLine}
                {activeBooking.destination ? ` -> ${activeBooking.destination.addressLine}` : ''}
              </p>
            </div>

            {activeBooking.arrivalOtpPlain && (
              <div className="rounded-2xl bg-orange-50 border-2 border-orange-500 px-5 py-3 text-center">
                <div className="text-xs font-bold uppercase tracking-wide text-orange-900">
                  {t.booking.otpLabel}
                </div>
                <div className="mt-1 text-3xl font-black tracking-[0.25em] text-slate-900">
                  {activeBooking.arrivalOtpPlain}
                </div>
              </div>
            )}
          </div>

          {activeBooking.status === 'SEARCHING' && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
              <div className="text-lg font-bold text-slate-900">{t.booking.searchingTitle}</div>
              <p className="text-sm text-slate-700 mt-1">
                {t.booking.searchingSubtitle} (Wave {activeBooking.searchWave} •{' '}
                {activeBooking.searchRadiusKm} km radius)
              </p>
              <p className="text-xs text-slate-600 mt-2">
                Tip: Switch to the <strong>Volunteer Dashboard</strong> tab above to accept this
                request in real time or simulate a multi-volunteer race!
              </p>
            </div>
          )}

          {activeBooking.assignedVolunteerName && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-xl font-bold text-white">
                    {activeBooking.assignedVolunteerName.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
                      {activeBooking.assignedVolunteerName}
                      <BadgeCheck className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div className="text-sm text-slate-700">
                      ID Verified • ★ {activeBooking.assignedVolunteerRating ?? 4.9} • ETA ~8 min
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMaskedCallMsg(
                        'Masked relay active: Dialing +91-80-4719-0112 (your real phone number stays hidden).'
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-base font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Phone className="w-5 h-5" />
                    {t.booking.maskedCall}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportModalBookingId(activeBooking.bookingId)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-900 hover:bg-red-100 cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    {t.booking.reportProblem}
                  </button>
                </div>
                {maskedCallMsg && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 rounded-lg p-2">
                    {maskedCallMsg}
                  </p>
                )}
              </div>

              {/* In-App Chat */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-2">
                  <MessageSquare className="w-4 h-4" />
                  {t.booking.openChat}
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1.5 text-sm mb-2">
                  {localChats.map((c, idx) => (
                    <div key={idx} className="rounded-lg bg-white px-3 py-1.5 border border-slate-200">
                      <span className="font-bold text-slate-900">{c.sender}: </span>
                      <span className="text-slate-700">{c.text}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Message volunteer safely..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!chatText.trim()) return;
                      setLocalChats([
                        ...localChats,
                        { sender: 'You', text: chatText.trim(), ts: 'Now' },
                      ]);
                      setChatText('');
                    }}
                    className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
                  >
                    Send
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 6-step Visit Timeline */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
            {(
              ['SEARCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'] as const
            ).map((step, i) => {
              const order = [
                'SEARCHING',
                'ACCEPTED',
                'ON_THE_WAY',
                'ARRIVED',
                'IN_PROGRESS',
                'COMPLETED',
              ];
              const activeIdx = order.indexOf(activeBooking.status);
              const reached = activeIdx >= i;
              return (
                <div
                  key={step}
                  className={`rounded-lg px-2.5 py-2 text-xs font-bold text-center border ${
                    reached
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {step.replaceAll('_', ' ')}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Simple High-Contrast Booking Wizard (Elder-First) */}
      <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {mode === 'self'
              ? locale === 'hi'
                ? 'आपको किस मदद की ज़रूरत है?'
                : 'What help do you need today?'
              : locale === 'hi'
                ? `${selectedElder?.fullName} के लिए सेवा चुनें`
                : `Book trusted help for ${selectedElder?.fullName ?? 'your parent'}`}
          </h2>
          <p className="mt-1 text-base text-slate-600">
            {locale === 'hi'
              ? 'कोई मासिक शुल्क नहीं — केवल बुकिंग के अनुसार भुगतान।'
              : 'No subscription — pay only per visit. Verified local volunteers nearby.'}
          </p>
        </div>

        {/* 1. Service Buttons (Large Elder-Friendly Tap Targets) */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(t.services) as ServiceType[]).map((svc) => {
            const Icon = SERVICE_ICONS[svc];
            const active = serviceType === svc;
            const rule = zone.rules[svc];
            return (
              <button
                key={svc}
                type="button"
                onClick={() => {
                  setServiceType(svc);
                  setDurationMinutes(rule.includedMinutes);
                }}
                className={`flex items-start gap-3.5 rounded-2xl border-2 p-5 text-left transition cursor-pointer ${
                  active
                    ? 'border-orange-700 bg-orange-50 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <div
                  className={`rounded-xl p-3 shrink-0 ${
                    active ? 'bg-orange-700 text-white' : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <Icon className="w-7 h-7" />
                </div>
                <div>
                  <div className="text-lg font-extrabold text-slate-900">{t.services[svc]}</div>
                  <div className="mt-1 text-base font-bold text-orange-800">
                    {formatMinorCurrency(rule.baseAmountMinor, zone.currency)}
                    <span className="text-sm font-medium text-slate-600">
                      {' '}
                      / {rule.includedMinutes >= 120 ? `${rule.includedMinutes / 60} hrs` : 'trip'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 2. Reason, Locations, Time */}
        <div className="grid gap-5 md:grid-cols-2">
          <label className="block text-base font-bold text-slate-900">
            <span className="flex items-center gap-2 mb-1.5">
              <MapPin className="w-5 h-5 text-orange-700" />
              {t.booking.pickupLabel}
            </span>
            <select
              value={pickupIdx}
              onChange={(e) => setPickupIdx(Number(e.target.value))}
              className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900"
            >
              {BEGUSARAI_PRESET_PLACES.map((p, idx) => (
                <option key={p.placeId} value={idx}>
                  {locale === 'hi' ? p.labelHi : p.addressLine}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={customPickup}
              onChange={(e) => setCustomPickup(e.target.value)}
              placeholder={
                locale === 'hi'
                  ? 'या घर का सटीक पता लिखें (Google Places)...'
                  : 'Or type exact house / village address (Places)...'
              }
              className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-base"
            />
          </label>

          <label className="block text-base font-bold text-slate-900">
            <span className="flex items-center gap-2 mb-1.5">
              <Hospital className="w-5 h-5 text-emerald-700" />
              {t.booking.destinationLabel}
            </span>
            <select
              value={destIdx}
              onChange={(e) => setDestIdx(Number(e.target.value))}
              className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900"
            >
              {BEGUSARAI_PRESET_PLACES.map((p, idx) => (
                <option key={p.placeId} value={idx}>
                  {locale === 'hi' ? p.labelHi : p.addressLine}
                </option>
              ))}
            </select>

            <label className="block mt-2 text-sm font-bold text-slate-700">
              Reason for visit (optional — improves matching)
              <select
                value={reasonForVisit}
                onChange={(e) => setReasonForVisit(e.target.value as ReasonForVisit)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-base font-medium"
              >
                {(Object.keys(t.reasons) as ReasonForVisit[]).map((r) => (
                  <option key={r} value={r}>
                    {t.reasons[r]}
                  </option>
                ))}
              </select>
            </label>
          </label>
        </div>

        {/* 3. When + Duration + Payment */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Calendar className="w-5 h-5 text-orange-700" />
              When?
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsScheduled(false)}
                className={`flex-1 rounded-lg py-2.5 text-sm font-bold cursor-pointer ${
                  !isScheduled
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-800'
                }`}
              >
                {t.booking.whenNow}
              </button>
              <button
                type="button"
                onClick={() => setIsScheduled(true)}
                className={`flex-1 rounded-lg py-2.5 text-sm font-bold cursor-pointer ${
                  isScheduled
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-800'
                }`}
              >
                {t.booking.whenLater}
              </button>
            </div>
            {isScheduled && (
              <input
                type="datetime-local"
                value={scheduledDateTime}
                onChange={(e) => setScheduledDateTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <label className="block text-base font-bold text-slate-900">
              Estimated Duration
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold"
              >
                <option value={60}>1 hour</option>
                <option value={120}>2 hours</option>
                <option value={180}>3 hours</option>
                <option value={240}>4 hours</option>
                <option value={480}>Full day (8 hours)</option>
              </select>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="text-base font-bold text-slate-900">Payment Method</div>
            <div className="grid grid-cols-3 gap-2">
              {(['UPI', 'CARD', 'CASH'] as const).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`rounded-lg py-2.5 text-sm font-bold cursor-pointer ${
                    paymentMethod === pm
                      ? 'bg-orange-700 text-white'
                      : 'bg-white border border-slate-300 text-slate-800'
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="block text-sm font-bold text-slate-700">
          Special note for volunteer (optional)
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Please call on arrival at the main gate; carrying prescription folder."
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base"
          />
        </label>

        {/* Upfront Price Breakdown + Big CTA */}
        <div className="rounded-2xl bg-slate-900 p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="text-sm font-semibold uppercase tracking-wider text-orange-300">
              {t.booking.estimateTitle} ({zone.zoneName})
            </div>
            <div className="text-3xl sm:text-4xl font-black">
              {formatMinorCurrency(estimate.totalClientPayableMinor, estimate.currency)}
            </div>
            <div className="text-sm text-slate-300">
              Base: {formatMinorCurrency(estimate.baseAmountMinor, estimate.currency)} • Extra hrs:{' '}
              {formatMinorCurrency(estimate.extraHoursAmountMinor, estimate.currency)} • Platform
              fee: {formatMinorCurrency(estimate.platformCommissionMinor, estimate.currency)} (
              {estimate.platformCommissionBps / 100}%)
            </div>
            <div className="text-xs text-slate-400">
              Medicines, groceries, or hospital bills are reimbursed separately at actual receipt cost.
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirmBooking}
            className="rounded-2xl bg-orange-600 px-8 py-5 text-xl font-black text-white shadow-lg hover:bg-orange-500 transition cursor-pointer shrink-0"
          >
            {t.booking.requestButton}
          </button>
        </div>
      </section>

      {/* Latest Completed Visit: Receipt, Rating, Favourite & Report */}
      {latestCompleted && (
        <section className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Digital Receipt & Family Summary
              </span>
              <h3 className="text-xl font-bold text-slate-900">
                {t.services[latestCompleted.serviceType]} • {latestCompleted.elderName}
              </h3>
              <p className="text-sm text-slate-600">
                Volunteer: {latestCompleted.assignedVolunteerName} • Payment:{' '}
                {latestCompleted.paymentMethod} ({latestCompleted.paymentStatus})
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-slate-900">
                {formatMinorCurrency(
                  (latestCompleted.finalPricing ?? latestCompleted.pricingEstimate)
                    .totalClientPayableMinor,
                  latestCompleted.pricingEstimate.currency
                )}
              </div>
              {latestCompleted.paymentStatus === 'PENDING' && (
                <button
                  type="button"
                  onClick={() =>
                    onMarkPaid(
                      latestCompleted.bookingId,
                      latestCompleted.paymentMethod ?? 'UPI'
                    )
                  }
                  className="mt-1 rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-bold text-white cursor-pointer"
                >
                  Pay / Confirm Receipt
                </button>
              )}
            </div>
          </div>

          {latestCompleted.expenses.length > 0 && (
            <div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1">
              <div className="font-bold text-slate-800">Actual Bills Added (with receipt):</div>
              {latestCompleted.expenses.map((ex) => (
                <div key={ex.expenseId} className="flex justify-between text-slate-700">
                  <span>{ex.description}</span>
                  <span className="font-semibold">
                    {formatMinorCurrency(ex.amountMinor, latestCompleted.pricingEstimate.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold text-slate-800">Rate Volunteer:</span>
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRatingScore(s)}
                  className="cursor-pointer"
                  aria-label={`Rate ${s} stars`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      s <= ratingScore ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={ratingFav}
                  onChange={(e) => setRatingFav(e.target.checked)}
                />
                Add to Favourite
              </label>
              <button
                type="button"
                onClick={() =>
                  onRateBooking(
                    latestCompleted.bookingId,
                    ratingScore,
                    'Kind and punctual support',
                    ratingFav
                  )
                }
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Submit Rating
              </button>
              {latestCompleted.assignedVolunteerId &&
                favouriteVolunteerIds.includes(latestCompleted.assignedVolunteerId) && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <UserCheck className="w-4 h-4" /> Favourited
                  </span>
                )}
            </div>

            <button
              type="button"
              onClick={() => setReportModalBookingId(latestCompleted.bookingId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-900 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {t.booking.reportProblem}
            </button>
          </div>
        </section>
      )}

      {/* Report a Problem Modal */}
      {reportModalBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <h3 className="text-xl font-bold text-slate-900">{t.booking.reportProblem}</h3>
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value as ReportDispute['category'])}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="safety_concern">Safety concern</option>
              <option value="no_show">Volunteer did not arrive / late</option>
              <option value="overcharge_or_cash_dispute">Billing or cash dispute</option>
              <option value="medical_advice_violation">Gave unsolicited medical advice</option>
              <option value="pin_password_request">Asked for PIN / OTP / password</option>
              <option value="other">Other issue</option>
            </select>
            <textarea
              rows={3}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Describe what happened so our safety team can review..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalBookingId(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onReportProblem(
                    reportModalBookingId,
                    reportCategory,
                    reportDesc || 'Reported from visit screen'
                  );
                  setReportDesc('');
                  setReportModalBookingId(null);
                }}
                className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
