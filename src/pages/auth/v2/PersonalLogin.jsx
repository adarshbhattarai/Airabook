import React from 'react';
import AuthLayout from '@/layouts/AuthLayout';
import Login from '@/pages/Login';

const PersonalLogin = () => (
  <AuthLayout>
    <Login signupPath="/v2/personal-signup" />
  </AuthLayout>
);

export default PersonalLogin;
