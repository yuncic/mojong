import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { chapters } from './story';

gsap.registerPlugin(ScrollTrigger);
export const duration = 10;

function preserveStoryPosition(track: HTMLElement, stage: HTMLElement) {
  const measureTravel = () => track.offsetHeight - stage.offsetHeight;
  let travel = measureTravel();
  let position = window.scrollY;

  function rememberPosition() {
    // Chrome can clamp the scroll offset before delivering the resize notification.
    if (measureTravel() === travel) position = window.scrollY;
  }

  const observer = new ResizeObserver(() => {
    const nextTravel = measureTravel();
    if (nextTravel === travel || nextTravel <= 0) return;
    const previousTravel = travel;
    travel = nextTravel;
    // The story starts at scrollY 0. Leave the FAQ and footer to browser anchoring.
    if (previousTravel > 0 && position > 0 && position <= previousTravel) {
      window.scrollTo({ top: (position / previousTravel) * travel, behavior: 'instant' });
    }
    position = window.scrollY;
    ScrollTrigger.refresh();
  });
  observer.observe(track);
  observer.observe(stage);
  window.addEventListener('scroll', rememberPosition, { passive: true });
  return () => {
    observer.disconnect();
    window.removeEventListener('scroll', rememberPosition);
  };
}

export function useScrollStory() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  useLayoutEffect(() => {
    const stopTracking = preserveStoryPosition(track.current!, stage.current!);
    const media = gsap.matchMedia();
    media.add(
      {
        motion: '(prefers-reduced-motion: no-preference)',
        reduced: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const reduced = context.conditions?.reduced;
        const clock = { time: 0 };
        gsap.to(clock, {
          time: duration,
          ease: 'none',
          scrollTrigger: {
            trigger: track.current,
            start: () => `top ${track.current!.offsetTop}`,
            end: () => `+=${track.current!.offsetHeight - stage.current!.offsetHeight}`,
            scrub: reduced ? true : 0.32,
          },
          onUpdate() {
            if (!reduced) {
              setTime(clock.time);
              return;
            }
            const nearest = chapters.reduce((best, chapter) =>
              Math.abs(chapter.at - clock.time) < Math.abs(best.at - clock.time) ? chapter : best,
            );
            setTime(nearest.at);
          },
        });
      },
    );
    return () => {
      stopTracking();
      media.revert();
    };
  }, []);
  return { track, stage, time };
}
