import React from 'react';

/** One part of a settings page: a small heading, a line about it, and its fields, under a thin line. */
const SettingsSection = ({ title, description, children }) => (
  <section className="border-t border-border py-7 first:border-t-0 first:pt-0">
    <h2 className="text-section text-foreground">{title}</h2>
    {description && <p className="mt-0.5 text-control text-muted-foreground">{description}</p>}
    <div className="mt-5">{children}</div>
  </section>
);

export const SettingsField = ({ id, label, hint, count, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-control font-medium text-foreground">{label}</label>
    {children}
    {(hint || count) && (
      <p className={`mt-1.5 text-small text-muted-foreground ${count ? 'text-right' : ''}`}>{hint || count}</p>
    )}
  </div>
);

export default SettingsSection;
