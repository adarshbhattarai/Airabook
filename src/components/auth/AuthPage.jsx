import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import GoogleIcon from '@/pages/auth/v2/components/GoogleIcon';

export const authLinkClass = 'rounded-[4px] font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const BrandMark = () => (
  <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-card bg-brand">
    <img src="/brand/airabook-mark.svg" alt="" className="sidebar-brand-logo h-[25px] w-[25px] object-contain" />
  </span>
);

/** One narrow column under the logo: heading, one line, the form as children, and a line of links below. */
const AuthPage = ({ title, description, footer, children }) => (
  <div className="flex min-h-[calc(100vh-57px)] justify-center px-5 pb-16 pt-12 sm:pt-[12vh]">
    <div className="w-full max-w-[380px]">
      <div className="mb-8 flex flex-col items-center text-center">
        <BrandMark />
        <h1 className="mt-5 text-heading font-semibold leading-8 tracking-[-0.02em] text-foreground">{title}</h1>
        <p className="mt-1.5 text-control text-muted-foreground">{description}</p>
      </div>
      {children}
      <div className="mt-8 text-center text-control text-muted-foreground">{footer}</div>
    </div>
  </div>
);

export const AuthTextField = ({ id, label, onValueChange, ...props }) => (
  <div className="space-y-1.5">
    <label htmlFor={id} className="block text-control font-medium text-foreground">{label}</label>
    {/* 16px on phones, so iOS does not zoom into the field. */}
    <Input id={id} onChange={(event) => onValueChange(event.target.value)} className="h-10 px-3 max-sm:text-base" {...props} />
  </div>
);

export const GoogleSignIn = ({ onClick, children }) => (
  <>
    <div className="my-6 flex items-center gap-3 text-small text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      Or continue with
      <span className="h-px flex-1 bg-border" />
    </div>
    <Button type="button" variant="outline" size="lg" className="w-full" onClick={onClick}>
      <GoogleIcon />
      {children}
    </Button>
  </>
);

export default AuthPage;
