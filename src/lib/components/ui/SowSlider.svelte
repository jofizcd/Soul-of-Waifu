<script lang="ts">
  import { tooltip as tooltipAction } from '../../utils/tooltip';
  import { HelpCircle } from 'lucide-svelte';
  import SowSpinBox from './SowSpinBox.svelte';
  let {
    value = $bindable(0),
    min = 0,
    max = 100,
    step = 1,
    unit = '',
    label = '',
    ariaLabel = '',
    tooltip = '',
    precision,
    disabled = false,
    showInput,
    inputWidth = 'w-24',
    accentColor = 'sky',
    formatDisplay,
    class: className = '',
    id = '',
    onChange,
    onCommit,
    onchange,
    oninput
  }: {
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    label?: string;
    ariaLabel?: string;
    tooltip?: string;
    precision?: number;
    disabled?: boolean;
    showInput?: boolean;
    inputWidth?: string;
    accentColor?: 'sky' | 'indigo' | 'cyan' | 'amber' | 'emerald' | 'purple';
    formatDisplay?: (val: number) => string;
    class?: string;
    id?: string;
    onChange?: (val: number) => void;
    onCommit?: (val: number) => void;
    onchange?: (val: number) => void;
    oninput?: (val: number) => void;
  } = $props();
  const shouldShowInput = $derived(showInput !== undefined ? showInput : !!label);
  const percent = $derived<number>(
    max <= min ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
  );
  const gradientColors = $derived<string>(
    (() => {
      switch (accentColor) {
        case 'cyan':
          return '#22d3ee 0%, #06b6d4';
        case 'amber':
          return '#f59e0b 0%, #d97706';
        case 'emerald':
          return '#10b981 0%, #059669';
        case 'purple':
          return '#c084fc 0%, #a855f7';
        case 'indigo':
          return '#818cf8 0%, #6366f1';
        case 'sky':
        default:
          return '#38bdf8 0%, #818cf8';
      }
    })()
  );
  function notifyChange(val: number) {
    if (onChange) onChange(val);
    if (onchange) onchange(val);
  }
  function handleSliderInput(e: Event) {
    let val = parseFloat((e.target as HTMLInputElement).value);
    if (precision !== undefined) {
      val = parseFloat(val.toFixed(precision));
    }
    value = val;
    if (oninput) oninput(val);
    notifyChange(val);
  }
  function handleSliderChange(e: Event) {
    let val = parseFloat((e.target as HTMLInputElement).value);
    if (precision !== undefined) {
      val = parseFloat(val.toFixed(precision));
    }
    value = val;
    notifyChange(val);
    onCommit?.(val);
  }
  function handleNumberInput(e: Event) {
    const raw = (e.target as HTMLInputElement).value;
    const num = parseFloat(raw);
    if (!isNaN(num)) {
      let clamped = Math.min(max, Math.max(min, num));
      if (precision !== undefined) {
        clamped = parseFloat(clamped.toFixed(precision));
      }
      value = clamped;
      if (oninput) oninput(clamped);
      notifyChange(clamped);
    }
  }
  const displayText = $derived<string>(
    formatDisplay 
      ? formatDisplay(value)
      : (precision !== undefined ? `${value.toFixed(precision)}${unit}` : `${value}${unit}`)
  );
</script>
<div class="flex {label ? 'flex-col sm:flex-row sm:items-center' : 'items-center'} gap-3 sm:gap-4 w-full {className}">
  {#if label}
    <div class="w-full sm:w-44 flex items-center gap-1.5 shrink-0">
      <label 
        for={id || undefined}
        class="text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif]"
      >
        {label}
      </label>
      {#if tooltip}
        <span
          class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
          use:tooltipAction={{ text: tooltip, position: 'top' }}
          aria-label={label}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      {/if}
    </div>
  {/if}
  <div class="relative flex-1 flex items-center py-2 min-w-0">
    <input
      {id}
      type="range"
      {min}
      {max}
      {step}
      {disabled}
      {value}
      aria-label={ariaLabel || label || undefined}
      aria-valuetext={formatDisplay ? displayText : undefined}
      oninput={handleSliderInput}
      onchange={handleSliderChange}
      style="background: linear-gradient(to right, {gradientColors} {percent}%, rgba(255, 255, 255, 0.1) {percent}%, rgba(255, 255, 255, 0.1) 100%);"
      class="sow-modern-slider w-full h-2 rounded-full appearance-none outline-none cursor-pointer
             transition-all duration-150
             disabled:opacity-40 disabled:cursor-not-allowed"
    />
  </div>
  {#if shouldShowInput}
    <div class="relative shrink-0 {inputWidth === 'w-24' ? 'w-28' : inputWidth}">
      <SowSpinBox
        {min}
        {max}
        {step}
        {disabled}
        bind:value
        onchange={(val) => {
          if (val !== null) {
            let clamped = Math.min(max, Math.max(min, val));
            if (precision !== undefined) {
              clamped = parseFloat(clamped.toFixed(precision));
            }
            value = clamped;
            if (oninput) oninput(clamped);
            notifyChange(clamped);
            onCommit?.(clamped);
          }
        }}
        class="h-9"
      />
    </div>
  {:else}
    <span class="font-mono text-white/90 text-xs font-bold bg-[#1e1e28] px-2.5 py-1 rounded-lg border border-white/10 shrink-0 min-w-[50px] text-center shadow-inner">
      {displayText}
    </span>
  {/if}
</div>
<style>
  .sow-modern-slider {
    -webkit-appearance: none;
    appearance: none;
  }
  .sow-modern-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: #ffffff;
    border: 2.5px solid #38bdf8;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
    cursor: pointer;
    transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .sow-modern-slider::-webkit-slider-thumb:hover {
    transform: scale(1.25);
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5);
    background: #ffffff;
    border-color: #818cf8;
  }
  .sow-modern-slider::-webkit-slider-thumb:active {
    transform: scale(1.15);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
  }
  .sow-modern-slider::-moz-range-thumb {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: #ffffff;
    border: 2.5px solid #38bdf8;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
    cursor: pointer;
    transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .sow-modern-slider::-moz-range-thumb:hover {
    transform: scale(1.25);
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5);
  }
</style>
