import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { Container, Lead } from './homeParts';

const HomeHero = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [idea, setIdea] = useState('');

  const startBook = (prompt) => {
    if (user) navigate('/dashboard', { state: { prompt } });
    else navigate('/v2/login');
  };

  return (
    <section className="pb-[34px] pt-11 text-center md:pb-[52px] md:pt-[76px]">
      <Container>
        <h1 className="mx-auto max-w-[15ch] text-balance text-[clamp(40px,5.6vw,76px)] font-semibold leading-[1.03] tracking-[-0.045em]">Write the book you keep talking about.</h1>
        <Lead className="mx-auto mt-5 max-w-[50ch]">Start with one idea. Airabook helps you plan it, write it and share it, with everything you make kept in one place.</Lead>

        <form
          onSubmit={(event) => { event.preventDefault(); startBook(idea); }}
          className="mx-auto mt-8 max-w-[640px] rounded-dialog border border-input bg-card text-left shadow-[0_10px_34px_rgba(20,20,30,0.08)] focus-within:border-ring"
        >
          <textarea
            aria-label="Your book idea"
            rows={3}
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            placeholder="A cookbook of my grandmother’s recipes…"
            data-testid="home-idea"
            className="block w-full resize-none border-0 bg-transparent px-4 pb-1.5 pt-3.5 text-[17px] leading-[1.55] placeholder:text-muted-foreground focus:outline-none focus:ring-0"
          />
          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1.5">
            <Button type="button" variant="ghost" onClick={() => startBook('Surprise me')} className="h-10 gap-1.5 text-muted-foreground md:h-[38px]" data-testid="home-surprise">
              <Sparkles aria-hidden="true" className="h-4 w-4" />Surprise me
            </Button>
            <Button type="submit" className="h-10 gap-1.5 md:h-[38px]" data-testid="home-start">
              Start this book<ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </form>

        <p className="mt-3.5 flex items-center justify-center gap-3.5 text-body text-muted-foreground">
          Free to start.
          <a href="#companies" className="rounded-control py-1.5 font-medium text-foreground underline decoration-input underline-offset-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Airabook for companies</a>
        </p>
      </Container>
    </section>
  );
};

export default HomeHero;
