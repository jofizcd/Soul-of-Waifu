<svg viewBox="-98 0 196 32" width="196" height="32" class="max-w-full -my-1 pointer-events-none" aria-hidden="true">
  <defs>
    <linearGradient id="noel-velvet" x2="0.22" y2="1">
      <stop stop-color="#ff7980"/><stop offset=".34" stop-color="#d62e4b"/>
      <stop offset=".8" stop-color="#951831"/><stop offset="1" stop-color="#ec495b"/>
    </linearGradient>
    <radialGradient id="noel-brass" cx=".35" cy=".28" r=".75">
      <stop stop-color="#fffad6"/><stop offset=".45" stop-color="#ffcd69"/>
      <stop offset=".86" stop-color="#be7527"/><stop offset="1" stop-color="#f8ce81"/>
    </radialGradient>
  </defs>
  {#each [1,-1] as side}
    <g transform="scale({side} 1)">
      <path d="M5 15Q52 19 95 8" stroke="#ad995a" fill="none" stroke-width=".8"/>
      {#each [0,1,2,3,4,5,6,7,8] as i}
        <g transform="translate({11+i*7} {16-i*i*.06}) rotate({-i*1.1}) scale({1-i*.045})">
          <path fill="#185947" d="M0 1Q6 -8 19 -9L10 -3 25 -4 13 1 22 5 10 4 15 10Q6 8 0 1"/>
          <path fill="none" stroke="#63a684" stroke-width=".9" d="M0 1 15 -7M1 1 20 -3M1 1 17 4M2 1 12 8"/>
          <path fill="none" stroke="#bce2cc" stroke-width=".7" d="M9 -4 15 -7M14 -2 20 -3"/>
        </g>
      {/each}
      {#each [23,51] as x}
        <circle cx={x} cy="15" r="3" fill="url(#noel-velvet)"/>
        <circle cx={x+4} cy="12" r="2.6" fill="url(#noel-velvet)"/>
        <circle cx={x+5} cy="17" r="2.5" fill="url(#noel-velvet)"/>
      {/each}
      <circle cx="39" cy="17" r="4.6" fill="url(#noel-brass)"/>
      <path d="M72 6 73 10 77 11 73 12 72 16 71 12 67 11 71 10Z" fill="#ffdb93"/>
      <path d="M1 12Q4 19 18 24L12 25 11 31Q4 25 1 12" fill="url(#noel-velvet)"/>
      <path d="M0 13Q18 -6 17 11T0 15" fill="url(#noel-velvet)" stroke="#ff9b80" stroke-width=".5"/>
      <path d="M2 14Q20 9 14 16Q12 18 2 14" fill="#6a1028"/>
    </g>
  {/each}
  <circle cy="14" r="4.3" fill="url(#noel-brass)"/>
</svg>
