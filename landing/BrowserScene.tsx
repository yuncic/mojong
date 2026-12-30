import { friends } from './Vegetable';
import { ease, question, fileName } from './story';
import logo from '../public/icons/128.png';
import s from './Story.module.css';

export function BrowserScene({ time }: { time: number }) {
  const active = time < 1.32 ? 0 : time < 1.93 ? 1 : 2;
  const open = ease(time, 2.22, 2.6);
  const shift = ease(time, 2.55, 3.16);
  const transfer = Math.sin(Math.PI * (ease(time, 1.07, 1.59) + ease(time, 1.68, 2.2)));
  const lift = Math.abs(transfer);
  const paste = ease(time, [0.83, 1.42, 2.02][active]!, [1.04, 1.61, 2.18][active]!);
  return (
    <div
      className={s.browser}
      aria-hidden="true"
      style={{
        opacity: ease(time, 0.1, 0.59) * (1 - ease(time, 2.87, 3.35)),
        transform: `translateX(${-shift * 21}%) translateY(${(1 - ease(time, 0.26, 0.85)) * 35}%) scale(${1 - shift * 0.19})`,
      }}
    >
      <div className={s.tabs}>
        <i />
        {friends.map((name, index) => (
          <b key={name} data-current={index === active}>
            {name}
          </b>
        ))}
      </div>
      <div className={s.toolbar}>
        <span>‹ ›</span>
        <div>{['chatgpt.com', 'gemini.google.com', 'claude.ai'][active]}</div>
        <img
          src={logo}
          alt=""
          style={{ transform: `scale(${1 + Math.sin(open * Math.PI) * 0.7})` }}
        />
      </div>
      {time >= 1.32 && (
        <div className={s.repeat} style={{ opacity: paste }}>
          <b>PDF</b>
          {fileName}
        </div>
      )}
      <div className={s.input}>
        <span
          style={{
            opacity: paste,
            background: active === 0 && paste === 1 ? '#c9e3ff' : 'transparent',
          }}
        >
          {question}
        </span>
        <b>↑</b>
      </div>
      <div className={s.keys} style={{ opacity: paste * (1 - open) }}>
        <kbd>⌘</kbd>
        <kbd>{active === 0 ? 'C' : 'V'}</kbd>
      </div>
      <div
        className={s.snippet}
        style={{
          opacity: lift,
          transform: `translate(${transfer * 10}%,${-lift * 210}%) rotate(${transfer * 4}deg)`,
        }}
      >
        {time < 1.32 ? question : fileName}
      </div>
      <svg
        className={s.cursor}
        style={{
          left: `${66 + open * 28 + (transfer > 0 ? -14 : 12) * lift}%`,
          top: `${55 - 35 * open - 50 * lift}%`,
        }}
        viewBox="0 0 40 50"
      >
        <path
          d="M3 3L35 28L21 29L29 44L21 48L14 32L4 42Z"
          fill="#173e31"
          stroke="white"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
