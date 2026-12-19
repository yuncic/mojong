import { Vegetable } from '@/shared/Vegetable';
import type { Character } from './characters';
function Face({ wink = false, talking = false }: { wink?: boolean; talking?: boolean }) {
  return (
    <g fill="#283e34">
      <ellipse cx="-10" rx="2.7" ry="3.9" />
      {wink ? (
        <path d="M7 1q3-5 7-1" stroke="#283e34" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <ellipse cx="10" rx="2.7" ry="3.9" />
      )}
      {talking ? (
        <ellipse cy="6" rx="3" ry="4" />
      ) : (
        <path
          d="M-3 4q3 4 6 0"
          stroke="#283e34"
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />
      )}
      <g fill="#ff8c84" opacity=".65">
        <ellipse cx="-16" cy="5" rx="4" ry="2.4" />
        <ellipse cx="16" cy="5" rx="4" ry="2.4" />
      </g>
    </g>
  );
}

function Stem() {
  return (
    <g>
      <path fill="#478e54" d="M47 99Q43 74 50 51L56 50Q51 79 55 99Z" />
      <path fill="#71b950" d="M50 95Q26 100 19 76Q45 73 50 95" />
      <path fill="#4aab76" d="M51 90Q54 68 80 68Q74 92 51 90" />
    </g>
  );
}

export function Plant({ name, talking = false }: { name: Character; talking?: boolean }) {
  if (name === '배추' || name === '당근' || name === '무' || name === '토마토')
    return <Vegetable name={name} />;
  return (
    <svg viewBox="0 0 100 106" aria-hidden="true" focusable="false">
      <ellipse cx="50" cy="98" rx="35" ry="6" fill="#9d603d" opacity=".24" />
      {name === '새싹' ? (
        <g>
          <path d="M51 52Q43 30 55 18" stroke="#438e48" strokeWidth="5" fill="none" />
          <path fill="#55aa4e" d="M49 34Q23 39 17 15Q47 12 49 34" />
          <path fill="#8bcf3f" d="M50 28Q51 2 81 6Q78 31 50 28" />
          <path fill="#b5de54" d="M16 75C16 48 36 36 50 36S84 49 84 75Q84 99 50 99T16 75" />
          <g transform="translate(50 65) rotate(-6)">
            <Face wink talking={talking} />
          </g>
          <path fill="#85be3c" d="M19 82Q41 100 81 82Q81 99 50 99Q20 99 19 82" />
        </g>
      ) : name === '물망초' ? (
        <g>
          <Stem />
          <g fill="#79bdf0" transform="translate(50 43) rotate(10)">
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <ellipse key={angle} transform={`rotate(${angle})`} cy="-22" rx="17" ry="19" />
            ))}
            <circle r="23" fill="#fff0a5" />
            <Face talking={talking} />
          </g>
        </g>
      ) : name === '튤립' ? (
        <g>
          <Stem />
          <path
            fill="#ff8e68"
            d="M17 18Q18 11 32 24L39 30Q52 -1 58 14L67 30Q87 8 86 25L84 47Q81 75 51 76Q20 74 17 47Z"
          />
          <path fill="#ffb075" d="M17 18Q57 32 76 66Q58 83 33 71Q12 60 17 18" />
          <g transform="translate(49 49) rotate(-5)">
            <Face talking={talking} />
          </g>
        </g>
      ) : (
        <g>
          <path fill="#63b49c" d="M50 40Q44 10 80 12Q76 37 50 40" />
          <path fill="#44886d" d="M50 38Q50 17 22 16Q23 34 50 38" />
          <path fill="#ab9aea" d="M12 64C12 40 30 29 50 29S88 41 88 64Q86 99 50 99Q13 99 12 64" />
          <path fill="#7966c4" d="M32 33L43 30L46 23L55 30L69 29L61 36L63 43L49 39L37 43L40 36Z" />
          <ellipse fill="#d6cbff" cx="27" cy="47" rx="6" ry="3.5" transform="rotate(-40 27 47)" />
          <g transform="translate(51 65) rotate(6)">
            <Face talking={talking} />
          </g>
        </g>
      )}
    </svg>
  );
}
