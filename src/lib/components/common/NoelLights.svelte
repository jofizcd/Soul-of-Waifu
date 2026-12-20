<script lang="ts">
  let width = $state(0);
  const count = $derived(Math.max(1, Math.round(width / 216)));
  const colors = ['#ffc46c','#ff7876','#fff0bd','#67e3cb','#ffe1a0','#ff757c','#ffd36c'];
</script>

<div class="strand" bind:clientWidth={width} aria-hidden="true">
  {#each Array(count) as _, bay}
    <svg viewBox="0 0 216 34" preserveAspectRatio="none">
      <path d="M-1 0Q108 27.5 217 0" fill="none" stroke="#041916" stroke-width="2.5"/>
      <path d="M-1 0Q108 27.5 217 0" fill="none" stroke="#b09a5e" stroke-width=".75"/>
      {#each colors as _, i}
        {@const x = 18 + i * 30}
        {@const y = 55 * (x / 216) * (1 - x / 216)}
        {@const color = colors[(i + bay * 2) % colors.length]}
        <g transform="translate({x} {y}) rotate({(3-i)*5})">
          <path d="M0 0v4" stroke="#ae9161" stroke-width="1.5"/>
          <path d="M-2 3h4v3h-4z" fill="#c6a262"/>
          <g class="bulb" style:color={i === 3 ? '#ffcd72' : color} style:animation-delay={-(i*1.17+bay*0.8)+'s'}>
            {#if i === 3}
              <path d="M0 3 2 8 7 9 3 12 4 17 0 14 -4 17 -3 12 -7 9 -2 8Z" fill="#ffd275" stroke="#fff1ce" stroke-width=".65"/>
            {:else}
              <ellipse cy="8" rx="3.1" ry="4.3" fill="currentColor"/>
              <ellipse cx="-1" cy="7" rx=".8" ry="1.7" fill="#fff9dc"/>
            {/if}
          </g>
        </g>
      {/each}
      {#each [0,216] as edge}
        <g transform="translate({edge} 2)">
          {#each [-1,1] as side}
            <g transform="scale({side} 1)">
              <path d="M0 0 16 6 9 6 11 10 4 6 3 10Z" fill="#428d68"/>
              <path d="M0 0 12 6" stroke="#9ccfa2" stroke-width=".7"/>
            </g>
          {/each}
          <circle cy="4" r="3" fill="#cb364a"/><circle cx="-1" cy="3" r="1" fill="#ffb5a2"/>
        </g>
      {/each}
    </svg>
  {/each}
</div>

<style>
  .strand { display:flex; flex:1; height:100%; min-width:0; overflow:hidden; pointer-events:none; mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent) }
  svg { flex:1; min-width:0; height:100%; }
  .bulb { filter:drop-shadow(0 0 3px currentColor) drop-shadow(0 0 6px currentColor) }
  @media (prefers-reduced-motion:no-preference) {
    .bulb { animation:glimmer 4.8s ease-in-out infinite alternate }
    @keyframes glimmer { 0%,15% { opacity:.71 } 65%,100% { opacity:1 } }
  }
</style>
