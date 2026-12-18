import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FFFBF5] px-4">
      <div className="max-w-md rounded-2xl bg-white p-8 text-center border border-slate-200 shadow-sm space-y-4">
        <h1 className="text-3xl font-black text-slate-900">Page Not Found</h1>
        <p className="text-slate-600">
          Return to the Apno Saath home screen to request help or open your dashboard.
        </p>
        <Link
          href="/"
          className="inline-block rounded-xl bg-orange-700 px-6 py-3 text-base font-bold text-white"
        >
          Go to Apno Saath
        </Link>
      </div>
    </div>
  );
}
