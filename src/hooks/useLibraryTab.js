import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

const TABS = ['owned', 'shared', 'public'];

/** The open tab of the Books and Movies libraries. It lives in the address, so back, reload and links work. */
export const useLibraryTab = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('tab');
  const tab = TABS.includes(asked) ? asked : 'owned';
  const setTab = useCallback((next) => setSearchParams((current) => {
    const params = new URLSearchParams(current);
    if (next === 'owned') params.delete('tab');
    else params.set('tab', next);
    return params;
  }), [setSearchParams]);
  return [tab, setTab];
};
