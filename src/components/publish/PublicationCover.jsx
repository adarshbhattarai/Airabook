import React, { useState } from 'react';
import { convertToEmulatorURL } from '@/lib/pageUtils';

const grounds = ['bg-[#1e1b4b]', 'bg-[#134e4a]', 'bg-[#7c2d12]', 'bg-[#1e3a5f]', 'bg-[#701a3f]'];

const titleSizes = { card: 'text-xl', large: 'text-4xl' };

/** The cover image, or the title set as a cover when there is no image or it fails to load. */
export default function PublicationCover({ title, coverUrl, className = '', size = 'card' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = coverUrl ? convertToEmulatorURL(coverUrl) : null;
  const ground = grounds[Array.from(title || '').reduce((sum, char) => sum + char.charCodeAt(0), 0) % grounds.length];

  return (
    <div className={`relative overflow-hidden ${ground} ${className}`}>
      {url && failedUrl !== url ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div aria-hidden="true" className={`absolute inset-0 flex font-semibold text-white ${size === 'thumbnail' ? 'items-center justify-center text-2xl' : 'items-end p-5'}`}>
          {size === 'thumbnail'
            ? Array.from(title || '')[0]
            : <span className={`line-clamp-3 leading-tight tracking-tight ${titleSizes[size]}`}>{title}</span>}
        </div>
      )}
    </div>
  );
}
