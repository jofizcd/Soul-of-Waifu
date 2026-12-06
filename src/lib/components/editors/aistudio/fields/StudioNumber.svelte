<script lang="ts">
  import SowSpinBox from '../../../ui/SowSpinBox.svelte';
  import StudioField from './StudioField.svelte';

  let {
    value = $bindable(0),
    min = 0,
    max = 100,
    step = 1,
    label = '',
    hint = '',
    error = '',
    id = '',
    disabled = false,
    tooltipText = '',
    class: className = '',
    onchange = null,
  }: {
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    label?: string;
    hint?: string;
    error?: string;
    id?: string;
    disabled?: boolean;
    tooltipText?: string;
    class?: string;
    onchange?: ((value: number) => void) | null;
  } = $props();
</script>

<StudioField {label} {hint} {error} forId={id} {tooltipText}>
  <div class="studio-number" class:is-invalid={!!error}>
    <SowSpinBox
      {id}
      {value}
      {min}
      {max}
      {step}
      {disabled}
      class={className}
      onchange={(next) => {
        if (next === null || !Number.isFinite(next)) return;
        value = next;
        onchange?.(next);
      }}
    />
  </div>
</StudioField>

<style>
  .studio-number :global(input) {
    min-height: 36px;
  }

  .studio-number.is-invalid :global(input) {
    border-color: var(--danger);
  }
</style>
