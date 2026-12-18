'use client';

import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Check,
  FileText,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import {
  formatMinorCurrency,
  type AuditLogEntry,
  type Booking,
  type ReportDispute,
  type VolunteerProfile,
  type VolunteerVerificationStatus,
  type ZonePricingConfig,
} from '@apno-saath/core';

interface Props {
  volunteers: VolunteerProfile[];
  bookings: Booking[];
  reports: ReportDispute[];
  auditLogs: AuditLogEntry[];
  zone: ZonePricingConfig;
  onVerifyVolunteer: (volunteerId: string, status: VolunteerVerificationStatus) => void;
  onResolveReport: (reportId: string, status: ReportDispute['status']) => void;
  onUpdateZonePricing: (nextZone: ZonePricingConfig) => void;
}

export function AdminPanelView({
  volunteers,
  bookings,
  reports,
  auditLogs,
  zone,
  onVerifyVolunteer,
  onResolveReport,
  onUpdateZonePricing,
}: Props) {
  const [commissionPct, setCommissionPct] = useState(zone.platformCommissionBps / 100);
  const [hospitalBaseRupees, setHospitalBaseRupees] = useState(
    zone.rules.hospital_accompany.baseAmountMinor / 100
  );
  const [errandBaseRupees, setErrandBaseRupees] = useState(
    zone.rules.errand_groceries.baseAmountMinor / 100
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const pendingVolunteers = volunteers.filter((v) => v.verificationStatus === 'PENDING');
  const completedCount = bookings.filter((b) => b.status === 'COMPLETED').length;
  const escalatedCount = bookings.filter((b) => b.status === 'UNASSIGNED_ESCALATED').length;
  const totalGmvMinor = bookings.reduce(
    (sum, b) => sum + (b.finalPricing ?? b.pricingEstimate).totalClientPayableMinor,
    0
  );

  return (
    <div className="space-y-6">
      {/* Analytics Overview */}
      <section className="grid gap-4 sm:grid-cols-4">
        {[
          { label: 'Total Requests', value: String(bookings.length), icon: Activity },
          { label: 'Completed Visits', value: String(completedCount), icon: BadgeCheck },
          { label: 'Unaccepted Alerts', value: String(escalatedCount), icon: AlertTriangle },
          {
            label: 'Total Volume',
            value: formatMinorCurrency(totalGmvMinor, zone.currency),
            icon: Shield,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm"
          >
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>{kpi.label}</span>
              <kpi.icon className="w-4 h-4 text-orange-700" />
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">{kpi.value}</div>
          </div>
        ))}
      </section>

      {/* Volunteer Verification Queue */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-xl font-extrabold text-slate-900">
          Volunteer Verification Queue ({pendingVolunteers.length} Pending)
        </h2>

        {pendingVolunteers.length === 0 ? (
          <p className="text-sm text-slate-600">All onboarded volunteers have been reviewed.</p>
        ) : (
          <div className="space-y-3">
            {pendingVolunteers.map((v) => (
              <div
                key={v.volunteerId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div>
                  <div className="font-bold text-slate-900">{v.fullName}</div>
                  <div className="text-xs text-slate-600">
                    ID: {v.govIdType?.toUpperCase()} (****{v.govIdLast4}) • Referral:{' '}
                    {v.localReferralName} ({v.localReferralPhone}) • Vehicle: {v.vehicle}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onVerifyVolunteer(v.volunteerId, 'VERIFIED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onVerifyVolunteer(v.volunteerId, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Active Volunteers Directory */}
        <div className="pt-2 border-t border-slate-100">
          <div className="text-xs font-bold uppercase text-slate-500 mb-2">
            All Zone Volunteers ({volunteers.length})
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {volunteers.map((v) => (
              <div
                key={v.volunteerId}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <span>
                  <strong>{v.fullName}</strong> ({v.verificationStatus})
                </span>
                {v.verificationStatus === 'VERIFIED' && (
                  <button
                    type="button"
                    onClick={() => onVerifyVolunteer(v.volunteerId, 'SUSPENDED')}
                    className="text-xs font-bold text-red-700 hover:underline cursor-pointer"
                  >
                    Suspend
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Zone Pricing & Commission Configuration */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-orange-700" />
          Zone Pricing & Commission ({zone.zoneId})
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-bold text-slate-700">
            Hospital Visit (2 hrs, ₹)
            <input
              type="number"
              value={hospitalBaseRupees}
              onChange={(e) => setHospitalBaseRupees(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <label className="text-sm font-bold text-slate-700">
            Errand / Medicine (₹)
            <input
              type="number"
              value={errandBaseRupees}
              onChange={(e) => setErrandBaseRupees(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <label className="text-sm font-bold text-slate-700">
            Platform Commission (%)
            <input
              type="number"
              min={0}
              max={30}
              value={commissionPct}
              onChange={(e) => setCommissionPct(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onUpdateZonePricing({
                ...zone,
                platformCommissionBps: Math.round(commissionPct * 100),
                rules: {
                  ...zone.rules,
                  hospital_accompany: {
                    ...zone.rules.hospital_accompany,
                    baseAmountMinor: Math.round(hospitalBaseRupees * 100),
                  },
                  errand_groceries: {
                    ...zone.rules.errand_groceries,
                    baseAmountMinor: Math.round(errandBaseRupees * 100),
                  },
                },
                updatedAt: new Date().toISOString(),
              });
              setSavedNotice(true);
              setTimeout(() => setSavedNotice(false), 2500);
            }}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Save Zone Pricing (Minor Units)
          </button>
          {savedNotice && <span className="text-sm font-bold text-emerald-700">Updated!</span>}
        </div>
      </section>

      {/* Reports & Audit Logs */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-3">
          <h3 className="text-lg font-extrabold text-slate-900">Reports & Disputes</h3>
          {reports.map((r) => (
            <div key={r.reportId} className="rounded-xl border border-slate-200 p-3 text-sm space-y-1">
              <div className="flex justify-between font-bold">
                <span>{r.category}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100">{r.status}</span>
              </div>
              <p className="text-slate-700">{r.description}</p>
              {r.status === 'OPEN' && (
                <button
                  type="button"
                  onClick={() => onResolveReport(r.reportId, 'RESOLVED')}
                  className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          ))}
        </section>

        <section className="rounded-2xl bg-white p-6 border border-slate-200 shadow-sm space-y-3">
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-700" /> Immutable Audit Log
          </h3>
          <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
            {auditLogs.map((a) => (
              <div key={a.auditId} className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                <div className="font-bold text-slate-900">
                  {a.action} ({a.targetType}: {a.targetId})
                </div>
                <div className="text-slate-500">
                  Actor: {a.actorId} [{a.actorRole}] • {a.timestamp}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
