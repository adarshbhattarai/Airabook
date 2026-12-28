import {
  Home, BookOpen, Clapperboard, Image as ImageIcon, Folder, Mail, ArrowUpCircle,
  BarChart3, Building2, Users, FileSearch, MessageCircle,
} from 'lucide-react';

// The items every Personal and Enterprise user has. Movies needs a book.
const mainItems = (hasBooks) => [
  { name: 'Dashboard', icon: Home, to: '/dashboard' },
  { name: 'Books', icon: BookOpen, to: '/books' },
  ...(hasBooks ? [{ name: 'Movies', icon: Clapperboard, to: '/movies', testId: 'movies-sidebar-link' }] : []),
  { name: 'Asset Registry', icon: ImageIcon, to: '/media' },
  { name: 'My files', icon: Folder, to: '/files' },
];

// Chatbots needs an enterprise owner or admin.
const enterpriseItems = (canManageWebsiteAgent) => [
  ...(canManageWebsiteAgent ? [{ name: 'Chatbots', icon: MessageCircle, to: '/v2/enterprise-home/our-agent', testId: 'our-agent-sidebar-link' }] : []),
  { name: 'Knowledge Base', icon: FileSearch, to: '/v2/enterprise-home/knowledge-base' },
  { name: 'Administration', icon: Building2, to: '/v2/enterprise-home/administration' },
];

const adminItems = [
  { name: 'Enterprise requests', icon: Building2, to: '/admin/enterprise-approvals' },
  { name: 'Users & resources', icon: Users, to: '/admin' },
  { name: 'Usage and cost', icon: BarChart3, to: '/admin/usage' },
];

// `sections` sit at the top of the sidebar and `bottom` above the account row.
// An item with an `action` is a button instead of a link.
export const getSidebarItems = ({ isAdmin, isEnterprise, hasBooks, canManageWebsiteAgent }) => {
  if (isAdmin) return { sections: [{ id: 'admin', items: adminItems }], bottom: [] };
  return {
    sections: [
      { id: 'main', items: mainItems(hasBooks) },
      ...(isEnterprise ? [{ id: 'enterprise', label: 'Enterprise', items: enterpriseItems(canManageWebsiteAgent) }] : []),
    ],
    bottom: [
      { name: 'Invitations & requests', icon: Mail, to: '/v2/workspaces' },
      { name: 'Usage', icon: BarChart3, action: 'usage' },
      { name: 'Upgrade', icon: ArrowUpCircle, to: '/billing' },
    ],
  };
};
