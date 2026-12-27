import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import AuthPage, { authLinkClass, AuthTextField, GoogleSignIn } from '@/components/auth/AuthPage';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { getPostLoginDestination } from '@/services/postLoginRouting';

const Login = ({ signupPath = '/signup' }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { user, login, signInWithGoogle, resendVerificationEmail } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const credential = await login(email, password);
      toast({
        title: "🎉 Welcome back!",
        description: "You've successfully logged in.",
      });
      const destination = await getPostLoginDestination(credential.user.uid, location.state?.from);
      navigate(destination, { replace: true, state: destination.state });
    } catch (error) {
      console.error("Failed to log in", error);
      toast({
        title: 'Unable to sign in',
        description: 'Please check your email and password and try again.',
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const credential = await signInWithGoogle();
      const destination = await getPostLoginDestination(credential.user.uid, location.state?.from);
      navigate(destination, { replace: true, state: destination.state });
    } catch (error) {
      console.error("Failed to sign in with Google", error);
      toast({
        title: 'Unable to sign in with Google',
        description: 'Please try again later.',
        variant: "destructive",
      });
    }
  };

  const handleResendVerification = useCallback(async () => {
    try {
      await resendVerificationEmail();
      toast({
        title: '✅ Verification email sent!',
        description: 'Please check your inbox.'
      });
    } catch (error) {
      toast({
        title: 'Unable to resend email',
        description: 'Please try again later.',
        variant: 'destructive'
      });
    }
  }, [resendVerificationEmail, toast]);

  useEffect(() => {
    if (user && !user.emailVerified) {
      toast({
        title: '📧 Please verify your email',
        description: 'You must verify your email to access all features.',
        variant: 'warning',
        action: <Button onClick={handleResendVerification}>Resend</Button>,
      });
    }
  }, [user, toast, handleResendVerification]);

  return (
    <>
      <Helmet>
        <title>Login - Airabook</title>
        <meta name="description" content="Login to access your books and stories." />
      </Helmet>
      <AuthPage
        title="Welcome Back"
        description="Sign in to continue your story"
        footer={<>Don't have an account?{' '}<Link to={signupPath} state={location.state} className={authLinkClass}>Sign up</Link></>}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <AuthTextField id="email-address" name="email" type="email" autoComplete="email" required label="Email address" placeholder="Email address" value={email} onValueChange={setEmail} />
          <AuthTextField id="password" name="password" type="password" autoComplete="current-password" required label="Password" placeholder="Password" value={password} onValueChange={setPassword} />
          <div className="flex justify-end text-small">
            <Link to="/forgot-password" className={authLinkClass}>Forgot your password?</Link>
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={isLoading}>{isLoading ? 'Signing in...' : 'Sign in'}</Button>
        </form>
        <GoogleSignIn onClick={handleGoogleSignIn}>Sign in with Google</GoogleSignIn>
      </AuthPage>
    </>
  );
};

export default Login;
