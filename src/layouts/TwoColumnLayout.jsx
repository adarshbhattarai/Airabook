import React from 'react';

/** A main column with a narrow one beside it that stays in view, or below it on small screens. */
const TwoColumnLayout = ({ left, right }) => (
  <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16">
    <div className="min-w-0">{left}</div>
    <div className="min-w-0 space-y-8 lg:sticky lg:top-8">{right}</div>
  </div>
);

export default TwoColumnLayout;
