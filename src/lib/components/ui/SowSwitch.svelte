<script lang="ts">
  let {
    checked = $bindable(false),
    disabled = false,
    ariaLabel = '',
    onchange = null,
    interactive = true,
  }: {
    checked?: boolean;
    disabled?: boolean;
    ariaLabel?: string;
    onchange?: ((value: boolean) => void) | null;
    
    interactive?: boolean;
  } = $props();

  function toggle() {
    if (disabled) return;
    checked = !checked;
    onchange?.(checked);
  }
</script>

{#snippet knob()}
  <span class="sow-switch-knob" aria-hidden="true"></span>
{/snippet}

{#if interactive}
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel || undefined}
    {disabled}
    class="sow-switch"
    class:is-on={checked}
    class:is-disabled={disabled}
    onclick={toggle}
  >
    {@render knob()}
  </button>
{:else}
  <span
    class="sow-switch"
    class:is-on={checked}
    class:is-disabled={disabled}
    aria-hidden="true"
  >
    {@render knob()}
  </span>
{/if}

<style>
  .sow-switch {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    width: 40px;
    height: 22px;
    padding: 0;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.12);
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;
  }

  .sow-switch:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .sow-switch.is-on {
    
    background: var(--accent-soft);
    background: color-mix(in srgb, var(--accent) 45%, transparent);
    border-color: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 65%, transparent);
  }

  .sow-switch.is-disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .sow-switch-knob {
    position: absolute;
    top: 50%;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.85);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
    transform: translateY(-50%);
    transition:
      transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
      background-color 0.18s ease;
  }

  .sow-switch.is-on .sow-switch-knob {
    background: var(--accent-bright);
    transform: translate(18px, -50%);
  }

  @media (prefers-reduced-motion: reduce) {
    .sow-switch,
    .sow-switch-knob {
      transition: none;
    }
  }
</style>
