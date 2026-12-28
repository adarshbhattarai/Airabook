import React, { useState } from 'react';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { bookCoverColors } from '@/lib/libraryBooks';
import { cn } from '@/lib/utils';

/**
 * A 3:4 book: its own cover image, or a plain colored cover with its title, over a block of pages.
 * The page edges are part of the size, so it takes the same room as a flat cover. `small` is for covers
 * under about 60px. The look is in index.css under "Book covers".
 */
const BookCover = ({ book, alt = '', small = false, className, children }) => {
  const [failedCover, setFailedCover] = useState(null);
  const { bookId, title, coverImage } = book;
  const hasCover = coverImage && failedCover !== coverImage;

  return (
    <span className={cn('book-cover', small && 'book-cover-small', className)}>
      <span aria-hidden="true" className="book-cover-pages" />
      <span className="book-cover-front" style={hasCover ? undefined : bookCoverColors(bookId)}>
        {hasCover ? (
          <img
            loading="lazy"
            src={convertToEmulatorURL(coverImage)}
            alt={alt}
            className="h-full w-full object-cover"
            onError={() => setFailedCover(coverImage)}
          />
        ) : !small && (
          <span aria-hidden="true" className="absolute inset-0 flex items-end p-4 pl-6 text-[20px] font-semibold leading-[1.2] tracking-[-0.01em]">
            <span className="line-clamp-5 break-words" style={{ color: bookCoverColors(bookId).color }}>{title}</span>
          </span>
        )}
        {children}
      </span>
    </span>
  );
};

export default BookCover;
