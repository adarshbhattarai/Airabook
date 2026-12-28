import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowLeft } from 'lucide-react';
import AuthPage, { authLinkClass, AuthTextField } from '@/components/auth/AuthPage';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { resetPassword } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await resetPassword(email);
      toast({
        title: "✅ Reset link sent!",
        description: "Please check your email for a link to reset your password.",
      });
    } catch (error) {
      console.error("Failed to send reset email", error);
      toast({
        title: "Uh oh! Something went wrong.",
        description: "There was a problem with your request.",
        variant: "destructive",
      });
    }
    setIsLoading(false);
  };

  return (
    <>
      <Helmet>
        <title>Forgot Password - Baby Aira</title>
        <meta name="description" content="Reset your password for Baby Aira's private gallery and notes." />
      </Helmet>
      <AuthPage
        title="Forgot Password?"
        description="No worries, we'll send you reset instructions."
        footer={<Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5`}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to Login</Link>}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <AuthTextField id="email-address" name="email" type="email" autoComplete="email" required label="Email address" placeholder="Email address" value={email} onValueChange={setEmail} />
          <Button type="submit" size="lg" className="w-full" disabled={isLoading}>{isLoading ? 'Sending...' : 'Send Reset Link'}</Button>
        </form>
      </AuthPage>
    </>
  );
};

export default ForgotPassword;
