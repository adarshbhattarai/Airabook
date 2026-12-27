import React, { useState } from 'react';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { bookCoverColors } from '@/lib/libraryBooks';

/** A 3:4 book cover: the book's own image, or a plain colored cover with its title. */
const BookCover = ({ book, alt = '', children }) => {
  const [failedCover, setFailedCover] = useState(null);
  const { bookId, title, coverImage } = book;
  const hasCover = coverImage && failedCover !== coverImage;

  return (
    <span
      className="relative block aspect-[3/4] overflow-hidden rounded-[6px] shadow-[0_1px_2px_rgb(0_0_0/0.12),0_6px_16px_rgb(0_0_0/0.12)]"
      style={hasCover ? undefined : bookCoverColors(bookId)}
    >
      {hasCover ? (
        <img
          loading="lazy"
          src={convertToEmulatorURL(coverImage)}
          alt={alt}
          className="h-full w-full object-cover"
          onError={() => setFailedCover(coverImage)}
        />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 flex items-end p-4 pl-6 text-[20px] font-semibold leading-[1.2] tracking-[-0.01em]">
          <span className="line-clamp-5 break-words" style={{ color: bookCoverColors(bookId).color }}>{title}</span>
        </span>
      )}
      {/* The spine */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/25 via-black/10 to-transparent" />
      {children}
    </span>
  );
};

export default BookCover;
