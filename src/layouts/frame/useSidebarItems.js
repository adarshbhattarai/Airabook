import { useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getSidebarItems } from '@/layouts/frame/sidebarItems';

/** The pages this person may open in the current workspace, with their addresses. */
export const useSidebarItems = (mode) => {
  const isAdmin = mode === 'admin';
  const isEnterprise = mode === 'enterprise';
  const workspace = useWorkspace();
  const { appUser } = useAuth();
  // Owners and admins of an enterprise manage its chatbots, collections and people.
  const canManageWorkspace = isEnterprise && ['OWNER', 'ADMIN'].includes(workspace?.account?.role);
  const hasBooks = Array.isArray(appUser?.accessibleBookIds) && appUser.accessibleBookIds.length > 0;
  const pathFor = workspace?.pathFor || ((path) => path);
  const homePath = isAdmin ? '/admin/enterprise-approvals' : isEnterprise ? '/v2/enterprise-home' : '/dashboard';

  const { sections, bottom } = useMemo(
    () => getSidebarItems({ isAdmin, isEnterprise, hasBooks, canManageWebsiteAgent: canManageWorkspace }),
    [canManageWorkspace, hasBooks, isAdmin, isEnterprise],
  );
  const hrefFor = ({ name, to }) => pathFor(isEnterprise && name === 'Dashboard' ? homePath : to);

  return { isAdmin, isEnterprise, workspace, canManageWorkspace, pathFor, homePath, sections, bottom, hrefFor };
};
