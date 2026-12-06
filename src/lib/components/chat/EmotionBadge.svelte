<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';

  interface Props {
    emotion: string;
  }

  let { emotion }: Props = $props();

  const rawLabel = $derived(String(emotion || '').trim());
  const key = $derived(rawLabel.toLowerCase());
  const label = $derived(
    (i18n.t.emotions as Record<string, string>)[key] ?? rawLabel
  );
</script>

{#if key && key !== 'neutral'}
  <span class="emotion-badge" data-emotion={key}>
    <span class="emotion-badge-label">{label}</span>
  </span>
{/if}

<style>
  .emotion-badge {
    --em-bg: 64 64 70;
    --em-fg: 228 228 234;
    display: inline-flex;
    align-items: center;
    max-width: 220px;
    min-width: 0;
    padding: 4px 9px 4px 8px;
    background: rgb(var(--em-bg));
    color: rgb(var(--em-fg));
    border-radius: 2px 0 2px 2px;
    clip-path: polygon(0 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%);
    line-height: 1;
    animation: emotion-badge-in 0.16s ease-out both;
  }
  .emotion-badge-label {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  @keyframes emotion-badge-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .emotion-badge { animation: none; }
  }

  .emotion-badge[data-emotion="joy"],
  .emotion-badge[data-emotion="amusement"],
  .emotion-badge[data-emotion="excitement"],
  .emotion-badge[data-emotion="optimism"] {
    --em-bg: 92 72 28;
    --em-fg: 255 223 161;
  }
  .emotion-badge[data-emotion="love"],
  .emotion-badge[data-emotion="desire"],
  .emotion-badge[data-emotion="caring"],
  .emotion-badge[data-emotion="admiration"],
  .emotion-badge[data-emotion="gratitude"] {
    --em-bg: 94 43 61;
    --em-fg: 255 201 220;
  }
  .emotion-badge[data-emotion="approval"],
  .emotion-badge[data-emotion="relief"],
  .emotion-badge[data-emotion="pride"] {
    --em-bg: 28 74 57;
    --em-fg: 184 245 216;
  }
  .emotion-badge[data-emotion="anger"],
  .emotion-badge[data-emotion="annoyance"],
  .emotion-badge[data-emotion="disapproval"],
  .emotion-badge[data-emotion="disgust"] {
    --em-bg: 97 38 38;
    --em-fg: 255 196 196;
  }
  .emotion-badge[data-emotion="sadness"],
  .emotion-badge[data-emotion="grief"],
  .emotion-badge[data-emotion="disappointment"],
  .emotion-badge[data-emotion="remorse"],
  .emotion-badge[data-emotion="embarrassment"] {
    --em-bg: 42 58 98;
    --em-fg: 196 212 255;
  }
  .emotion-badge[data-emotion="fear"],
  .emotion-badge[data-emotion="nervousness"],
  .emotion-badge[data-emotion="confusion"] {
    --em-bg: 66 47 98;
    --em-fg: 220 201 255;
  }
  .emotion-badge[data-emotion="curiosity"],
  .emotion-badge[data-emotion="realization"],
  .emotion-badge[data-emotion="surprise"] {
    --em-bg: 29 76 89;
    --em-fg: 196 242 255;
  }
</style>
