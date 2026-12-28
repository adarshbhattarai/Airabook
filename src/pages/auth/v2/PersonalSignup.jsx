import React from 'react';
import AuthLayout from '@/layouts/AuthLayout';
import Signup from '@/pages/Signup';

const PersonalSignup = () => (
  <AuthLayout>
    <Signup loginPath="/v2/personal-login" />
  </AuthLayout>
);

export default PersonalSignup;
