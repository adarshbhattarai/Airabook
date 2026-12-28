import { useCallback, useEffect, useRef, useState } from 'react';

const PLAYBACK_RATE = 0.5;
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays the tour clips one after another, only while the tour is on screen and nobody has paused it. */
export const useHomeTour = (sceneCount) => {
  const [scene, setScene] = useState(0);
  const [isPaused, setIsPaused] = useState(prefersReducedMotion);
  const [isOnScreen, setIsOnScreen] = useState(false);
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const progressRef = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsOnScreen(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (isPaused || !isOnScreen) {
      video.pause();
      return;
    }
    video.defaultPlaybackRate = PLAYBACK_RATE;
    video.playbackRate = PLAYBACK_RATE;
    // Some browsers refuse to start videos by themselves; the button then offers to play.
    video.play().catch((error) => { if (error.name === 'NotAllowedError') setIsPaused(true); });
  }, [scene, isPaused, isOnScreen]);

  const showProgress = useCallback(({ currentTarget: video }) => {
    if (progressRef.current && video.duration) {
      progressRef.current.style.transform = `scaleX(${video.currentTime / video.duration})`;
    }
  }, []);

  return {
    scene, isPaused, stageRef, videoRef, progressRef, showProgress,
    selectScene: (index) => { setScene(index); setIsPaused(false); },
    showNextScene: () => setScene((current) => (current + 1) % sceneCount),
    togglePaused: () => setIsPaused((paused) => !paused),
  };
};
