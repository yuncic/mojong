function Leaves({ color = '#42994d' }: { color?: string }) {
  return (
    <g fill={color}>
      <path d="M99 80Q46 72 48 44Q49 20 78 38Q72 6 95 5Q121 3 115 40Q145 12 152 36Q162 67 99 80" />
      <path d="M98 80L69 49L95 65L96 27L104 65L133 44L105 81" fill="#235d3d" opacity=".3" />
    </g>
  );
}

function Cabbage() {
  return (
    <>
      <path
        fill="#70bc49"
        d="M25 176Q-4 148 14 113Q-2 76 37 65Q37 28 73 36Q100 7 129 38Q167 27 171 69Q204 82 185 119Q200 155 170 180Z"
      />
      <path fill="#c5ea70" d="M33 173C26 93 57 55 100 55S176 100 166 180Z" />
      <path
        fill="#96d64d"
        d="M10 109Q26 86 54 118Q58 155 118 179L34 184Q10 163 10 109M188 108Q168 93 150 120Q144 146 81 181L167 184Q195 151 188 108"
      />
      <path
        d="M31 135L81 176M170 135L131 175"
        stroke="#ceef79"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M67 79Q77 69 87 69" stroke="#eaffaa" strokeWidth="8" strokeLinecap="round" />
    </>
  );
}
function Carrot() {
  return (
    <>
      <Leaves />
      <path fill="#ff8b38" d="M44 186C8 84 49 63 99 63S188 85 155 186Z" />
      <path fill="#f47529" d="M34 148Q77 182 164 145L156 186H43Z" />
      <path
        stroke="#dc6326"
        strokeWidth="6"
        strokeLinecap="round"
        d="M36 107h16M142 155h18M154 94h9"
      />
      <path stroke="#ffbf70" strokeWidth="9" strokeLinecap="round" d="M62 86q10-8 23-8" />
    </>
  );
}
function Radish() {
  return (
    <>
      <Leaves color="#77be43" />
      <path fill="#fffdf0" d="M40 184Q-5 66 99 65Q205 63 160 184Z" />
      <path fill="#f3e9cc" d="M31 153Q79 187 168 145L160 185H40Z" />
      <path
        fill="#aee66c"
        d="M28 117Q27 63 99 63Q166 63 171 110Q156 87 143 94Q121 108 104 92Q80 111 65 94Q48 87 28 117"
      />
    </>
  );
}
function Tomato() {
  return (
    <>
      <path fill="#ff6853" d="M31 185C-11 139 14 52 98 63C177 42 211 135 170 186Z" />
      <path fill="#ef503e" d="M17 146Q88 189 183 142L171 186H31Z" />
      <path
        fill="#399852"
        d="M100 65Q91 31 60 35L77 59Q47 51 41 80L88 74Q76 81 80 99Q103 95 112 74L151 86Q151 67 124 61L136 41Q114 39 100 65"
      />
      <path
        d="M37 109q3-9 11-13"
        fill="none"
        stroke="#ffa585"
        strokeWidth="10"
        strokeLinecap="round"
      />
    </>
  );
}
const shapes = { 배추: Cabbage, 당근: Carrot, 무: Radish, 토마토: Tomato };

export type VegetableName = keyof typeof shapes;
export function Vegetable({ name }: { name: VegetableName }) {
  const Body = shapes[name];
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <Body />
      <g
        transform={name === '배추' ? 'translate(100 114)' : 'translate(100 124)'}
        fill="#293b28"
        strokeLinecap="round"
      >
        <ellipse cx="-27" rx="6" ry="9" />
        {name === '당근' ? (
          <path d="M20 -4L32 0L20 5" fill="none" stroke="#293b28" strokeWidth="6" />
        ) : (
          <ellipse cx="27" rx="6" ry="9" />
        )}
        <g fill={name === '토마토' || name === '당근' ? '#ef5143' : '#ff9991'}>
          <ellipse cx="-43" cy="13" rx="11" ry="6" />
          <ellipse cx="43" cy="13" rx="11" ry="6" />
        </g>
        {name === '무' ? (
          <ellipse cy="10" rx="6" ry="7" />
        ) : (
          <path d="M-8 8Q0 20 8 8" fill="none" stroke="#293b28" strokeWidth="5" />
        )}
      </g>
      <path
        fill="#98603d"
        d="M3 188Q15 164 39 171Q59 158 76 174Q93 181 119 173Q144 157 157 171Q190 165 197 188Q103 202 3 188"
      />
      <path
        fill="#bf8049"
        d="M3 188Q15 164 39 171Q59 158 76 174L46 179L27 177ZM120 173Q144 157 157 171Q181 165 193 182L161 177Z"
      />
    </svg>
  );
}
