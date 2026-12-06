<script lang="ts">
  import StudioField from './StudioField.svelte';
  import '../studio.css';

  let {
    value = $bindable(''),
    label = '',
    hint = '',
    error = '',
    placeholder = '',
    id = '',
    type = 'text',
    disabled = false,
    required = false,
    maxlength,
    autocomplete = 'off',
    tooltipText = '',
    ariaLabel = '',
    class: className = '',
    oninput = null,
    onchange = null,
  }: {
    value?: string;
    label?: string;
    hint?: string;
    error?: string;
    placeholder?: string;
    id?: string;
    type?: 'text' | 'password' | 'url' | 'email';
    disabled?: boolean;
    required?: boolean;
    maxlength?: number;
    autocomplete?: 'off' | 'on';
    tooltipText?: string;
    ariaLabel?: string;
    class?: string;
    oninput?: ((value: string) => void) | null;
    onchange?: ((value: string) => void) | null;
  } = $props();
</script>

<StudioField {label} {hint} {error} forId={id} {required} {tooltipText}>
  <input
    {id}
    {type}
    {placeholder}
    {disabled}
    {required}
    {maxlength}
    {autocomplete}
    bind:value
    class="studio-control {className}"
    class:is-invalid={!!error}
    aria-label={ariaLabel || undefined}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={error && id ? `${id}-error` : hint && id ? `${id}-hint` : undefined}
    oninput={(event) => oninput?.((event.currentTarget as HTMLInputElement).value)}
    onchange={(event) => onchange?.((event.currentTarget as HTMLInputElement).value)}
  />
</StudioField>
