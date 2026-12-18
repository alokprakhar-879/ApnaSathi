'use client';

import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckSquare,
  IndianRupee,
  MapPin,
  Navigation,
  Phone,
  Power,
  ShieldAlert,
  Timer,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  formatMinorCurrency,
  projectHealthForVolunteer,
  type Booking,
  type ExpenseLineItem,
  type HealthNeedsProfile,
  type ServiceType,
  type TranslationBundle,
  type VolunteerProfile,
} from '@apno-saath/core';

interface Props {
  t: TranslationBundle;
  volunteer: VolunteerProfile;
  searchingBookings: Booking[];
  activeVolunteerBooking?: Booking;
  completedBookings: Booking[];
  healthProfiles: Record<string, HealthNeedsProfile>;
  onToggleOnline: (isOnline: boolean) => void;
  onAcceptBooking: (bookingId: string) => { ok: boolean; message: string };
  onSimulateRace: (bookingId: string) => string;
  onUpdateStatus: (bookingId: string, status: 'ON_THE_WAY' | 'ARRIVED') => void;
  onVerifyOtp: (bookingId: string, otp: string) => boolean;
  onCompleteVisit: (
    bookingId: string,
    actualMinutes: number,
    expenses: Omit<ExpenseLineItem, 'expenseId' | 'addedAt'>[]
  ) => void;
  onOnboardNewVolunteer: (vol: VolunteerProfile) => void;
}

export function VolunteerDashboardView({
  t,
  volunteer,
  searchingBookings,
  activeVolunteerBooking,
  completedBookings,
  healthProfiles,
  onToggleOnline,
  onAcceptBooking,
  onSimulateRace,
  onUpdateStatus,
  onVerifyOtp,
  onCompleteVisit,
  onOnboardNewVolunteer,
}: Props) {
  const [countdown, setCountdown] = useState(45);
  const [raceBanner, setRaceBanner] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseRupees, setExpenseRupees] = useState('');
  const [expenses, setExpenses] = useState<Omit<ExpenseLineItem, 'expenseId' | 'addedAt'>[]>([]);
  const [actualMinutes, setActualMinutes] = useState(120);
  const [checklist, setChecklist] = useState([false, false, false]);
  const [showOnboard, setShowOnboard] = useState(false);

  // Onboarding form state
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('+919835012345');
  const [newReferral, setNewReferral] = useState('');
  const [newRefPhone, setNewRefPhone] = useState('+919431012345');
  const [newAge18, setNewAge18] = useState(true);
  const [newIdLast4, setNewIdLast4] = useState('4321');
  const [newVehicle, setNewVehicle] = useState<'none' | 'bicycle' | 'bike' | 'car'>('bike');

  useEffect(() => {
    if (searchingBookings.length === 0) return;
    setCountdown(45);
    const id = setInterval(() => {
      setCountdown((c) => (c > 1 ? c - 1 : 45));
    }, 1000);
    return () => clearInterval(id);
  }, [searchingBookings.length]);

  const totalEarningsMinor = completedBookings.reduce(
    (sum, b) => sum + (b.finalPricing ?? b.pricingEstimate).volunteerNetEarningMinor,
    0
  );
  const cashEarningsMinor = completedBookings
    .filter((b) => b.paymentMethod === 'CASH')
    .reduce((sum, b) => sum + (b.finalPricing ?? b.pricingEstimate).volunteerNetEarningMinor, 0);
  const onlineEarningsMinor = totalEarningsMinor - cashEarningsMinor;

  const sharedHealth = activeVolunteerBooking
    ? projectHealthForVolunteer({
        bookingStatus: activeVolunteerBooking.status,
        serviceType: activeVolunteerBooking.serviceType,
        elderName: activeVolunteerBooking.elderName,
        profile: healthProfiles[activeVolunteerBooking.elderId],
      })
    : null;

  return (
    <div className="space-y-6">
      {/* Top Volunteer Status Header */}
      <section className="rounded-2xl bg-slate-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-extrabold">{volunteer.fullName}</h2>
            {volunteer.verifiedBadge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold">
                <BadgeCheck className="w-4 h-4" /> Verified Volunteer
              </span>
            )}
          </div>
          <p className="text-sm text-slate-300">
            Zone: {volunteer.zoneId} • ★ {volunteer.ratingAverage} ({volunteer.completedVisits} visits) •
            Response rate {volunteer.responseRatePercent}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowOnboard(!showOnboard)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            New Volunteer Onboarding
          </button>

          <button
            type="button"
            onClick={() => onToggleOnline(!volunteer.isOnline)}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-base font-extrabold transition cursor-pointer ${
              volunteer.isOnline
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
            }`}
          >
            <Power className="w-5 h-5" />
            {volunteer.isOnline ? 'Online (GPS Active)' : t.volunteer.goOnline}
          </button>
        </div>
      </section>

      {raceBanner && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm font-bold text-amber-950">
          {raceBanner}
        </div>
      )}

      {/* Volunteer Onboarding Form */}
      {showOnboard && (
        <section className="rounded-2xl bg-white p-6 border-2 border-orange-300 shadow-sm space-y-4">
          <h3 className="text-xl font-bold text-slate-900">
            Volunteer Onboarding (Submits to Admin Verification Queue)
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full Name (e.g., Vivek Jha)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone (+91...)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newReferral}
              onChange={(e) => setNewReferral(e.target.value)}
              placeholder="Local Referral Name (Teacher / Doctor / Mukhiya)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newRefPhone}
              onChange={(e) => setNewRefPhone(e.target.value)}
              placeholder="Referral Phone (+91...)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newIdLast4}
              onChange={(e) => setNewIdLast4(e.target.value)}
              placeholder="Gov ID Last 4 digits (e.g., 4321)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <select
              value={newVehicle}
              onChange={(e) => setNewVehicle(e.target.value as typeof newVehicle)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="none">No vehicle (Walking / Public)</option>
              <option value="bicycle">Bicycle</option>
              <option value="bike">Two-wheeler (Bike/Scooter)</option>
              <option value="car">Car</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={newAge18}
              onChange={(e) => setNewAge18(e.target.checked)}
            />
            I confirm I am 18+ years old and agree to upload Government ID + live selfie.
          </label>
          <button
            type="button"
            disabled={!newAge18 || !newName.trim()}
            onClick={() => {
              onOnboardNewVolunteer({
                ...volunteer,
                volunteerId: `vol_${Date.now()}`,
                userId: `vol_${Date.now()}`,
                fullName: newName.trim(),
                phoneE164: newPhone,
                govIdType: 'aadhaar_masked',
                govIdLast4: newIdLast4,
                govIdS3Key: 'uploads/new-gov-id.jpg',
                selfieS3Key: 'uploads/new-selfie.jpg',
                localReferralName: newReferral || 'Local College Faculty',
                localReferralPhone: newRefPhone,
                vehicle: newVehicle,
                verificationStatus: 'PENDING',
                verifiedBadge: false,
                isOnline: false,
                completedVisits: 0,
                ratingCount: 0,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
              setShowOnboard(false);
              setNewName('');
              setRaceBanner('Submitted new volunteer to Admin Verification Queue.');
            }}
            className="rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            Submit for Verification
          </button>
        </section>
      )}

      {/* Rapido-Style Incoming Broadcast Cards */}
      {volunteer.isOnline && searchingBookings.length > 0 && (
        <section className="space-y-4">
          <h3 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Zap className="w-6 h-6 text-orange-600" />
            {t.volunteer.incomingRequest} ({searchingBookings.length})
          </h3>

          {searchingBookings.map((b) => (
            <div
              key={b.bookingId}
              className="rounded-2xl border-4 border-orange-500 bg-white p-6 shadow-xl space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold uppercase text-orange-900">
                    {t.services[b.serviceType]} • {b.searchRadiusKm} km Wave
                  </span>
                  <h4 className="mt-2 text-2xl font-black text-slate-900">
                    Pickup: {b.pickup.addressLine}
                  </h4>
                  {b.destination && (
                    <p className="text-base font-medium text-slate-700">
                      Destination: {b.destination.addressLine}
                    </p>
                  )}
                  <p className="text-sm text-slate-600 mt-1">
                    Estimated ~1.4 km away • {b.estimatedDurationMinutes} mins • {b.paymentMethod}
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-xs font-bold uppercase text-slate-500">Est. Earning</div>
                  <div className="text-3xl font-black text-emerald-700">
                    {formatMinorCurrency(
                      b.pricingEstimate.volunteerNetEarningMinor,
                      b.pricingEstimate.currency
                    )}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                    <Timer className="w-3.5 h-3.5 text-orange-600" /> {countdown}s left
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const res = onAcceptBooking(b.bookingId);
                    setRaceBanner(res.message);
                  }}
                  className="flex-1 rounded-xl bg-emerald-700 py-4 px-6 text-lg font-black text-white hover:bg-emerald-600 transition cursor-pointer"
                >
                  {t.volunteer.acceptJob} (First-Accept Wins)
                </button>
                <button
                  type="button"
                  onClick={() => setRaceBanner(onSimulateRace(b.bookingId))}
                  className="rounded-xl border-2 border-slate-900 px-4 py-4 text-sm font-bold text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  Simulate 20-Volunteer Race
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Active Visit Screen */}
      {activeVolunteerBooking && (
        <section className="rounded-2xl bg-white border-2 border-emerald-700 p-6 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                ACTIVE VISIT • {activeVolunteerBooking.status}
              </span>
              <h3 className="mt-2 text-2xl font-extrabold text-slate-900">
                Assisting {activeVolunteerBooking.elderName}
              </h3>
              <p className="text-sm text-slate-700">
                <MapPin className="inline w-4 h-4 mr-1 text-orange-700" />
                {activeVolunteerBooking.pickup.addressLine}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeVolunteerBooking.pickup.lat},${activeVolunteerBooking.pickup.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white"
              >
                <Navigation className="w-4 h-4" /> Navigate (Google Maps)
              </a>
              <button
                type="button"
                onClick={() =>
                  setRaceBanner(
                    'Masked Call Connected via Exotel Relay (+91-80-4719-0112). Client phone remains hidden.'
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Phone className="w-4 h-4" /> Call Client (Masked)
              </button>
            </div>
          </div>

          {sharedHealth && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-sm space-y-1">
              <div className="font-bold text-blue-950">
                Visit-Relevant Care Notes (Consent Granted):
              </div>
              <div className="text-blue-900">
                Mobility: <strong>{sharedHealth.mobilityNeed ?? 'none'}</strong> • Languages:{' '}
                {sharedHealth.preferredLanguages.join(', ')}
                {sharedHealth.allergies ? ` • Allergies: ${sharedHealth.allergies}` : ''}
                {sharedHealth.preferredDoctorOrHospital
                  ? ` • Hospital: ${sharedHealth.preferredDoctorOrHospital}`
                  : ''}
              </div>
            </div>
          )}

          {/* Status progression */}
          {activeVolunteerBooking.status === 'ACCEPTED' && (
            <button
              type="button"
              onClick={() => onUpdateStatus(activeVolunteerBooking.bookingId, 'ON_THE_WAY')}
              className="rounded-xl bg-orange-700 px-5 py-3 text-base font-bold text-white cursor-pointer"
            >
              Mark "On the Way"
            </button>
          )}
          {activeVolunteerBooking.status === 'ON_THE_WAY' && (
            <button
              type="button"
              onClick={() => onUpdateStatus(activeVolunteerBooking.bookingId, 'ARRIVED')}
              className="rounded-xl bg-orange-700 px-5 py-3 text-base font-bold text-white cursor-pointer"
            >
              Mark "Arrived at Door"
            </button>
          )}

          {/* OTP Entry */}
          {(activeVolunteerBooking.status === 'ACCEPTED' ||
            activeVolunteerBooking.status === 'ON_THE_WAY' ||
            activeVolunteerBooking.status === 'ARRIVED') && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
              <div className="text-sm font-bold text-slate-900">
                {t.volunteer.enterOtp}{' '}
                <span className="text-xs font-normal text-slate-500">
                  (Demo hint: {activeVolunteerBooking.arrivalOtpPlain})
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="4-digit OTP"
                  className="w-40 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-lg font-bold tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => {
                    const ok = onVerifyOtp(activeVolunteerBooking.bookingId, otpInput.trim());
                    if (!ok) setOtpError('OTP does not match. Ask the elder/family again.');
                    else setOtpError(null);
                  }}
                  className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  Verify & Start Visit
                </button>
              </div>
              {otpError && <p className="text-xs font-bold text-red-700">{otpError}</p>}
            </div>
          )}

          {/* In Progress Checklist + Complete & Bills */}
          {activeVolunteerBooking.status === 'IN_PROGRESS' && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="space-y-2">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4 text-emerald-700" /> Visit Care Checklist
                </div>
                {[
                  'Greeted elder respectfully & confirmed destination/errand',
                  'Collected prescription / shopping list (no medical advice given)',
                  'Uploading original receipt photo for any purchases',
                ].map((label, idx) => (
                  <label key={idx} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={checklist[idx]}
                      onChange={(e) => {
                        const next = [...checklist];
                        next[idx] = e.target.checked;
                        setChecklist(next);
                      }}
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="rounded-xl bg-slate-50 p-4 space-y-3">
                <div className="text-sm font-bold text-slate-900">
                  Add Actual Medicine / Grocery / Transport Bills (with receipt)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={expenseDesc}
                    onChange={(e) => setExpenseDesc(e.target.value)}
                    placeholder="Item (e.g., Sadar Pharmacy receipt)"
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    value={expenseRupees}
                    onChange={(e) => setExpenseRupees(e.target.value)}
                    placeholder="Amount (₹)"
                    className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.round(Number(expenseRupees) * 100);
                      if (!expenseDesc.trim() || !Number.isFinite(amt) || amt <= 0) return;
                      setExpenses([
                        ...expenses,
                        {
                          category: 'medicine',
                          description: expenseDesc.trim(),
                          amountMinor: amt,
                          receiptS3Key: `receipt_${Date.now()}.jpg`,
                        },
                      ]);
                      setExpenseDesc('');
                      setExpenseRupees('');
                    }}
                    className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white cursor-pointer"
                  >
                    + Add Receipt
                  </button>
                </div>
                {expenses.map((ex, i) => (
                  <div key={i} className="text-xs font-medium text-slate-700">
                    • {ex.description}: {formatMinorCurrency(ex.amountMinor, 'INR')} (receipt attached)
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="text-sm font-semibold text-slate-800">
                    Actual Duration (mins):{' '}
                    <input
                      type="number"
                      value={actualMinutes}
                      onChange={(e) => setActualMinutes(Number(e.target.value))}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onCompleteVisit(activeVolunteerBooking.bookingId, actualMinutes, expenses);
                      setExpenses([]);
                      setOtpInput('');
                    }}
                    className="rounded-xl bg-emerald-700 px-6 py-3 text-base font-extrabold text-white cursor-pointer"
                  >
                    {t.volunteer.completeVisit}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Earnings & Care Guidelines */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-3">
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-emerald-700" />
            Earnings & Payout Summary
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3">
              <div className="text-xs text-slate-600">Total Earned</div>
              <div className="text-xl font-black text-emerald-800">
                {formatMinorCurrency(totalEarningsMinor, 'INR')}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-600">Online (UPI)</div>
              <div className="text-xl font-black text-slate-900">
                {formatMinorCurrency(onlineEarningsMinor, 'INR')}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-600">Cash Collected</div>
              <div className="text-xl font-black text-slate-900">
                {formatMinorCurrency(cashEarningsMinor, 'INR')}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-2">
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-orange-700" />
            {t.volunteer.guidanceTitle}
          </h3>
          <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
            {t.volunteer.guidanceRules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
