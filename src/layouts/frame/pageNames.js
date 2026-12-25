// The page name shown on the left of the header. The first match wins.
const pageNames = [
  [/^\/v2\/enterprise-home\/administration/, 'Administration'],
  [/^\/v2\/enterprise-home\/knowledge-base/, 'Knowledge Base'],
  [/^\/v2\/enterprise-home\/our-agent/, 'Chatbots'],
  [/^\/v2\/workspaces/, 'Invitations & requests'],
  [/^\/(dashboard|v2\/enterprise-home)/, 'Dashboard'],
  [/^\/create-book/, 'Create book'],
  [/^\/books?(\/|$)/, 'Books'],
  [/^\/movies/, 'Movies'],
  [/^\/media/, 'Asset Registry'],
  [/^\/files/, 'My files'],
  [/^\/notes/, 'Notes'],
  [/^\/notifications/, 'Notifications'],
  [/^\/(billing|donate)/, 'Upgrade'],
  [/^\/settings/, 'Profile Settings'],
];

export const getPageName = (pathname) => pageNames.find(([pattern]) => pattern.test(pathname))?.[1] || '';
