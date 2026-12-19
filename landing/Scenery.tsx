import s from './Scenery.module.css';

function Cloud({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 80" className={className}>
      <path
        fill="white"
        d="M14 78Q-13 77 13 58Q27 46 56 50C60 -4 138 -20 156 34Q197 15 207 56Q239 52 238 73Q235 78 212 78Z"
      />
    </svg>
  );
}
function Sun() {
  return (
    <svg className={s.sun} viewBox="0 0 160 160" fill="#ffc348">
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          transform={`rotate(${i * 30} 80 80)`}
          x="76"
          y="1"
          width="8"
          height="18"
          rx="4"
        />
      ))}
      <circle cx="80" cy="80" r="53" fill="#ffda61" />
      <g transform="rotate(12 80 80)" fill="#674525">
        <ellipse cx="62" cy="79" rx="4" ry="6" />
        <ellipse cx="98" cy="79" rx="4" ry="6" />
        <path
          d="M74 86q6 9 12 0"
          stroke="#674525"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="49" cy="88" rx="8" ry="5" fill="#ffa361" />
        <ellipse cx="111" cy="88" rx="8" ry="5" fill="#ffa361" />
      </g>
    </svg>
  );
}
function Bee() {
  return (
    <svg className={s.bee} viewBox="0 0 190 110">
      <path
        d="M0 91C58 134 103 24 57 40S79 116 143 57"
        fill="none"
        stroke="#779b85"
        strokeWidth="2.2"
        strokeDasharray="5 7"
        strokeLinecap="round"
      />
      <g transform="translate(157 44) rotate(-24)">
        <path fill="white" d="M-4 -9C-45 -41 -1 -50 0 -15C8 -50 41 -25 6 -8Z" />
        <ellipse rx="24" ry="16" fill="#503e30" />
        <path
          d="M-12 -14q-6 14 0 28M2 -15q-6 15 0 30"
          fill="none"
          stroke="#ffcb40"
          strokeWidth="8"
        />
        <circle cx="15" cy="-2" r="2.6" fill="white" />
      </g>
    </svg>
  );
}
function Flowers({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#539f42" d="M0 32Q-29 32 -24 11Q-7 12 0 30Q11 7 25 14Q24 30 0 32" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} transform={`rotate(${a})`} cy="-11" rx="8" ry="11" fill="#fffef0" />
      ))}
      <circle r="8" fill="#ffc337" />
    </g>
  );
}
function Hills() {
  return (
    <svg className={s.hills} viewBox="0 0 1440 400" preserveAspectRatio="none">
      <path fill="#c9e99a" d="M0 75Q172 17 427 169T909 152Q1235 -34 1440 98V400H0Z" />
      <path fill="#aede77" d="M0 135Q116 73 348 158T893 180Q1197 68 1440 130V400H0Z" />
      <g fill="#fff4cd" stroke="#e5c990" strokeWidth="3" transform="translate(-18 83) rotate(9)">
        <rect x="0" y="38" width="321" height="18" />
        {[0, 54, 108, 162, 216, 270].map((x) => (
          <path key={x} transform={`translate(${x})`} d="M0 111V10L15 0L30 10V111Z" />
        ))}
      </g>
      <path
        fill="#86c856"
        d="M0 140Q55 110 87 149Q142 97 182 173Q211 144 253 184Q739 125 1170 179Q1188 120 1258 145Q1325 66 1387 133Q1410 112 1440 113V400H0Z"
      />
      <path fill="#9dd655" d="M0 207Q489 113 859 168T1440 175V400H0Z" />
      {[38, 173, 284, 1119, 1256, 1386, 98, 1294, 1354].map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${169 + ((i * 11) % 37)})`}
          d="M0 0l-7-10m19 9l6-11"
          stroke="#70b441"
          strokeWidth="5"
          strokeLinecap="round"
        />
      ))}
      <path fill="#d9965d" d="M0 275Q715 168 1440 275V400H0Z" />
      <path fill="#efb879" d="M0 273Q715 168 1440 273V290Q710 191 0 290Z" />
      <Flowers x={105} y={232} />
      <Flowers x={1332} y={196} />
      <Flowers x={1390} y={218} />
      {Array.from({ length: 48 }, (_, i) => (
        <ellipse
          key={i}
          cx={(i * 163) % 1440}
          cy={294 + ((i * 31) % 106)}
          rx={4 + (i % 6)}
          ry={2 + (i % 3)}
          fill={i % 2 ? '#bf7947' : '#efb577'}
        />
      ))}
    </svg>
  );
}
export function Scenery() {
  return (
    <div aria-hidden="true" className={s.scene}>
      <Cloud className={s.left} />
      <Cloud className={s.right} />
      <Cloud className={s.tiny} />
      <Sun />
      <Bee />
      <Hills />
    </div>
  );
}
