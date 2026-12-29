import { useEffect } from 'react';

const BOOK_FONT_URL = 'https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700&display=swap';

/**
 * Loads Literata, the font of book text, for the pages that show a book. Added from here and not imported in
 * index.css, because the browser shows nothing until an imported font answers. Until this one arrives, or
 * if it never does, the text shows in the next font of --font-book.
 */
export const useBookFont = () => {
  useEffect(() => {
    if (document.querySelector('link[data-book-font]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = BOOK_FONT_URL;
    link.dataset.bookFont = '';
    document.head.append(link);
  }, []);
};
