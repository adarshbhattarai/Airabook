import React from 'react';
import { AppInput } from '@/components/ui/input';

const AuthField = ({ id, label, ...props }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-control font-medium text-foreground">{label}</label>
    <AppInput id={id} required className="border-input bg-background" {...props} />
  </div>
);

export default AuthField;
