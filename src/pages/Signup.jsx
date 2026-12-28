import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import AuthPage, { authLinkClass, AuthTextField, GoogleSignIn } from '@/components/auth/AuthPage';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { getPostLoginDestination } from '@/services/postLoginRouting';

const Signup = ({ loginPath = '/login' }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { signup, signInWithGoogle } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const credential = await signup(name, email, password);
      toast({
        title: "✅ Account created!",
        description: "Welcome! Please check your email to verify your account.",
      });
      const destination = await getPostLoginDestination(credential.user.uid, location.state?.from);
      navigate(destination, { replace: true, state: destination.state });
    } catch (error) {
      console.error("Failed to sign up", error);
      toast({
        title: 'Unable to create your account',
        description: 'Please check your details and try again.',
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
        title: 'Unable to sign up with Google',
        description: 'Please try again later.',
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Helmet>
        <title>Signup - Airabook</title>
        <meta name="description" content="Create an account to start writing your own stories." />
      </Helmet>
      <AuthPage
        title="Join the Family"
        description="Create an account to write your story"
        footer={<>Already have an account?{' '}<Link to={loginPath} state={location.state} className={authLinkClass}>Sign in</Link></>}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <AuthTextField id="name" name="name" type="text" autoComplete="name" required label="Your name" placeholder="Your Name" value={name} onValueChange={setName} />
          <AuthTextField id="email-address" name="email" type="email" autoComplete="email" required label="Email address" placeholder="Email address" value={email} onValueChange={setEmail} />
          <AuthTextField id="password" name="password" type="password" autoComplete="new-password" required label="Password" placeholder="Password" value={password} onValueChange={setPassword} />
          <Button type="submit" size="lg" className="w-full" disabled={isLoading}>{isLoading ? 'Creating Account...' : 'Create Account'}</Button>
        </form>
        <GoogleSignIn onClick={handleGoogleSignIn}>Sign up with Google</GoogleSignIn>
      </AuthPage>
    </>
  );
};

export default Signup;
