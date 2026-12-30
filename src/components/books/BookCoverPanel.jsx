import React from 'react';
import BookCover from '@/components/books/BookCover';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { bookCoverColors } from '@/lib/libraryBooks';

/**
 * A whole cover standing on a wide panel in a soft tint of its own colors, for the library grids. `children` go
 * on the panel, not on the cover. The look is in index.css under "Book covers".
 */
const BookCoverPanel = ({ book, children }) => (
  <span data-testid="book-cover-panel" className="book-cover-panel" style={{ '--book-tint': bookCoverColors(book.bookId).backgroundColor }}>
    {book.coverImage && (
      <span aria-hidden="true" className="book-cover-panel-image" style={{ backgroundImage: `url(${JSON.stringify(convertToEmulatorURL(book.coverImage))})` }} />
    )}
    <BookCover book={book} titleClassName="text-[17px]" className="h-[84%] transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none" />
    {children}
  </span>
);

export default BookCoverPanel;
