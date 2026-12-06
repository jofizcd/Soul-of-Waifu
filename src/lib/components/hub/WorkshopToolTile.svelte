<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';

  interface Props {
    title: string;
    description: string;
    icon: any;
    featured?: boolean;
    onOpen?: () => void;
  }

  let { title, description, icon: Icon, featured = false, onOpen }: Props = $props();
</script>

<button
  type="button"
  class="workshop-tool"
  class:featured
  onclick={() => onOpen?.()}
  aria-label={`${title}. ${description}`}
>
  <span class="workshop-tool-top">
    <span class="workshop-tool-icon"><Icon strokeWidth={1.55} /></span>
    <span class="workshop-tool-arrow"><ArrowUpRight strokeWidth={1.6} /></span>
  </span>
  <span class="workshop-tool-copy">
    <span class="workshop-tool-title">{title}</span>
    <span class="workshop-tool-desc">{description}</span>
  </span>
</button>

<style>
  .workshop-tool {
    appearance: none;
    position: relative;
    width: 100%;
    min-height: clamp(138px, 14vh, 188px);
    padding: clamp(16px, 1.1vw, 22px);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: clamp(16px, 1.2vw, 24px);
    border: 1px solid var(--glass-border);
    border-radius: 14px;
    background: color-mix(in srgb, var(--surface-glass-card) 88%, transparent);
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color 150ms ease,
      background 150ms ease,
      transform 150ms ease;
  }

  .workshop-tool:hover {
    border-color: color-mix(in srgb, var(--accent) 52%, var(--glass-border));
    background: color-mix(in srgb, var(--surface-glass-card) 94%, var(--accent) 6%);
    transform: translateY(-1px);
  }

  .workshop-tool:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .workshop-tool.featured {
    min-height: clamp(158px, 16vh, 214px);
    padding-bottom: clamp(22px, 1.5vw, 28px);
    border-color: color-mix(in srgb, var(--accent) 38%, var(--glass-border));
  }

  .workshop-tool.featured::after {
    content: '';
    position: absolute;
    left: 16px;
    bottom: 14px;
    width: 40px;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
  }

  .workshop-tool-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .workshop-tool-icon {
    width: clamp(20px, 1.25vw, 24px);
    height: clamp(20px, 1.25vw, 24px);
    display: grid;
    place-items: center;
    color: rgba(255, 255, 255, 0.44);
    flex: none;
  }

  .workshop-tool-icon :global(svg) {
    width: 100%;
    height: 100%;
  }

  .workshop-tool.featured .workshop-tool-icon {
    color: var(--accent-bright);
  }

  .workshop-tool-arrow {
    width: clamp(14px, 0.9vw, 16px);
    height: clamp(14px, 0.9vw, 16px);
    display: grid;
    place-items: center;
    color: rgba(255, 255, 255, 0.26);
    flex: none;
    transition:
      color 150ms ease,
      transform 150ms ease;
  }

  .workshop-tool-arrow :global(svg) {
    width: 100%;
    height: 100%;
  }

  .workshop-tool:hover .workshop-tool-arrow {
    color: var(--accent-bright);
    transform: translate(1px, -1px);
  }

  .workshop-tool-copy {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .workshop-tool-title {
    color: #fff;
    font-size: clamp(14px, 0.95vw, 16px);
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .workshop-tool.featured .workshop-tool-title {
    font-size: clamp(16px, 1.1vw, 18px);
  }

  .workshop-tool-desc {
    color: rgba(255, 255, 255, 0.42);
    font-size: clamp(10.5px, 0.75vw, 12px);
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    .workshop-tool,
    .workshop-tool-arrow {
      transition: none;
    }

    .workshop-tool:hover {
      transform: none;
    }

    .workshop-tool:hover .workshop-tool-arrow {
      transform: none;
    }
  }
</style>
