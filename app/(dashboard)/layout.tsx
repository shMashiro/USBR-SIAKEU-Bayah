import { redirect } from 'next/navigation';
import DashboardShell from './DashboardShell';

/**
 * Dashboard route-group layout — Server Component wrapper.
 *
 * In production the auth guard here would check a server-side session
 * (e.g. cookies / Firebase Admin SDK) and redirect unauthenticated users.
 * For now the guard is a placeholder comment; the real client-side check
 * happens inside <DashboardShell>.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // TODO: server-side auth check
  // const session = await getServerSession();
  // if (!session) redirect('/login');
  // if (session.status !== 'active') redirect('/unauthorized');

  return <DashboardShell>{children}</DashboardShell>;
}
