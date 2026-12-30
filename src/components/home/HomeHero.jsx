import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, Sparkles } from 'lucide-react';
import { BOOK_IDEAS } from '@/components/dashboard/BookIdeas';
import DashboardModeSwitch from '@/components/dashboard/DashboardModeSwitch';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { getVoiceAssistantUpgradeMessage, hasVoiceAssistantAccess } from '@/lib/billing';
import { Container, Lead } from './homeParts';

const VISITOR_TALK_MESSAGE = 'Voice conversations are available on Creator+ plans. Log in to use talk mode.';

/** The dashboard's message box for the home page. Aira answers on the dashboard, so a visitor signs in first and the message goes along. */
const HomeHero = () => {
  const { user, appUser } = useAuth();
  const navigate = useNavigate();
  const [idea, setIdea] = useState('');
  const canTalk = Boolean(user) && hasVoiceAssistantAccess(appUser?.billing);
  const talkLocked = user ? getVoiceAssistantUpgradeMessage(appUser?.billing) : VISITOR_TALK_MESSAGE;

  const send = (text) => {
    const prompt = text.trim();
    if (!prompt) return;
    if (user) navigate('/dashboard', { state: { prompt } });
    else navigate('/v2/login', { state: { from: { pathname: '/dashboard', state: { prompt } } } });
  };

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send(idea);
  };

  return (
    <section className="pb-[34px] pt-11 text-center md:pb-[52px] md:pt-[76px]">
      <Container>
        <h1 className="mx-auto max-w-[15ch] text-balance text-[clamp(40px,5.6vw,76px)] font-semibold leading-[1.03] tracking-[-0.045em]">Write the book you keep talking about.</h1>
        <Lead className="mx-auto mt-5 max-w-[50ch]">Start with one idea. Airabook helps you plan it, write it and share it, with everything you make kept in one place.</Lead>

        <div className="isolate mx-auto mt-8 max-w-[720px]">
          <form
            onSubmit={(event) => { event.preventDefault(); send(idea); }}
            className="composer-glow flex flex-col rounded-2xl border border-input bg-background text-left shadow-sm transition-colors"
            data-testid="home-chat"
          >
            <textarea
              aria-label="Message Aira"
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe your book…"
              data-testid="home-idea"
              className="block min-h-[104px] w-full resize-none border-0 bg-transparent px-4 pb-1.5 pt-3.5 text-[16px] leading-6 placeholder:text-muted-foreground focus:outline-none focus:ring-0"
            />
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
              <Button type="button" variant="ghost" onClick={() => send('Surprise me')} className="gap-1.5 px-2.5 text-muted-foreground hover:text-foreground max-md:h-10" data-testid="home-surprise">
                <Sparkles aria-hidden="true" className="h-4 w-4" />Surprise me
              </Button>
              <div className="flex items-center gap-2">
                <DashboardModeSwitch
                  label="Chat or talk with Aira"
                  onModeChange={(mode) => { if (mode === 'talk') navigate('/dashboard', { state: { mode } }); }}
                  lockedModes={canTalk ? {} : { talk: talkLocked }}
                />
                <Button type="submit" variant="appPrimary" size="icon" disabled={!idea.trim()} aria-label="Send" title="Send" className="shrink-0 rounded-full max-md:h-10 max-md:w-10" data-testid="home-start">
                  <ArrowUp aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </form>

          <ul aria-label="Try an idea" className="mt-5 flex flex-wrap justify-center gap-x-2 gap-y-0.5">
            {BOOK_IDEAS.map((example) => (
              <li key={example}>
                <Button type="button" variant="ghost" size="sm" onClick={() => setIdea(example)} className="font-normal text-muted-foreground hover:text-foreground max-md:h-10">{example}</Button>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-3.5 flex flex-wrap items-center justify-center gap-x-3.5 text-body text-muted-foreground">
          {user ? 'Free to start.' : 'Free to start. Log in and Aira answers your message.'}
          <a href="#companies" className="rounded-control py-1.5 font-medium text-foreground underline decoration-input underline-offset-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Airabook for companies</a>
        </p>
      </Container>
    </section>
  );
};

export default HomeHero;
