import React, { useState } from 'react';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { bookCoverArt } from '@/lib/bookCoverArt';
import { bookCoverColors } from '@/lib/libraryBooks';
import { cn } from '@/lib/utils';

/**
 * A 3:4 book: its own cover image, or a drawn cover with its title. The drawn cover also stands in while
 * the image loads and when it can't load, so a book never looks blank. `small` is for covers under about
 * 60px. `titleClassName` sets the size of the drawn title. The look is in index.css under "Book covers".
 */
const BookCover = ({ book, alt = '', small = false, className, titleClassName = 'text-[20px]', children }) => {
  const [loadedCover, setLoadedCover] = useState(null);
  const [failedCover, setFailedCover] = useState(null);
  const { bookId, title, coverImage } = book;
  const hasCover = coverImage && failedCover !== coverImage;
  const showsCover = hasCover && loadedCover === coverImage;
  const { backgroundColor, color } = bookCoverColors(bookId);

  return (
    <span
      className={cn('book-cover', small && 'book-cover-small', className)}
      style={showsCover ? undefined : { backgroundColor, backgroundImage: bookCoverArt(bookId) }}
    >
      {!showsCover && !small && (
        <span aria-hidden="true" data-testid="book-cover-title" className={cn(titleClassName, 'absolute inset-x-0 top-0 block p-3.5 font-semibold leading-[1.18] tracking-[-0.02em]')}>
          <span className="line-clamp-4 break-words [text-wrap:balance]" style={{ color }}>{title}</span>
        </span>
      )}
      {hasCover && (
        <img
          loading="lazy"
          src={convertToEmulatorURL(coverImage)}
          alt={alt}
          className={cn('absolute inset-0 h-full w-full object-cover', !showsCover && 'opacity-0')}
          onLoad={() => setLoadedCover(coverImage)}
          onError={() => setFailedCover(coverImage)}
        />
      )}
      {children}
    </span>
  );
};

export default BookCover;
