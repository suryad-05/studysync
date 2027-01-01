import Link from 'next/link';
import { Flame } from 'lucide-react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10">
      <Link href="/login" className="mb-6 flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white dark:text-bg">
          <Flame className="h-5 w-5" />
        </span>
        StudySync
      </Link>
      <div className="w-full max-w-md">{children}</div>
      <p className="mt-6 text-center text-xs text-muted">
        Focus sessions, habit streaks, and study analytics — privately synced to your account.
      </p>
    </div>
  );
}
