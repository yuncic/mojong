import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { stops } from './story';

gsap.registerPlugin(ScrollTrigger);
export const duration = 14.3;

function preserveStoryPosition(track: HTMLElement, stage: HTMLElement) {
  const measureTravel = () =>
    track.getBoundingClientRect().height - stage.getBoundingClientRect().height;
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
      // Avoid multiplying the browser's pixel rounding when rotating from landscape.
      const anchor = stops.find(
        ({ at }) => Math.abs(position - (previousTravel * at) / duration) <= 1,
      );
      const fraction = anchor ? anchor.at / duration : position / previousTravel;
      window.scrollTo({ top: fraction * travel, behavior: 'instant' });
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
            const nearest = stops.reduce((best, chapter) =>
              Math.abs(chapter.at - clock.time) < Math.abs(best.at - clock.time) ? chapter : best,
            );
            setTime(nearest.at);
          },
        });
      },
    );
    // React가 장면을 만든 뒤 처음 방문한 링크의 위치를 맞춘다.
    const target = document.getElementById(window.location.hash.slice(1));
    if (target && window.scrollY === 0) {
      target.scrollIntoView({ behavior: 'instant' });
    }

    return () => {
      stopTracking();
      media.revert();
    };
  }, []);
  return { track, stage, time };
}
