/** Generated from the user's sendsei-fall.html (ids prefixed with `p`, no wall panel: transparent, holds fade at the edges; colors as --ss-* tokens). */
export const fallSvg = (p: string) => `<defs>
    <!-- edge fade: the holds dissolve over the outer 15 % instead of ending at a wall edge -->
    <linearGradient id="${p}fadeVg" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="500"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="${p}fadeV" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><rect width="400" height="520" fill="url(#${p}fadeVg)"/></mask>
    <linearGradient id="${p}fadeHg" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="360" y2="0"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="${p}fadeH" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><rect width="400" height="520" fill="url(#${p}fadeHg)"/></mask>
    <path id="${p}jug"  d="M-12,-4 q6,-10 16,-6 q10,4 8,12 q-6,8 -16,6 q-10,-3 -8,-12z"/>
    <path id="${p}chip" d="M-8,-3 q5,-7 11,-4 q7,3 5,8 q-4,5 -11,4 q-7,-2 -5,-8z"/>
    <path id="${p}blob" d="M-10,-6 q8,-8 16,-2 q8,6 2,12 q-8,6 -16,0 q-8,-4 -2,-10z"/>
    <path id="${p}star" d="M0,-6 L1.8,-1.8 L6,0 L1.8,1.8 L0,6 L-1.8,1.8 L-6,0 L-1.8,-1.8 Z"/>
  </defs>
  <g mask="url(#${p}fadeV)"><g mask="url(#${p}fadeH)">
    <g style="fill:var(--ss-decor);stroke:var(--ss-decor-line)" stroke-width="1.5">
      <use href="#${p}blob" transform="translate(80,60) rotate(20)"/><use href="#${p}blob" transform="translate(320,80) rotate(80)"/>
      <use href="#${p}blob" transform="translate(100,150) rotate(140)"/><use href="#${p}blob" transform="translate(300,170) rotate(10)"/>
      <use href="#${p}blob" transform="translate(76,250) rotate(60)"/><use href="#${p}blob" transform="translate(326,240) rotate(110)"/>
      <use href="#${p}blob" transform="translate(90,340) rotate(30)"/><use href="#${p}blob" transform="translate(310,330) rotate(160)"/>
      <use href="#${p}blob" transform="translate(200,40) rotate(90)"/><use href="#${p}blob" transform="translate(150,90) rotate(40)"/>
      <use href="#${p}blob" transform="translate(250,100) rotate(130)"/><use href="#${p}blob" transform="translate(200,320) rotate(70)"/>
    </g>
    <g style="stroke:var(--ss-line);filter:drop-shadow(0 0 4px rgba(142,227,255,.9))" fill="#8EE3FF" stroke-width="2.5" stroke-linejoin="round">
      <use href="#${p}jug" transform="translate(152,198) rotate(15)"/>
      <use href="#${p}jug" transform="translate(248,188) rotate(-20)"/>
      <use href="#${p}chip" transform="translate(170,279) rotate(-10)"/>
      <use href="#${p}chip" transform="translate(230,271) rotate(20)"/>
      <use href="#${p}jug" transform="translate(196,120) rotate(5)"/>
    </g>
  </g></g>
  <g>
    <ellipse id="${p}shadow" cx="200" cy="453" rx="40" ry="5" style="fill:var(--ss-shadow)" opacity=".18"/>
    <g id="${p}pad">
      <rect x="78" y="450" width="244" height="46" rx="14" style="fill:var(--ss-pad);stroke:var(--ss-line)" stroke-width="3.5"/>
      <rect x="84" y="455" width="232" height="8" rx="4" fill="#8EE3FF" opacity=".9"/>
      <line x1="200" y1="466" x2="200" y2="492" style="stroke:var(--ss-line)" stroke-width="2" opacity=".6"/>
    </g>
    <g id="${p}dust" style="fill:var(--ss-dust);stroke:var(--ss-decor-line)" stroke-width="1.5"></g>
  </g>
  <g id="${p}sensei">
    <g id="${p}limbs" stroke-linecap="round" fill="none"></g>
    <g id="${p}body">
      <path d="M-18,32 Q-28,58 -22,70 Q0,78 22,70 Q28,58 18,32 Z" fill="#0A3E58" style="stroke:var(--ss-figure-line)" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M-9,32 L0,48 L9,32 Z" fill="#fff" stroke="#06283A" stroke-width="2" stroke-linejoin="round"/>
      <ellipse cx="0" cy="3" rx="44" ry="41" fill="#fde6d6" style="stroke:var(--ss-figure-line)" stroke-width="3.5"/>
      <ellipse cx="-30" cy="22" rx="7" ry="4.5" fill="#f6a5a5"/>
      <ellipse cx="30" cy="22" rx="7" ry="4.5" fill="#f6a5a5"/>
      <g fill="none" stroke-linecap="round">
        <path d="M-27,5 Q-19,-2 -11,2" stroke="#06283A" stroke-width="11"/>
        <path d="M27,5 Q19,-2 11,2" stroke="#06283A" stroke-width="11"/>
        <path d="M-27,5 Q-19,-2 -11,2" stroke="#fff" stroke-width="6"/>
        <path d="M27,5 Q19,-2 11,2" stroke="#fff" stroke-width="6"/>
      </g>
      <g id="${p}eyesOpen"><g class="ss-eyes">
        <ellipse cx="-16" cy="15" rx="6.5" ry="8.5" fill="#06283A"/>
        <ellipse cx="16" cy="15" rx="6.5" ry="8.5" fill="#06283A"/>
        <circle cx="-14" cy="11.5" r="2.8" fill="#fff"/><circle cx="18" cy="11.5" r="2.8" fill="#fff"/>
        <circle cx="-18" cy="18.5" r="1.3" fill="#fff"/><circle cx="14" cy="18.5" r="1.3" fill="#fff"/>
      </g></g>
      <g id="${p}eyesShock" style="display:none">
        <circle cx="-16" cy="14" r="8" fill="#fff" stroke="#06283A" stroke-width="3"/>
        <circle cx="16" cy="14" r="8" fill="#fff" stroke="#06283A" stroke-width="3"/>
        <circle cx="-16" cy="14" r="3" fill="#06283A"/><circle cx="16" cy="14" r="3" fill="#06283A"/>
      </g>
      <g id="${p}eyesSqueeze" style="display:none" fill="none" stroke="#06283A" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M-23,9 L-11,15 L-23,21"/><path d="M23,9 L11,15 L23,21"/>
      </g>
      <g id="${p}eyesDizzy" style="display:none" fill="none" stroke="#06283A" stroke-width="2.4" stroke-linecap="round">
        <path id="${p}spiralL" d="M-16,15 m-6,0 a6,6 0 1,1 6,6 a4,4 0 1,1 -4,-4 a2,2 0 1,1 2,2"/>
        <path id="${p}spiralR" d="M16,15 m-6,0 a6,6 0 1,1 6,6 a4,4 0 1,1 -4,-4 a2,2 0 1,1 2,2"/>
      </g>
      <g id="${p}eyesHappy" style="display:none" fill="none" stroke="#06283A" stroke-width="3.5" stroke-linecap="round">
        <path d="M-22,17 Q-16,9 -10,17"/><path d="M10,17 Q16,9 22,17"/>
      </g>
      <path class="ss-beard" d="M-15,28 Q-19,48 0,64 Q19,48 15,28 Z" fill="#fff" stroke="#06283A" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0,25 C-6,19 -18,19 -24,26 C-28,31 -24,36 -19,33 C-12,33 -6,32 0,30 C6,32 12,33 19,33 C24,36 28,31 24,26 C18,19 6,19 0,25 Z" fill="#fff" stroke="#06283A" stroke-width="3" stroke-linejoin="round"/>
      <ellipse id="${p}mouthO" cx="0" cy="37" rx="3.5" ry="4.5" fill="#06283A" style="display:none"/>
    </g>
    <g id="${p}hat">
      <path d="M-74,-4 Q-38,-31 -4,-55 Q0,-58 4,-55 Q38,-31 74,-4 Q72,4 62,2 Q0,9 -62,2 Q-72,4 -74,-4 Z" fill="#0A3E58" style="stroke:var(--ss-figure-line)" stroke-width="3.5" stroke-linejoin="round"/>
      <g fill="none" stroke="#2C6684" stroke-width="2" stroke-linecap="round">
        <path d="M-19,-41 Q0,-36 19,-41"/><path d="M-40,-26 Q0,-17 40,-26"/><path d="M-60,-11 Q0,0 60,-11"/>
      </g>
      <path d="M-66,-3 Q0,7 66,-3" fill="none" style="stroke:var(--ss-figure-line)" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="-24" cy="-33" rx="11" ry="4" transform="rotate(-35 -24 -33)" fill="#fff"/>
      <circle cx="-9" cy="-46" r="2.6" fill="#fff"/>
      <circle cx="-44" cy="-15" r="2" fill="#8EE3FF"/>
    </g>
    <path id="${p}sweat" d="M0,-7 Q6,2 0,5 Q-6,2 0,-7Z" fill="#8EE3FF" style="stroke:var(--ss-figure-line)" stroke-width="1.5" opacity="0"/>
    <g id="${p}bang" opacity="0">
      <rect x="-4" y="-18" width="8" height="18" rx="4" fill="#8EE3FF" style="stroke:var(--ss-figure-line)" stroke-width="2.5"/>
      <circle cx="0" cy="7" r="4" fill="#8EE3FF" style="stroke:var(--ss-figure-line)" stroke-width="2.5"/>
    </g>
    <g id="${p}stars" fill="#8EE3FF" style="stroke:var(--ss-figure-line)" stroke-width="1.5" stroke-linejoin="round"></g>
    <path style="stroke:var(--ss-figure-line);filter:drop-shadow(0 0 4px rgba(142,227,255,.9))" id="${p}heart" d="M0,4 C-10,-4 -8,-12 -3,-12 C-1,-12 0,-10 0,-9 C0,-10 1,-12 3,-12 C8,-12 10,-4 0,4 Z"
      fill="#8EE3FF" stroke-width="2" stroke-linejoin="round" opacity="0"
     />
  </g>`
