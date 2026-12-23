import { Navigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { ACCOUNT_RESTRICTED_PATH } from '../../../backend/shared/accountAccess.js';
import { APEX_PANEL_NAME } from '../../../backend/shared/apexPanel.js';
import usePortalSession from '../hooks/usePortalSession';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser';
import { clearUserSession, getDashboardHomePath } from '../utils/auth';

export default function AccountRestrictedPage() {
  const user = useStoredAuthUser();
  const checking = usePortalSession();
  if (checking) return null;
  if (!user) return <Navigate to="/login" replace />;
  const destination = getDashboardHomePath(user);
  if (destination !== ACCOUNT_RESTRICTED_PATH) return <Navigate to={destination} replace />;

  return (
    <section className="grid min-h-dvh place-items-center bg-slate-50 p-4 dark:bg-[#090b0f] dark:text-zinc-100">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <ShieldAlert aria-hidden="true" className="size-6 text-amber-700 dark:text-amber-400" />
        <h1 className="text-xl font-bold">Portal access restricted</h1>
        <p className="text-sm text-slate-600 dark:text-zinc-400">Contact an {APEX_PANEL_NAME} administrator if you need help restoring access to your account.</p>
        <button type="button" onClick={clearUserSession} className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Log out</button>
      </div>
    </section>
  );
}
