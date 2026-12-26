<script lang="ts">
  import { ChevronUp, ChevronDown } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  let {
    value = $bindable(),
    min = 0,
    max = 100,
    step = 1,
    disabled = false,
    id = '',
    ariaLabel = '',
    placeholder = '',
    nullable = false,
    onchange,
    class: className = '',
  }: {
    value?: number | null;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    id?: string;
    ariaLabel?: string;
    placeholder?: string;
    nullable?: boolean;
    onchange?: (value: number | null) => void;
    class?: string;
  } = $props();
  function getStepDecimals(s: number): number {
    const str = s.toString();
    if (str.includes('.')) {
      return str.split('.')[1].length;
    }
    return 0;
  }
  function clamp(v: number): number {
    if (Number.isNaN(v)) return min;
    return Math.min(max, Math.max(min, v));
  }
  function commit(v: number) {
    if (disabled) return;
    const decimals = getStepDecimals(step);
    let next = clamp(Math.round(v / step) * step);
    if (decimals > 0) {
      next = parseFloat(next.toFixed(decimals));
    }
    value = next;
    onchange?.(next);
  }
  function onInput(e: Event) {
    const raw = (e.currentTarget as HTMLInputElement).value;
    if (raw.trim() === '') {
      if (nullable) {
        value = null;
        onchange?.(null);
      }
      return;
    }
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) commit(parsed);
  }
  function onBlur(e: Event) {
    if (value === null && nullable) {
      (e.currentTarget as HTMLInputElement).value = '';
      return;
    }
    const decimals = getStepDecimals(step);
    const clamped = clamp(Number(value));
    (e.currentTarget as HTMLInputElement).value = decimals > 0 ? clamped.toFixed(decimals) : String(clamped);
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      commit(Number(value ?? min) + step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commit(Number(value ?? min) - step);
    }
  }
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let holdInterval: ReturnType<typeof setInterval> | null = null;
  function stopHold() {
    if (holdTimer) clearTimeout(holdTimer);
    if (holdInterval) clearInterval(holdInterval);
    holdTimer = null;
    holdInterval = null;
  }
  function startHold(dir: 1 | -1) {
    if (disabled) return;
    commit(Number(value ?? min) + dir * step);
    stopHold();
    holdTimer = setTimeout(() => {
      holdInterval = setInterval(() => commit(Number(value ?? min) + dir * step), 60);
    }, 400);
  }
</script>
<div
  class="flex items-stretch h-10 rounded-xl bg-[rgba(15,15,18,0.6)] border border-white/15 focus-within:border-[var(--accent)] transition-colors overflow-hidden {disabled
    ? 'opacity-40 pointer-events-none'
    : ''} {className}"
>
  <input
    {id}
    type="number"
    {min}
    {max}
    {step}
    {disabled}
    aria-label={ariaLabel}
    placeholder={placeholder}
    value={value ?? ''}
    oninput={onInput}
    onblur={onBlur}
    onkeydown={onKeydown}
    class="flex-1 min-w-0 h-full px-3.5 bg-transparent text-[#e0e0e0] text-xs font-mono font-bold outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
  />
  <div class="flex flex-col w-8 shrink-0 border-l border-white/10">
    <button
      type="button"
      aria-label={ariaLabel ? `${ariaLabel}: ${i18n.t.common.increase}` : i18n.t.common.increase}
      {disabled}
      onpointerdown={() => startHold(1)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      class="flex-1 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
    >
      <ChevronUp class="w-3.5 h-3.5" />
    </button>
    <button
      type="button"
      aria-label={ariaLabel ? `${ariaLabel}: ${i18n.t.common.decrease}` : i18n.t.common.decrease}
      {disabled}
      onpointerdown={() => startHold(-1)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      class="flex-1 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer border-t border-white/10"
    >
      <ChevronDown class="w-3.5 h-3.5" />
    </button>
  </div>
</div>
