import React from 'react';
import { Helmet } from 'react-helmet';
import { HomeClosing, HomeFooter } from '@/components/home/HomeClosing';
import HomeCompanies from '@/components/home/HomeCompanies';
import HomeFeatures from '@/components/home/HomeFeatures';
import HomeHeader from '@/components/home/HomeHeader';
import HomeHero from '@/components/home/HomeHero';
import HomePricing from '@/components/home/HomePricing';
import HomeTour from '@/components/home/HomeTour';
import { useAuth } from '@/context/AuthContext';

const Home = () => {
  const { user } = useAuth();
  const startPath = user ? '/dashboard' : '/v2/login';

  return (
    <div className="home-page min-h-screen overflow-x-clip bg-background text-body text-foreground">
      <Helmet>
        <title>Airabook - Write your story</title>
        <meta name="description" content="Create books, journals, and more with AI assistance." />
      </Helmet>
      <HomeHeader />
      <HomeHero />
      <HomeTour />
      <HomeFeatures />
      <HomeCompanies />
      <HomePricing startPath={startPath} />
      <HomeClosing startPath={startPath} />
      <HomeFooter />
    </div>
  );
};

export default Home;
