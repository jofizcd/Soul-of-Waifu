<script lang="ts">
  import { onDestroy } from 'svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalAbout, enModalAbout } from '../../i18n/modal_about';
  import { getSystemStatus, openInBrowser } from '../../ipc';
  import { 
    X, 
    ExternalLink, 
    Globe, 
    BookOpen, 
    Heart, 
    Dices, 
    Sun, 
    Brain, 
    Layers, 
    Bot 
  } from 'lucide-svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  const isOpen = $derived(dialogStore.activeModal.type === 'about');
  const t = $derived(i18n.pick(ruModalAbout, enModalAbout));
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let animId: number | null = null;
  let version = $state('');
  function close() {
    dialogStore.closeModal();
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      close();
    }
  }
  $effect(() => {
    if (!isOpen || version) return;
    void getSystemStatus()
      .then((s) => {
        if (s?.version) version = `v${s.version}`;
      })
      .catch(() => {});
  });

  function openUrl(url: string) {
    void openInBrowser(url);
  }

  interface Star {
    x: number;
    y: number;
    size: number;
    alpha: number;
    speed: number;
    hue: number;
  }

  interface Meteor {
    x: number;
    y: number;
    len: number;
    speed: number;
    alpha: number;
    angle: number;
    size: number;
  }

  interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    alpha: number;
    life: number;
    maxLife: number;
  }

  $effect(() => {
    if (!isOpen || !canvasEl) {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      return;
    }

    const canvas = canvasEl;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const stars: Star[] = Array.from({ length: 110 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 1.8 + 0.6,
      alpha: Math.random() * 0.6 + 0.3,
      speed: (Math.random() * 0.005 + 0.002) * (Math.random() > 0.5 ? 1 : -1),
      hue: Math.random() > 0.6 ? 42 : 210,
    }));

    const meteors: Meteor[] = [];
    const sparks: Spark[] = [];
    let nextMeteorTime = Date.now() + 600;

    const spawnMeteor = () => {
      const startX = Math.random() * (width + 200) - 100;
      const startY = Math.random() * (height * 0.4) - 80;
      meteors.push({
        x: startX,
        y: startY,
        len: Math.random() * 140 + 110,
        speed: Math.random() * 2.2 + 3.8,
        alpha: 0.95,
        angle: (Math.PI / 4) + (Math.random() * 0.15 - 0.07),
        size: 1.8,
      });
      nextMeteorTime = Date.now() + Math.random() * 2200 + 1400;
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);


      for (const s of stars) {
        s.alpha += s.speed;
        if (s.alpha > 0.92 || s.alpha < 0.25) s.speed = -s.speed;
        ctx.fillStyle = `hsla(${s.hue}, 90%, 85%, ${s.alpha})`;
        if (s.size > 1.5) {
          ctx.shadowBlur = 5;
          ctx.shadowColor = `hsla(${s.hue}, 100%, 80%, 0.8)`;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;


      if (Date.now() > nextMeteorTime) {
        spawnMeteor();
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        const dx = Math.cos(m.angle) * m.len;
        const dy = Math.sin(m.angle) * m.len;

        const grad = ctx.createLinearGradient(m.x, m.y, m.x - dx, m.y - dy);
        grad.addColorStop(0, `rgba(255, 255, 255, ${m.alpha})`);
        grad.addColorStop(0.1, `rgba(254, 240, 138, ${m.alpha * 0.9})`);
        grad.addColorStop(0.4, `rgba(245, 158, 11, ${m.alpha * 0.6})`);
        grad.addColorStop(0.75, `rgba(234, 88, 12, ${m.alpha * 0.25})`);
        grad.addColorStop(1, `rgba(180, 83, 9, 0)`);

        ctx.strokeStyle = grad;
        ctx.lineWidth = m.size;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - dx, m.y - dy);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${m.alpha})`;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#ffffff';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (Math.random() < 0.35) {
          sparks.push({
            x: m.x - dx * (Math.random() * 0.3),
            y: m.y - dy * (Math.random() * 0.3),
            vx: (Math.random() - 0.5) * 0.8,
            vy: (Math.random() - 0.5) * 0.8,
            size: Math.random() * 1.5 + 0.8,
            alpha: m.alpha * 0.8,
            life: 0,
            maxLife: Math.random() * 30 + 20,
          });
        }

        m.x += Math.cos(m.angle) * m.speed;
        m.y += Math.sin(m.angle) * m.speed;
        m.alpha -= 0.005;

        if (m.alpha <= 0 || m.x > width + 250 || m.y > height + 250) {
          meteors.splice(i, 1);
        }
      }


      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life++;
        const p = sp.life / sp.maxLife;
        sp.alpha = (1 - p) * 0.8;
        ctx.fillStyle = `rgba(253, 224, 71, ${sp.alpha})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - p * 0.4), 0, Math.PI * 2);
        ctx.fill();
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };
  });

  onDestroy(() => {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  });
</script>

<style>
  .about-scope button:hover,
  .about-scope .about-pillar:hover {
    transform: none;
  }
</style>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
  <div 
    transition:fade={{ duration: 200, easing: cubicOut }}
    class="about-scope fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 overflow-hidden"
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    onkeydown={(e) => { if (e.key === 'Escape') close(); }}
    role="dialog"
    aria-modal="true"
    aria-label={t.ariaLabel}
    tabindex="-1"
  >
    
    <canvas 
      bind:this={canvasEl} 
      class="absolute inset-0 w-full h-full pointer-events-none z-0"
    ></canvas>

    
    <div 
      transition:scale={{ start: 0.96, duration: 220, easing: cubicOut }}
      class="relative w-full max-w-[920px] h-auto max-h-[92vh] bg-[#060608]/95 border border-white/[0.12] rounded-3xl shadow-[0_25px_100px_rgba(0,0,0,0.95),0_0_50px_rgba(255,255,255,0.03)] flex flex-col md:flex-row overflow-hidden select-none font-sans z-10 backdrop-blur-xl"
    >
      
      <div 
        class="w-full md:w-[320px] shrink-0 p-8 flex flex-col items-center justify-between relative overflow-hidden bg-gradient-to-b from-black/80 via-[#07070a]/90 to-black/90 border-b md:border-b-0 md:border-r border-amber-500/15 z-10"
      >
        <div class="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-amber-500/[0.08] rounded-full blur-3xl pointer-events-none"></div>
        
        <div class="flex flex-col items-center pt-2 relative z-10 w-full">
          
          <div class="relative w-[200px] h-[200px] flex items-center justify-center my-2">
            <div class="absolute inset-0 rounded-full bg-amber-500/[0.02]"></div>
            <div class="absolute w-[150px] h-[150px] rounded-full bg-amber-500/20 blur-3xl pointer-events-none"></div>
            <img 
              src="/icons/logotype.png" 
              alt="Soul of Waifu" 
              class="w-[180px] h-[180px] object-contain relative z-10 drop-shadow-[0_0_28px_rgba(251,191,36,0.38)] select-none pointer-events-none" 
            />
          </div>

          
          <h2 class="text-base font-black tracking-[0.22em] text-white mt-4 uppercase text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            {t.wordmark}
          </h2>

          
          <div class="mt-4 w-full max-w-[240px] px-4 py-2.5 rounded-2xl bg-white/[0.03] border border-amber-500/25 shadow-[0_4px_20px_rgba(0,0,0,0.4)] backdrop-blur-sm flex flex-col items-center gap-1.5">
            <div class="flex items-center gap-2">
              <Sun class="w-3.5 h-3.5 text-amber-300 animate-spin" style="animation-duration: 25s;" />
              <span class="text-xs font-black tracking-[0.20em] text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-orange-400 uppercase">
                {t.tagline}
              </span>
            </div>
            <div class="w-full h-px bg-gradient-to-r from-transparent via-amber-500/25 to-transparent"></div>
            <div class="flex items-center gap-1.5 text-[11px] font-mono font-bold text-amber-200/80 tracking-wider">
              <span>{t.versionLabel}</span>
              <span class="text-white font-extrabold">{version || '—'}</span>
            </div>
          </div>
        </div>

        
        <div class="flex flex-col items-center gap-1 mt-6 md:mt-0 relative z-10 text-center">
          <span class="text-[10px] font-mono uppercase tracking-[0.24em] text-amber-400/80 font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
            {t.motto}
          </span>
        </div>
      </div>

      
      <div class="flex-1 flex flex-col min-w-0 bg-black/60 relative z-10">
        
        <div class="flex items-center justify-between px-7 pt-6 pb-4 border-b border-white/[0.07] shrink-0">
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-bold text-white tracking-tight">
              <span>{t.title}</span>
            </h3>
          </div>
          <button
            type="button"
            onclick={close}
            class="w-7 h-7 rounded-full bg-white/5 hover:bg-white/15 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label={t.close}
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        
        <div class="flex-1 overflow-y-auto p-7 flex flex-col gap-5 text-xs text-white/80 leading-relaxed font-sans [scrollbar-gutter:stable] sow-scroll">
          <div class="space-y-2.5">
            <p>
              <strong class="text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-orange-400 font-bold text-[13px]">Soul of Waifu</strong>
              {' '}{t.description1}
            </p>
            <p class="text-white/70">
              {t.description2}
            </p>
            <p class="text-[11px] text-amber-300/90 pt-0.5">
              {t.joinCommunity}
              <button 
                type="button"
                onclick={() => openUrl('https://discord.gg/6vFtQGVfxM')}
                class="underline hover:text-amber-200 cursor-pointer font-semibold inline-flex items-center gap-0.5 text-amber-300"
              >
                {t.discord} <ExternalLink class="w-2.5 h-2.5 inline" />
              </button>
              {t.joinCommunitySuffix}
            </p>
          </div>

          
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            
            <div class="about-pillar p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-amber-500/35 hover:bg-white/[0.04] flex flex-col gap-1.5 transition-all duration-150 shadow-sm group">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-lg bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
                  <Brain class="w-3.5 h-3.5" />
                </div>
                <span class="text-xs font-bold text-white group-hover:text-amber-200 transition-colors">
                  {t.features.memoryTitle}
                </span>
              </div>
              <p class="text-[11px] text-white/60 pl-8 leading-snug">
                {t.features.memoryDesc}
              </p>
            </div>

            
            <div class="about-pillar p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-amber-500/35 hover:bg-white/[0.04] flex flex-col gap-1.5 transition-all duration-150 shadow-sm group">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                  <Dices class="w-3.5 h-3.5" />
                </div>
                <span class="text-xs font-bold text-white group-hover:text-amber-200 transition-colors">
                  {t.features.stageTitle}
                </span>
              </div>
              <p class="text-[11px] text-white/60 pl-8 leading-snug">
                {t.features.stageDesc}
              </p>
            </div>

            
            <div class="about-pillar p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-amber-500/35 hover:bg-white/[0.04] flex flex-col gap-1.5 transition-all duration-150 shadow-sm group">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                  <Bot class="w-3.5 h-3.5" />
                </div>
                <span class="text-xs font-bold text-white group-hover:text-amber-200 transition-colors">
                  {t.features.companionTitle}
                </span>
              </div>
              <p class="text-[11px] text-white/60 pl-8 leading-snug">
                {t.features.companionDesc}
              </p>
            </div>

            
            <div class="about-pillar p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-amber-500/35 hover:bg-white/[0.04] flex flex-col gap-1.5 transition-all duration-150 shadow-sm group">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 shrink-0">
                  <Layers class="w-3.5 h-3.5" />
                </div>
                <span class="text-xs font-bold text-white group-hover:text-amber-200 transition-colors">
                  {t.features.llmTitle}
                </span>
              </div>
              <p class="text-[11px] text-white/60 pl-8 leading-snug">
                {t.features.llmDesc}
              </p>
            </div>
          </div>
        </div>

        
        <div class="min-h-16 px-7 py-2 border-t border-white/[0.07] flex items-center justify-between gap-4 shrink-0 bg-black/80 box-border">
          <div class="text-[11px] text-white/50 flex items-center gap-1">
            <span>{t.footer.madeWithLove}</span>
            <button
              type="button"
              onclick={() => openUrl('https://github.com/jofizcd')}
              class="text-white font-semibold hover:text-amber-300 underline cursor-pointer inline-flex items-center gap-0.5 transition-colors duration-150"
            >
              jofizcd <ExternalLink class="w-2.5 h-2.5 inline" />
            </button>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onclick={() => openUrl('https://jofizcd.github.io/soul-of-waifu-site/')}
              class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/80 hover:text-white transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 box-border shrink-0"
            >
              <Globe class="w-3.5 h-3.5 text-white/60 shrink-0" />
              <span>{t.footer.website}</span>
            </button>
            <button
              type="button"
              onclick={() => openUrl('https://jofizcd.github.io/soul-of-waifu-site/docs/')}
              class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/80 hover:text-white transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 box-border shrink-0"
            >
              <BookOpen class="w-3.5 h-3.5 text-white/60 shrink-0" />
              <span>{t.footer.docs}</span>
            </button>
            <button
              type="button"
              onclick={() => openUrl('https://boosty.to/jofizcd')}
              class="h-9 px-3.5 rounded-xl bg-[var(--accent)] hover:brightness-110 border border-[var(--accent-glow)] text-[var(--accent-foreground)] font-bold text-xs transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 box-border shrink-0"
            >
              <Heart class="w-3.5 h-3.5 fill-[var(--accent-foreground)] shrink-0" />
              <span>{t.footer.support}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
