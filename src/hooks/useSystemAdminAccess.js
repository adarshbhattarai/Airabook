import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { workspaceAccessOptions } from '@/services/enterpriseQueries';

/**
 * Resolves admin access from the backend-owned application user role.
 * Reads the shared workspace-access query so switching into the Admin shell reuses
 * cached data; a background refetch that drops the role redirects via AdminRoute.
 */
export const useSystemAdminAccess = () => {
  const { user, loading: authLoading } = useAuth();
  const access = useQuery({ ...workspaceAccessOptions(user?.uid), enabled: !authLoading && !!user?.uid });

  if (authLoading) return { isSystemAdmin: false, checkingSystemAdmin: true };
  if (!user) return { isSystemAdmin: false, checkingSystemAdmin: false };
  return {
    isSystemAdmin: access.data?.user?.systemRole === 'SYSTEM_ADMIN',
    checkingSystemAdmin: access.isPending && !access.isError,
  };
};
