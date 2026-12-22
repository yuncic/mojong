import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { chapters } from './story';

gsap.registerPlugin(ScrollTrigger);
export const duration = 10;

export function useScrollStory() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  useLayoutEffect(() => {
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
    return () => media.revert();
  }, []);
  return { track, stage, time };
}
