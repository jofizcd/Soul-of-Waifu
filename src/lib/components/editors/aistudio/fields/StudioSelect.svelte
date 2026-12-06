<script lang="ts">
  import SowSelect from '../../../ui/SowSelect.svelte';
  import StudioField from './StudioField.svelte';

  interface StudioSelectOption {
    value: string | number;
    label: string;
    sublabel?: string;
    disabled?: boolean;
  }

  let {
    value = $bindable(''),
    options = [],
    label = '',
    hint = '',
    error = '',
    placeholder = '',
    id = '',
    disabled = false,
    required = false,
    searchable = false,
    wrapOptions = false,
    tooltipText = '',
    class: className = '',
    onchange = null,
  }: {
    value?: string | number;
    options: StudioSelectOption[];
    label?: string;
    hint?: string;
    error?: string;
    placeholder?: string;
    id?: string;
    disabled?: boolean;
    required?: boolean;
    searchable?: boolean;
    wrapOptions?: boolean;
    tooltipText?: string;
    class?: string;
    onchange?: ((value: string | number) => void) | null;
  } = $props();
</script>

<StudioField {label} {hint} {error} forId={id} {required} {tooltipText}>
  <div class="studio-select-wrap" class:is-invalid={!!error}>
    <SowSelect
      {id}
      bind:value
      {options}
      {placeholder}
      {disabled}
      {searchable}
      {wrapOptions}
      class={className}
      onchange={(next: string | number) => onchange?.(next)}
    />
  </div>
</StudioField>

<style>
  .studio-select-wrap :global(button) {
    min-height: 36px;
  }

  .studio-select-wrap.is-invalid :global(button) {
    border-color: var(--danger);
  }
</style>
