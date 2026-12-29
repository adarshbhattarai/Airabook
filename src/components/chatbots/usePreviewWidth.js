import { useDragWidth } from '@/hooks/useDragWidth';

export const PREVIEW_WIDTH = { min: 320, start: 432, max: 760 };
const SETTINGS_MIN = 420;

// The settings always keep enough room to be used.
const roomBesideSettings = (panel) => {
  const room = panel.parentElement.clientWidth;
  return Math.min(room * 0.6, room - SETTINGS_MIN);
};

/** The width of the chatbot preview beside the settings. Dragging its left edge to the left makes it wider. */
export const usePreviewWidth = () => useDragWidth({
  storageKey: 'airabook-chatbot-preview-width', sizes: PREVIEW_WIDTH, edge: 'left', getMax: roomBesideSettings,
});
