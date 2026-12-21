// Each boss's sticker: the boss itself, smiling, as a die-cut sticker (a white edge and a soft
// shadow). Drawn in SVG and sized in em, so it grows and shrinks with its font size like an emoji.
// Drawn once for the boss's 3D model and mirrored here to face the player.
export const StegoSticker = () => (
  <svg viewBox="518 100 214 144" width="1.3em" role="img" aria-label="Sneaky Stego sticker" style={{ display: "block" }}>
    <defs>
      <path id="stego-st4" d="M0,-1 L.255,-.255 L1,0 L.255,.255 L0,1 L-.255,.255 L-1,0 L-.255,-.255Z" />
      <clipPath id="stego-half">
        <polygon points="-1.2,.15 1.2,-.45 1.2,1.2 -1.2,1.2" />
      </clipPath>
      <g id="stego-eyeH">
        <circle r="1.15" fill="#2a2f45" />
        <circle r="1" fill="#ffd23f" />
        <circle cx="-.12" cy=".05" r=".58" fill="#2a2f45" />
        <circle cx="-.32" cy="-.22" r=".24" fill="#ffffff" />
      </g>
      <filter id="stego-diecut" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="8" result="grow" />
        <feFlood floodColor="#ffffff" />
        <feComposite in2="grow" operator="in" result="edge" />
        <feOffset in="grow" dx="0" dy="4" result="drop" />
        <feFlood floodColor="#1d1a3a" floodOpacity=".28" />
        <feComposite in2="drop" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="shade" />
          <feMergeNode in="edge" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <clipPath id="stego-stegoBodyClip">
        <ellipse cx="8" cy="-66" rx="86" ry="52" />
      </clipPath>
      <clipPath id="stego-stegoHeadClip">
        <ellipse cx="-106" cy="-70" rx="32" ry="25" />
      </clipPath>
      <g id="stego-stego">
        <rect x="-40" y="-46" width="26" height="44" rx="11" fill="#c96118" />
        <rect x="48" y="-46" width="26" height="44" rx="11" fill="#c96118" />
        <path d="M58,-70 C95,-78 118,-92 138,-118 C128,-86 104,-58 62,-44 Z" fill="#e57a22" />
        <path d="M108,-92 L112,-118 L120,-96 Z" fill="#e3e7f0" />
        <path d="M124,-104 L136,-128 L134,-102 Z" fill="#e3e7f0" />
        <path d="M127,-104 L150,-118 L135,-96 Z" fill="#b9c0d0" />
        <g transform="translate(-46 -110) rotate(10) scale(19)">
          <use href="#stego-st4" fill="#ffd23f" />
          <use href="#stego-st4" fill="#f0b429" clipPath="url(#stego-half)" />
          <circle r=".17" fill="#c98a12" />
        </g>
        <g transform="translate(-12 -130) rotate(-8) scale(26)">
          <use href="#stego-st4" fill="#ffd23f" />
          <use href="#stego-st4" fill="#f0b429" clipPath="url(#stego-half)" />
          <circle r=".17" fill="#c98a12" />
        </g>
        <g transform="translate(28 -130) rotate(14) scale(26)">
          <use href="#stego-st4" fill="#ffd23f" />
          <use href="#stego-st4" fill="#f0b429" clipPath="url(#stego-half)" />
          <circle r=".17" fill="#c98a12" />
        </g>
        <g transform="translate(62 -110) rotate(-6) scale(19)">
          <use href="#stego-st4" fill="#ffd23f" />
          <use href="#stego-st4" fill="#f0b429" clipPath="url(#stego-half)" />
          <circle r=".17" fill="#c98a12" />
        </g>
        <ellipse cx="8" cy="-66" rx="86" ry="52" fill="#ff9a3c" />
        <g clipPath="url(#stego-stegoBodyClip)">
          <ellipse cx="30" cy="-20" rx="110" ry="40" fill="#e57a22" />
          <ellipse cx="-20" cy="-100" rx="45" ry="20" fill="#ffbb73" />
          <rect x="-90" y="-34" width="190" height="20" fill="#ffe3b8" />
          <rect x="-90" y="-20" width="190" height="10" fill="#f2c98f" />
        </g>
        <path d="M-30,-104 Q10,-60 -6,-26" stroke="#e57a22" strokeWidth="3" fill="none" />
        <circle cx="-48" cy="-70" r="4.5" fill="#ffd23f" />
        <circle cx="40" cy="-84" r="4.5" fill="#ffd23f" />
        <circle cx="62" cy="-60" r="4.5" fill="#ffd23f" />
        <rect x="-58" y="-48" width="30" height="48" rx="12" fill="#e57a22" />
        <rect x="28" y="-48" width="30" height="48" rx="12" fill="#e57a22" />
        <rect x="-60" y="-12" width="34" height="12" rx="6" fill="#ffe3b8" />
        <rect x="26" y="-12" width="34" height="12" rx="6" fill="#ffe3b8" />
        <path d="M-62,-90 C-80,-94 -92,-86 -100,-76 L-80,-50 C-72,-56 -66,-60 -56,-58 Z" fill="#ff9a3c" />
        <ellipse cx="-106" cy="-70" rx="32" ry="25" fill="#ff9a3c" />
        <g clipPath="url(#stego-stegoHeadClip)">
          <ellipse cx="-110" cy="-44" rx="40" ry="14" fill="#ffe3b8" />
          <rect x="-150" y="-86" width="90" height="17" fill="#2b3566" />
        </g>
        <path d="M-78,-78 q10,-10 28.6,-14 q-6,9 -5.7,12 Z" fill="#1f2650" />
        <path d="M-78,-78 q12,2 30,6 q-8,6 -7.2,3 Z" fill="#2b3566" />
        <circle cx="-78" cy="-78" r="5.5" fill="#2b3566" />
      </g>
    </defs>
    <g filter="url(#stego-diecut)">
      <g transform="translate(625 214) scale(-.62 .62)">
        <use href="#stego-stego" />
        <use href="#stego-eyeH" transform="translate(-114 -78) scale(8.5)" />
        <path d="M-130,-61 q9,9 19,0" stroke="#2a2f45" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="-98" cy="-58" r="5" fill="#ff8fb1" opacity=".85" />
      </g>
    </g>
  </svg>
);

export const SwoopSticker = () => (
  <svg viewBox="533 71 186 161" width="1.3em" role="img" aria-label="Swoop sticker" style={{ display: "block" }}>
    <defs>
      <path id="swoop-st4" d="M0,-1 L.255,-.255 L1,0 L.255,.255 L0,1 L-.255,.255 L-1,0 L-.255,-.255Z" />
      <clipPath id="swoop-half">
        <polygon points="-1.2,.15 1.2,-.45 1.2,1.2 -1.2,1.2" />
      </clipPath>
      <g id="swoop-eyeH">
        <circle r="1.15" fill="#2a2f45" />
        <circle r="1" fill="#ffd23f" />
        <circle cx="-.12" cy=".05" r=".58" fill="#2a2f45" />
        <circle cx="-.32" cy="-.22" r=".24" fill="#ffffff" />
      </g>
      <filter id="swoop-diecut" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="8" result="grow" />
        <feFlood floodColor="#ffffff" />
        <feComposite in2="grow" operator="in" result="edge" />
        <feOffset in="grow" dx="0" dy="4" result="drop" />
        <feFlood floodColor="#1d1a3a" floodOpacity=".28" />
        <feComposite in2="drop" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="shade" />
          <feMergeNode in="edge" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <clipPath id="swoop-swoopBodyClip">
        <ellipse cx="2" cy="-108" rx="36" ry="27" />
      </clipPath>
      <clipPath id="swoop-swoopHeadClip">
        <circle cx="-34" cy="-136" r="23" />
      </clipPath>
      <g id="swoop-swoop">
        <path d="M14,-120 L96,-196 L74,-124 Z" fill="#f1e2c4" />
        <path d="M50,-153 L80,-181 L89,-174 L83,-153 Z" fill="#c9343a" />
        <path d="M14,-120 L96,-196" stroke="#6b3f8f" strokeWidth="4" strokeLinecap="round" />
        <path d="M24,-104 Q52,-96 72,-104" stroke="#c9438a" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M70,-104 L82,-116 L96,-104 L82,-92 Z" fill="#a8336f" />
        <path d="M-6,-90 L-10,-72 M8,-90 L8,-72" stroke="#a8336f" strokeWidth="6" strokeLinecap="round" />
        <g transform="translate(-2 -62) rotate(20) scale(13)">
          <use href="#swoop-st4" fill="#e3e7f0" />
          <use href="#swoop-st4" fill="#b9c0d0" clipPath="url(#swoop-half)" />
          <circle r=".17" fill="#8a92a6" />
        </g>
        <ellipse cx="2" cy="-108" rx="36" ry="27" fill="#ec5fa3" />
        <g clipPath="url(#swoop-swoopBodyClip)">
          <ellipse cx="14" cy="-84" rx="44" ry="16" fill="#c9438a" />
          <ellipse cx="-16" cy="-96" rx="20" ry="14" fill="#ffd1e6" />
        </g>
        <circle cx="18" cy="-114" r="3.5" fill="#ffd23f" />
        <path d="M-30,-150 L6,-180 L-12,-140 Z" fill="#a8336f" />
        <circle cx="-34" cy="-136" r="23" fill="#ec5fa3" />
        <g clipPath="url(#swoop-swoopHeadClip)">
          <rect x="-70" y="-150" width="60" height="16" fill="#2b3566" />
          <ellipse cx="-24" cy="-116" rx="24" ry="9" fill="#c9438a" />
        </g>
        <path d="M-12,-142 q10,-10 26,-14 q-6,9 -5.2,12 Z" fill="#1f2650" />
        <path d="M-12,-142 q12,2 27.3,6 q-8,6 -6.5,3 Z" fill="#2b3566" />
        <circle cx="-12" cy="-142" r="5.5" fill="#2b3566" />
        <path d="M-52,-134 L-106,-126 L-52,-117 Z" fill="#ff9a3c" />
        <path d="M-52,-126 L-106,-126 L-52,-117 Z" fill="#e57a22" />
      </g>
      <g id="swoop-swoopWing">
        <path d="M2,-116 L-58,-206 L32,-152 Z" fill="#fff4e0" />
        <path d="M-22,-152 L-40,-179 L-10,-177 L8,-166 Z" fill="#e5484d" />
        <path d="M2,-116 L-58,-206 M2,-116 L32,-152" stroke="#6b3f8f" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="-58" cy="-206" r="5" fill="#ffd23f" />
      </g>
    </defs>
    <g filter="url(#swoop-diecut)">
      <g transform="translate(622 250) scale(-.78 .78)">
        <use href="#swoop-swoop" />
        <use href="#swoop-eyeH" transform="translate(-40 -142) scale(8)" />
        <circle cx="-26" cy="-124" r="4.5" fill="#ff8fb1" opacity=".85" />
        <use href="#swoop-swoopWing" />
      </g>
    </g>
  </svg>
);

export const ChompSticker = () => (
  <svg viewBox="526 70 190 176" width="1.3em" role="img" aria-label="Master Chomp sticker" style={{ display: "block" }}>
    <defs>
      <path id="chomp-st4" d="M0,-1 L.255,-.255 L1,0 L.255,.255 L0,1 L-.255,.255 L-1,0 L-.255,-.255Z" />
      <clipPath id="chomp-half">
        <polygon points="-1.2,.15 1.2,-.45 1.2,1.2 -1.2,1.2" />
      </clipPath>
      <g id="chomp-eyeH">
        <circle r="1.15" fill="#2a2f45" />
        <circle r="1" fill="#ffd23f" />
        <circle cx="-.12" cy=".05" r=".58" fill="#2a2f45" />
        <circle cx="-.32" cy="-.22" r=".24" fill="#ffffff" />
      </g>
      <filter id="chomp-diecut" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="8" result="grow" />
        <feFlood floodColor="#ffffff" />
        <feComposite in2="grow" operator="in" result="edge" />
        <feOffset in="grow" dx="0" dy="4" result="drop" />
        <feFlood floodColor="#1d1a3a" floodOpacity=".28" />
        <feComposite in2="drop" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="shade" />
          <feMergeNode in="edge" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <clipPath id="chomp-chompBodyClip">
        <ellipse cx="14" cy="-104" rx="54" ry="64" transform="rotate(-18 14 -104)" />
      </clipPath>
      <clipPath id="chomp-chompHeadClip">
        <rect x="-112" y="-240" width="110" height="64" rx="28" />
      </clipPath>
      <g id="chomp-chomp">
        <path d="M48,-74 L64,-10 L40,-10 L30,-64 Z" fill="#23283f" />
        <rect x="32" y="-14" width="40" height="14" rx="7" fill="#23283f" />
        <path d="M54,-112 C92,-104 124,-84 150,-52 C118,-66 86,-74 48,-72 Z" fill="#30365a" />
        <path d="M-6,-224 C30,-236 60,-216 92,-226 C72,-208 36,-208 -2,-212 Z" fill="#e5484d" />
        <path d="M-6,-218 C26,-210 52,-188 84,-186 C62,-176 30,-188 -4,-208 Z" fill="#c23339" />
        <ellipse cx="14" cy="-104" rx="54" ry="64" fill="#434b70" transform="rotate(-18 14 -104)" />
        <g clipPath="url(#chomp-chompBodyClip)">
          <ellipse cx="44" cy="-60" rx="70" ry="40" fill="#30365a" />
          <ellipse cx="-24" cy="-104" rx="22" ry="50" fill="#5d6690" />
          <rect x="-60" y="-88" width="140" height="15" fill="#e5484d" transform="rotate(-8 0 -80)" />
        </g>
        <path d="M-34,-84 l-12,14 l14,-4 Z" fill="#e5484d" />
        <circle cx="30" cy="-120" r="4.5" fill="#e3e7f0" />
        <circle cx="44" cy="-100" r="4.5" fill="#e3e7f0" />
        <path d="M4,-78 C30,-86 46,-66 38,-46 L30,-12 L8,-12 L12,-46 C-2,-52 -6,-66 4,-78 Z" fill="#434b70" />
        <rect x="-4" y="-16" width="46" height="16" rx="8" fill="#30365a" />
        <rect x="-10" y="-10" width="10" height="10" rx="4" fill="#e3e7f0" />
        <rect x="2" y="-10" width="10" height="10" rx="4" fill="#e3e7f0" />
        <rect x="14" y="-10" width="10" height="10" rx="4" fill="#e3e7f0" />
        <path d="M-36,-184 C-24,-156 -8,-140 14,-142 L16,-190 Z" fill="#434b70" />
        <rect x="-112" y="-240" width="110" height="64" rx="28" fill="#434b70" />
        <g clipPath="url(#chomp-chompHeadClip)">
          <rect x="-120" y="-214" width="130" height="22" fill="#e9ecf5" />
          <rect x="-120" y="-240" width="130" height="11" fill="#e5484d" />
          <ellipse cx="-40" cy="-168" rx="80" ry="12" fill="#30365a" />
        </g>
        <circle cx="-8" cy="-232" r="7" fill="#e5484d" />
        <rect x="-108" y="-178" width="84" height="26" rx="13" fill="#30365a" />
        <rect x="-100" y="-184" width="12" height="12" rx="3" fill="#ffffff" />
        <rect x="-84" y="-184" width="12" height="12" rx="3" fill="#ffffff" />
        <rect x="-68" y="-184" width="12" height="12" rx="3" fill="#ffffff" />
        <rect x="-52" y="-184" width="12" height="12" rx="3" fill="#ffffff" />
        <path d="M-30,-128 L-50,-120 L-50,-112" stroke="#434b70" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <g transform="translate(-58 -110) rotate(15) scale(11)">
          <use href="#chomp-st4" fill="#e3e7f0" />
          <use href="#chomp-st4" fill="#b9c0d0" clipPath="url(#chomp-half)" />
          <circle r=".17" fill="#8a92a6" />
        </g>
      </g>
    </defs>
    <g filter="url(#chomp-diecut)">
      <g transform="translate(630 228) scale(-.6 .6)">
        <use href="#chomp-chomp" />
        <use href="#chomp-eyeH" transform="translate(-76 -203) scale(9.5)" />
        <circle cx="-30" cy="-187" r="5" fill="#ff8fb1" opacity=".85" />
      </g>
    </g>
  </svg>
);

export const BonkSticker = () => (
  <svg viewBox="507 139 224 96" width="1.3em" role="img" aria-label="Bonk sticker" style={{ display: "block" }}>
    <defs>
      <g id="bonk-eyeH">
        <circle r="1.15" fill="#2a2f45" />
        <circle r="1" fill="#ffd23f" />
        <circle cx="-.12" cy=".05" r=".58" fill="#2a2f45" />
        <circle cx="-.32" cy="-.22" r=".24" fill="#ffffff" />
      </g>
      <filter id="bonk-diecut" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="8" result="grow" />
        <feFlood floodColor="#ffffff" />
        <feComposite in2="grow" operator="in" result="edge" />
        <feOffset in="grow" dx="0" dy="4" result="drop" />
        <feFlood floodColor="#1d1a3a" floodOpacity=".28" />
        <feComposite in2="drop" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="shade" />
          <feMergeNode in="edge" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <clipPath id="bonk-bonkBodyClip">
        <path d="M-80,-26 C-80,-96 90,-96 90,-26 Z" />
      </clipPath>
      <clipPath id="bonk-bonkHeadClip">
        <ellipse cx="-94" cy="-42" rx="28" ry="23" />
      </clipPath>
      <g id="bonk-bonk">
        <rect x="-44" y="-36" width="24" height="34" rx="10" fill="#9e2a30" />
        <rect x="50" y="-36" width="24" height="34" rx="10" fill="#9e2a30" />
        <path d="M64,-48 C84,-52 98,-60 112,-66 L114,-54 C98,-48 84,-40 64,-34 Z" fill="#c23339" />
        <rect x="108" y="-88" width="40" height="50" rx="14" fill="#b8743a" />
        <rect x="130" y="-88" width="18" height="50" rx="9" fill="#8f5626" />
        <rect x="114" y="-87" width="5" height="48" fill="#ffd23f" />
        <rect x="136" y="-87" width="5" height="48" fill="#ffd23f" />
        <circle cx="116.5" cy="-78" r="2.2" fill="#c98a12" />
        <circle cx="116.5" cy="-63" r="2.2" fill="#c98a12" />
        <circle cx="116.5" cy="-48" r="2.2" fill="#c98a12" />
        <ellipse cx="148" cy="-63" rx="9" ry="24" fill="#fff4e0" stroke="#ffd23f" strokeWidth="3" />
        <path d="M-80,-26 C-80,-96 90,-96 90,-26 Z" fill="#e5484d" />
        <g clipPath="url(#bonk-bonkBodyClip)">
          <ellipse cx="30" cy="-20" rx="100" ry="24" fill="#c23339" />
          <ellipse cx="-20" cy="-78" rx="40" ry="12" fill="#ff7276" />
        </g>
        <g fill="#ffe3b8">
          <circle cx="-46" cy="-52" r="8" />
          <circle cx="-20" cy="-64" r="9" />
          <circle cx="10" cy="-66" r="9" />
          <circle cx="40" cy="-62" r="9" />
          <circle cx="66" cy="-52" r="8" />
          <circle cx="-30" cy="-38" r="7" />
          <circle cx="0" cy="-46" r="8" />
          <circle cx="28" cy="-46" r="8" />
          <circle cx="54" cy="-36" r="7" />
        </g>
        <g fill="#f2c98f">
          <circle cx="-44" cy="-50" r="3.6" />
          <circle cx="-18" cy="-62" r="4" />
          <circle cx="12" cy="-64" r="4" />
          <circle cx="42" cy="-60" r="4" />
          <circle cx="68" cy="-50" r="3.6" />
          <circle cx="-28" cy="-36" r="3.2" />
          <circle cx="2" cy="-44" r="3.6" />
          <circle cx="30" cy="-44" r="3.6" />
          <circle cx="56" cy="-34" r="3.2" />
        </g>
        <rect x="-60" y="-38" width="28" height="38" rx="11" fill="#c23339" />
        <rect x="34" y="-38" width="28" height="38" rx="11" fill="#c23339" />
        <ellipse cx="-94" cy="-42" rx="28" ry="23" fill="#e5484d" />
        <g clipPath="url(#bonk-bonkHeadClip)">
          <rect x="-130" y="-58" width="80" height="14" fill="#2b3566" />
          <ellipse cx="-98" cy="-20" rx="34" ry="10" fill="#c23339" />
        </g>
        <path d="M-70,-52 q10,-10 26,-14 q-6,9 -5.2,12 Z" fill="#1f2650" />
        <path d="M-70,-52 q12,2 27.3,6 q-8,6 -6.5,3 Z" fill="#2b3566" />
        <circle cx="-70" cy="-52" r="5.5" fill="#2b3566" />
      </g>
    </defs>
    <g filter="url(#bonk-diecut)">
      <g transform="translate(628 214) scale(-.68 .68)">
        <use href="#bonk-bonk" />
        <use href="#bonk-eyeH" transform="translate(-102 -51) scale(7.5)" />
        <path d="M-117,-34 q8,8 16,0" stroke="#2a2f45" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="-84" cy="-32" r="4.5" fill="#ff8fb1" opacity=".85" />
      </g>
    </g>
  </svg>
);


// Big Boss Boomer's sticker: his head and loudspeaker sail, grumpy-silly, as a die-cut sticker.
export const BoomerSticker = () => (
  <svg viewBox="0 0 220 170" width="1.3em" role="img" aria-label="Big Boss Boomer sticker" style={{ display: "block" }}>
    <defs>
      <filter id="boomer-diecut" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="6" result="grow" />
        <feFlood floodColor="#ffffff" />
        <feComposite in2="grow" operator="in" result="edge" />
        <feOffset in="grow" dx="0" dy="3" result="drop" />
        <feFlood floodColor="#1d1a3a" floodOpacity=".28" />
        <feComposite in2="drop" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="shade" />
          <feMergeNode in="edge" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <g filter="url(#boomer-diecut)">
      <path d="M96,100 C96,40 120,14 150,12 C176,12 194,40 196,100 Z" fill="#ffb04d" stroke="#7a3a1c" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="132" cy="62" r="22" fill="#2d2f3a" stroke="#7a3a1c" strokeWidth="3" />
      <circle cx="132" cy="62" r="8" fill="#f0d060" />
      <circle cx="170" cy="76" r="15" fill="#2d2f3a" stroke="#7a3a1c" strokeWidth="3" />
      <circle cx="170" cy="76" r="5" fill="#f0d060" />
      <rect x="20" y="64" width="116" height="74" rx="30" fill="#f08a4b" stroke="#7a3a1c" strokeWidth="4" />
      <path d="M22,112 L136,112 L136,126 Q128,138 110,138 L40,138 Q24,134 22,112 Z" fill="#d46a2d" stroke="#7a3a1c" strokeWidth="4" strokeLinejoin="round" />
      <path d="M32,114 l6,10 6,-10 6,10 6,-10 6,10 6,-10" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="44" cy="92" r="13" fill="#2a2f45" />
      <circle cx="44" cy="92" r="11" fill="#ffd23f" />
      <circle cx="42" cy="93" r="6" fill="#2a2f45" />
      <circle cx="39" cy="89" r="2.6" fill="#ffffff" />
      <path d="M28,76 L58,84" stroke="#7a3a1c" strokeWidth="5" strokeLinecap="round" />
      <circle cx="26" cy="104" r="3" fill="#7a3a1c" />
    </g>
  </svg>
);
