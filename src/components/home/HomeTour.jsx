import React from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHomeTour } from '@/hooks/useHomeTour';
import { cn } from '@/lib/utils';
import { TOUR_SCENES } from './homeContent';
import { WindowFrame, Wing } from './homeParts';

const HomeTour = () => {
  const {
    scene, isPaused, stageRef, videoRef, progressRef, showProgress, selectScene, showNextScene, togglePaused,
  } = useHomeTour(TOUR_SCENES.length);
  const current = TOUR_SCENES[scene];
  const toggleLabel = isPaused ? 'Play the tour' : 'Pause the tour';

  return (
    <section aria-label="Feature tour" className="mx-auto max-w-[1376px] px-3 md:px-8" data-testid="home-tour">
      <div ref={stageRef} className="relative flex justify-center overflow-clip rounded-[16px] bg-[var(--home-tint)] py-[26px] md:rounded-[20px] md:py-9 min-[1101px]:py-14">
        <Wing className="right-[-14%] top-[-6%] w-[78%]" />
        <WindowFrame className="w-[calc(100%-28px)] md:w-[min(1180px,90%)]">
          {/* A new element for each scene, so only the clip on show is ever fetched. */}
          <video
            key={current.id}
            ref={videoRef}
            muted
            playsInline
            preload="none"
            src={`/home/tour-${current.id}.mp4`}
            poster={`/home/tour-${current.id}.webp`}
            aria-label={current.label}
            onTimeUpdate={showProgress}
            onEnded={showNextScene}
            style={{ objectPosition: current.focus }}
            className="block h-[400px] w-full bg-[#fbfbfb] object-cover md:aspect-[1440/900] md:h-auto"
          />
        </WindowFrame>
      </div>

      <div className="mx-2 mt-[18px] flex items-start gap-[18px] md:mx-0">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-x-2.5 gap-y-1 md:grid-cols-6 md:gap-3.5">
          {TOUR_SCENES.map((item, index) => {
            const isCurrent = index === scene;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => selectScene(index)}
                className={cn(
                  'flex flex-col rounded-[6px] px-0.5 py-2 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isCurrent ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="mb-2 text-control font-semibold min-[1101px]:mb-0 min-[1101px]:text-section">{item.title}</span>
                <span className="mb-3 mt-0.5 hidden text-control text-muted-foreground min-[1101px]:block">{item.text}</span>
                <span aria-hidden="true" className="mt-auto block h-[3px] w-full overflow-hidden rounded-[2px] bg-selected">
                  {isCurrent && <span ref={progressRef} className="block h-full origin-left scale-x-0 bg-[var(--app-iris)] transition-transform duration-300 ease-linear motion-reduce:transition-none" />}
                </span>
              </button>
            );
          })}
        </div>
        <Button variant="outline" size="icon" onClick={togglePaused} aria-label={toggleLabel} title={toggleLabel} className="h-10 w-10 shrink-0 md:mt-2 md:h-control md:w-control" data-testid="home-tour-toggle">
          {isPaused ? <Play aria-hidden="true" className="h-4 w-4" /> : <Pause aria-hidden="true" className="h-4 w-4" />}
        </Button>
      </div>
    </section>
  );
};

export default HomeTour;
