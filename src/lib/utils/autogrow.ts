export interface AutoGrowParams {
  min?: number;
  max?: number | string;
  value?: any;
}
function resolveMax(max: number | string | undefined): number {
  if (typeof max === 'number' && Number.isFinite(max) && max > 0) return max;
  if (typeof max === 'string') {
    const vh = max.trim().toLowerCase().match(/^([\d.]+)\s*vh$/);
    if (vh && typeof window !== 'undefined') {
      return (window.innerHeight * Number(vh[1])) / 100;
    }
    const px = Number(max);
    if (Number.isFinite(px) && px > 0) return px;
  }
  return 350;
}
export function auto_grow(node: HTMLTextAreaElement, params?: AutoGrowParams) {
  let min = params?.min ?? 100;
  let max: number | string = params?.max ?? 350;
  function grow() {
    const maxPx = resolveMax(max);
    node.style.height = 'auto';
    const target = Math.min(Math.max(node.scrollHeight, min), maxPx);
    node.style.height = `${target}px`;
    node.style.overflowY = node.scrollHeight > maxPx ? 'auto' : 'hidden';
  }

  function onResize() {
    grow();
  }

  node.addEventListener('input', grow);
  node.addEventListener('change', grow);
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
  }
  requestAnimationFrame(grow);
  setTimeout(grow, 20);

  return {
    update(next?: AutoGrowParams) {
      min = next?.min ?? 100;
      max = next?.max ?? 350;
      requestAnimationFrame(grow);
      setTimeout(grow, 10);
    },
    destroy() {
      node.removeEventListener('input', grow);
      node.removeEventListener('change', grow);
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onResize);
      }
    },
  };
}


export function auto_grow_box(node: HTMLElement, params?: AutoGrowParams) {
  let min = params?.min ?? 100;
  let max: number | string = params?.max ?? 350;

  let capped = false;

  function grow() {
    if (capped) return;
    const maxPx = resolveMax(max);
    node.style.height = 'auto';
    const target = Math.min(Math.max(node.scrollHeight, min), maxPx);
    node.style.height = `${target}px`;
    if (node.scrollHeight > maxPx) {
      node.style.overflowY = 'auto';
      capped = true;
    } else {
      node.style.overflowY = 'hidden';
    }
  }

  function onResize() {
    capped = false;
    grow();
  }

  const observer = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(() => requestAnimationFrame(grow))
    : null;
  observer?.observe(node, { childList: true, subtree: true, characterData: true });

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
  }
  requestAnimationFrame(grow);
  setTimeout(grow, 20);

  return {
    update(next?: AutoGrowParams) {
      min = next?.min ?? 100;
      max = next?.max ?? 350;
      capped = false;
      requestAnimationFrame(grow);
    },
    destroy() {
      observer?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onResize);
      }
    },
  };
}
