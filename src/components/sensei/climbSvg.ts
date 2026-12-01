/** Generated from the user's sendsei-climb.html (ids prefixed with `p`, no wall panel: transparent, holds fade at the edges; colors as --ss-* tokens). */
/** The visible area; the edge fade follows it. */
export type View = { x: number; y: number; w: number; h: number }
export const climbSvg = (p: string, v: View) => `<defs>
    <!-- edge fade: the holds dissolve over the outer 15 % instead of ending at a wall edge -->
    <linearGradient id="${p}fadeVg" gradientUnits="userSpaceOnUse" x1="0" y1="${v.y}" x2="0" y2="${v.y + v.h}"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="${p}fadeV" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><rect width="400" height="520" fill="url(#${p}fadeVg)"/></mask>
    <linearGradient id="${p}fadeHg" gradientUnits="userSpaceOnUse" x1="${v.x}" y1="0" x2="${v.x + v.w}" y2="0"><stop offset="0" stop-color="#000"/><stop offset=".15" stop-color="#fff"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="${p}fadeH" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><rect width="400" height="520" fill="url(#${p}fadeHg)"/></mask>
    <path id="${p}jug"  d="M-12,-4 q6,-10 16,-6 q10,4 8,12 q-6,8 -16,6 q-10,-3 -8,-12z"/>
    <path id="${p}chip" d="M-8,-3 q5,-7 11,-4 q7,3 5,8 q-4,5 -11,4 q-7,-2 -5,-8z"/>
    <path id="${p}blob" d="M-10,-6 q8,-8 16,-2 q8,6 2,12 q-8,6 -16,0 q-8,-4 -2,-10z"/>
  </defs>
  <g mask="url(#${p}fadeV)"><g mask="url(#${p}fadeH)">
    <g transform="translate(200,250)">
      <g id="${p}decor"></g>
      <g id="${p}route" style="stroke:var(--ss-line);filter:drop-shadow(0 0 4px rgba(142,227,255,.9))" stroke-width="2.5" stroke-linejoin="round"></g>
    </g>
  </g></g>
  <g fill="#8EE3FF" style="stroke:var(--ss-line)" stroke-width="2">
    <path class="ss-spark" d="M70,70 l4,10 l10,4 l-10,4 l-4,10 l-4,-10 l-10,-4 l10,-4z"/>
    <path class="ss-spark" d="M330,90 l3,8 l8,3 l-8,3 l-3,8 l-3,-8 l-8,-3 l8,-3z"/>
    <path class="ss-spark" d="M318,420 l3,8 l8,3 l-8,3 l-3,8 l-3,-8 l-8,-3 l8,-3z"/>
  </g>
  <g transform="translate(200,250)">
    <g id="${p}limbs" stroke-linecap="round" fill="none"></g>
    <g id="${p}body">
      <path d="M-18,32 Q-28,58 -22,70 Q0,78 22,70 Q28,58 18,32 Z" fill="#0A3E58" style="stroke:var(--ss-figure-line)" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M-9,32 L0,48 L9,32 Z" fill="#fff" stroke="#06283A" stroke-width="2" stroke-linejoin="round"/>
      <line x1="0" y1="50" x2="0" y2="70" stroke="#06283A" stroke-width="2"/>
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
        <circle cx="-14" cy="11.5" r="2.8" fill="#fff"/>
        <circle cx="18" cy="11.5" r="2.8" fill="#fff"/>
        <circle cx="-18" cy="18.5" r="1.3" fill="#fff"/>
        <circle cx="14" cy="18.5" r="1.3" fill="#fff"/>
      </g></g>
      <g id="${p}eyesHappy" style="display:none" fill="none" stroke="#06283A" stroke-width="3.5" stroke-linecap="round">
        <path d="M-22,17 Q-16,9 -10,17"/><path d="M10,17 Q16,9 22,17"/>
      </g>
      <path class="ss-beard" d="M-15,28 Q-19,48 0,64 Q19,48 15,28 Z" fill="#fff" stroke="#06283A" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0,25 C-6,19 -18,19 -24,26 C-28,31 -24,36 -19,33 C-12,33 -6,32 0,30 C6,32 12,33 19,33 C24,36 28,31 24,26 C18,19 6,19 0,25 Z" fill="#fff" stroke="#06283A" stroke-width="3" stroke-linejoin="round"/>
      <g id="${p}hat">
        <path d="M-74,-4 Q-38,-31 -4,-55 Q0,-58 4,-55 Q38,-31 74,-4 Q72,4 62,2 Q0,9 -62,2 Q-72,4 -74,-4 Z" fill="#0A3E58" style="stroke:var(--ss-figure-line)" stroke-width="3.5" stroke-linejoin="round"/>
        <g fill="none" stroke="#2C6684" stroke-width="2" stroke-linecap="round">
          <path d="M-19,-41 Q0,-36 19,-41"/>
          <path d="M-40,-26 Q0,-17 40,-26"/>
          <path d="M-60,-11 Q0,0 60,-11"/>
        </g>
        <path d="M-66,-3 Q0,7 66,-3" fill="none" style="stroke:var(--ss-figure-line)" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="-24" cy="-33" rx="11" ry="4" transform="rotate(-35 -24 -33)" fill="#fff"/>
        <circle cx="-9" cy="-46" r="2.6" fill="#fff"/>
        <circle cx="-44" cy="-15" r="2" fill="#8EE3FF"/>
      </g>
    </g>
    <g id="${p}chalk"></g>
    <g id="${p}hearts"></g>
  </g>`
