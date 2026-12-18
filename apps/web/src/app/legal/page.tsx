import Link from 'next/link';

export default function LegalPage() {
  return (
    <div className="min-h-screen bg-[#FFFBF5] px-4 py-10">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 space-y-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-3xl font-black text-slate-900">
              Apno Saath — Safety, Legal & Privacy Policies
            </h1>
            <p className="mt-1 text-sm font-semibold text-amber-800 bg-amber-50 inline-block px-3 py-1 rounded-lg border border-amber-200">
              DRAFT FOR LEGAL REVIEW — Must be counsel-approved prior to public commercial launch.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white"
          >
            Back to App
          </Link>
        </div>

        <section className="space-y-2">
          <h2 className="text-2xl font-bold text-slate-900">1. Terms of Service (Draft)</h2>
          <p className="text-slate-700 leading-relaxed">
            Apno Saath is a technology platform connecting elders and families with independent,
            ID-verified local volunteers for planned companionship, hospital accompaniment, and
            everyday errands. <strong>Apno Saath is NOT an emergency, medical, or ambulance service.</strong>{' '}
            In any medical emergency, users and volunteers must immediately call local emergency
            services (such as 112 or 108 in India, 911 in the US, or 999/111 in the UK).
          </p>
          <p className="text-slate-700 leading-relaxed">
            <strong>Insurance & Liability Placeholder:</strong> [PLACEHOLDER FOR LEGAL COUNSEL:
            Specify per-visit general liability / accidental coverage policy details, dispute
            jurisdiction (Begusarai/Patna, Bihar for India launch), and limitation of liability.]
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-2xl font-bold text-slate-900">
            2. Privacy Policy (DPDP Act 2023 & GDPR Aligned Draft)
          </h2>
          <ul className="list-disc pl-6 space-y-1.5 text-slate-700">
            <li>
              <strong>Data Minimisation & Purpose Limitation:</strong> We collect only the minimum
              data needed to match volunteers and complete visits. Optional Health & Needs fields
              require explicit opt-in consent and are shared with an assigned volunteer only after
              acceptance and only for visit-relevant fields.
            </li>
            <li>
              <strong>Encryption & Data Residency:</strong> All data is encrypted in transit (TLS
              1.2+) and at rest via AWS KMS. India launch data resides in AWS{' '}
              <code>ap-south-1</code> (Mumbai), with regional stacks configurable per country.
            </li>
            <li>
              <strong>User Rights (Access, Correction, Export, Erasure):</strong> Users may export
              their complete JSON record or delete their health/profile data at any time via the
              footer controls or <code>/v1/privacy/export</code> and <code>/v1/privacy/delete</code>.
            </li>
            <li>
              <strong>Auditability:</strong> Admin reviews of verification documents and volunteer
              access to shared health notes are logged in an immutable audit log.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-2xl font-bold text-slate-900">3. Volunteer Agreement (Draft)</h2>
          <ul className="list-disc pl-6 space-y-1.5 text-slate-700">
            <li>Volunteers confirm they are 18+ years of age and provide valid government ID + local referral.</li>
            <li>
              Volunteers strictly provide non-medical assistance and companionship: <strong>no
              diagnosis, medical advice, or medicine recommendations</strong>.
            </li>
            <li>Prescription medicines may only be purchased against a valid doctor prescription.</li>
            <li>
              Volunteers must never ask elders or families for bank PINs, ATM cards, passwords, or
              banking OTPs.
            </li>
            <li>
              All out-of-pocket reimbursements (medicines, groceries, hospital fees) require an
              original receipt photo uploaded at visit completion.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
