const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '');

/** The name of a shortcut on this computer: "Ctrl K", or "⌘ K" on a Mac. */
export const shortcutLabel = (key) => `${isMac() ? '⌘' : 'Ctrl'} ${key}`;

/** Whether a key press is Ctrl (or Cmd) with this key and nothing else. */
export const isShortcut = (event, key) => (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
  && event.key.toLowerCase() === key;
