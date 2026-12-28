import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/** Where a page's own buttons go: `screen` "desktop" is in the app header, "phone" is a row the page adds itself. */
export const HeaderActionsSlot = ({ screen, ...props }) => <div data-header-actions={screen} {...props} />;

/** Shows its children in the slot for this screen width. */
const HeaderActions = ({ children }) => {
  const [slot, setSlot] = useState(null);

  useLayoutEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const pick = () => setSlot(document.querySelector(`[data-header-actions="${query.matches ? 'desktop' : 'phone'}"]`));
    pick();
    query.addEventListener('change', pick);
    return () => query.removeEventListener('change', pick);
  }, []);

  return slot && createPortal(children, slot);
};

export default HeaderActions;
