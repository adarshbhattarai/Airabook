import { useSyncExternalStore } from 'react';
import { useDragWidth } from '@/hooks/useDragWidth';

export const SIDEBAR_WIDTH = { collapsed: 60, min: 220, max: 340 };
const COLLAPSE_BELOW = 180;
// Until someone drags it, the menu takes this share of the window, between these widths.
const START = { share: 0.155, min: 244, max: 320 };
// The most it may take, so the page keeps its room. Less beside an open book, for an A4 page and the chapters.
const PAGE_SHARE = 0.26;
const BOOK_SHARE = 0.184;

const windowWidth = () => window.innerWidth;
const onWindowResize = (listener) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};
const roomOnPage = () => Math.max(START.min, window.innerWidth * PAGE_SHARE);
const roomInBook = () => Math.max(START.min, window.innerWidth * BOOK_SHARE);

/** The width of the app menu. Dragging its right edge resizes it, and far enough to the left closes it to icons. */
export const useSidebarWidth = ({ collapsed, setCollapsed, inBook }) => {
  const page = useSyncExternalStore(onWindowResize, windowWidth);
  const start = Math.round(Math.max(START.min, Math.min(page * START.share, START.max)));
  const getMax = inBook ? roomInBook : roomOnPage;
  const drag = useDragWidth({
    storageKey: 'airabook-sidebar-width',
    sizes: { ...SIDEBAR_WIDTH, start },
    edge: 'right',
    getMax,
    collapse: { below: COLLAPSE_BELOW, collapsed, set: setCollapsed },
  });
  return { ...drag, width: collapsed ? SIDEBAR_WIDTH.collapsed : Math.round(Math.min(drag.width, getMax())) };
};
