<script lang="ts">
  import { auto_grow } from '../../../../utils/autogrow';
  import StudioField from './StudioField.svelte';
  import '../studio.css';

  let {
    value = $bindable(''),
    label = '',
    hint = '',
    error = '',
    placeholder = '',
    id = '',
    rows = 4,
    disabled = false,
    required = false,
    maxlength,
    autoGrow = true,
    minHeight = 88,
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
    rows?: number;
    disabled?: boolean;
    required?: boolean;
    maxlength?: number;
    autoGrow?: boolean;
    minHeight?: number;
    tooltipText?: string;
    ariaLabel?: string;
    class?: string;
    oninput?: ((value: string) => void) | null;
    onchange?: ((value: string) => void) | null;
  } = $props();
</script>

<StudioField {label} {hint} {error} forId={id} {required} {tooltipText}>
  <textarea
    {id}
    {placeholder}
    {disabled}
    {required}
    {maxlength}
    {rows}
    bind:value
    class="studio-control is-textarea {className}"
    class:is-invalid={!!error}
    style:min-height="{minHeight}px"
    aria-label={ariaLabel || undefined}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={error && id ? `${id}-error` : hint && id ? `${id}-hint` : undefined}
    use:auto_grow={autoGrow ? { min: minHeight, max: 100000, value } : undefined}
    oninput={(event) => oninput?.((event.currentTarget as HTMLTextAreaElement).value)}
    onchange={(event) => onchange?.((event.currentTarget as HTMLTextAreaElement).value)}
  ></textarea>
</StudioField>
