'use client';

import { useState } from 'react';
import { PhoneCall, AlertCircle, X } from 'lucide-react';
import type { CountryEmergencyDirectory, TranslationBundle } from '@apno-saath/core';

interface Props {
  directory: CountryEmergencyDirectory;
  t: TranslationBundle;
}

export function EmergencyNumbersBar({ directory, t }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 text-slate-800">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">{t.emergency.disclaimer}</span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            {t.emergency.buttonLabel} ({directory.numbers.slice(0, 2).map((n) => n.number).join(' / ')})
          </button>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="emergency-modal-title" className="text-2xl font-bold text-slate-900">
                  {t.emergency.title} — {directory.countryName}
                </h2>
                <p className="mt-1 text-sm text-slate-700">{t.emergency.disclaimer}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close emergency numbers"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              {directory.numbers.map((item) => (
                <a
                  key={item.number}
                  href={`tel:${item.number}`}
                  className="flex items-center justify-between rounded-xl border-2 border-slate-200 bg-slate-50 p-4 hover:border-orange-500 hover:bg-orange-50 transition"
                >
                  <div>
                    <div className="text-base font-bold text-slate-900">{item.label}</div>
                    <div className="text-xs uppercase tracking-wide text-slate-600">
                      {t.emergency.tapToCall}
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-900 px-4 py-2 text-xl font-extrabold text-white">
                    {item.number}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
