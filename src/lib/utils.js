import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge"

// Teach tailwind-merge the named sizes from tailwind.config.js; otherwise it reads
// text-control as a color and drops the real text color next to it.
const twMerge = extendTailwindMerge({
  theme: {
    borderRadius: ['control', 'menu', 'card', 'dialog', 'pill'],
    spacing: ['control'],
  },
  classGroups: {
    'font-size': [{ text: ['tiny', 'small', 'control', 'body', 'section', 'title'] }],
    shadow: [{ shadow: ['appSoft', 'appCard', 'appFloating'] }],
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
