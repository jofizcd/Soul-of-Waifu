export interface TooltipOptions {
  text: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}
let activeTooltipEl: HTMLDivElement | null = null;
let activeTimeout: any = null;
let activeOwner: HTMLElement | null = null;
const scrollHandlers = new Set<() => void>();
let globalListenersInstalled = false;
function ensureGlobalListeners() {
  if (globalListenersInstalled || typeof window === 'undefined') return;
  globalListenersInstalled = true;
  const dispatch = () => {
    for (const fn of [...scrollHandlers]) {
      try { fn(); } catch {}
    }
  };
  window.addEventListener('scroll', dispatch, true);
  window.addEventListener('resize', dispatch, true);
}
function getOrCreateTooltipEl(): HTMLDivElement {
  if (!activeTooltipEl) {
    activeTooltipEl = document.createElement('div');
    activeTooltipEl.className = 'fixed pointer-events-none z-[9999] opacity-0 transition-opacity duration-150 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#E0E0E0] bg-[#19191e]/95 backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.6)] select-none text-left whitespace-pre-line max-w-[min(440px,calc(100vw-32px))]';
    activeTooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(activeTooltipEl);
  }
  return activeTooltipEl;
}
export function tooltip(node: HTMLElement, param: string | TooltipOptions) {
  let options: TooltipOptions = typeof param === 'string' ? { text: param } : param;
  function show(delayOverride?: number) {
    if (!options.text) return;
    clearTimeout(activeTimeout);
    activeTimeout = setTimeout(() => {
      const el = getOrCreateTooltipEl();
      el.textContent = options.text;
      const rect = node.getBoundingClientRect();
      const pos = options.position || 'top';
      const gap = 8;
      el.style.opacity = '0';
      el.style.display = 'block';
      const tipRect = el.getBoundingClientRect();
      let top = 0;
      let left = 0;
      switch (pos) {
        case 'bottom':
          top = rect.bottom + gap;
          left = rect.left + (rect.width - tipRect.width) / 2;
          break;
        case 'left':
          top = rect.top + (rect.height - tipRect.height) / 2;
          left = rect.left - tipRect.width - gap;
          break;
        case 'right':
          top = rect.top + (rect.height - tipRect.height) / 2;
          left = rect.right + gap;
          break;
        case 'top':
        default:
          top = rect.top - tipRect.height - gap;
          left = rect.left + (rect.width - tipRect.width) / 2;
          break;
      }
      const padding = 8;
      left = Math.max(padding, Math.min(left, window.innerWidth - tipRect.width - padding));
      top = Math.max(padding, Math.min(top, window.innerHeight - tipRect.height - padding));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
      el.style.opacity = '1';
      activeOwner = node;
    }, delayOverride ?? options.delay ?? 120);
  }

  function hide() {
    clearTimeout(activeTimeout);
    activeOwner = null;
    if (activeTooltipEl) {
      activeTooltipEl.style.opacity = '0';
    }
  }

  function onScroll() {
    if (activeOwner === node) hide();
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') hide();
  }

  function onMouseEnter() {
    show();
  }

  function onFocus() {
    show(0);
  }

  node.addEventListener('mouseenter', onMouseEnter);
  node.addEventListener('mouseleave', hide);
  node.addEventListener('mousedown', hide);
  node.addEventListener('focus', onFocus);
  node.addEventListener('blur', hide);
  node.addEventListener('keydown', onKeydown);
  ensureGlobalListeners();
  scrollHandlers.add(onScroll);

  return {
    update(newParam: string | TooltipOptions) {
      options = typeof newParam === 'string' ? { text: newParam } : newParam;
      if (activeOwner === node && activeTooltipEl) {
        activeTooltipEl.textContent = options.text;
      }
    },
    destroy() {
      clearTimeout(activeTimeout);
      hide();
      scrollHandlers.delete(onScroll);
      node.removeEventListener('mouseenter', onMouseEnter);
      node.removeEventListener('mouseleave', hide);
      node.removeEventListener('mousedown', hide);
      node.removeEventListener('focus', onFocus);
      node.removeEventListener('blur', hide);
      node.removeEventListener('keydown', onKeydown);
    }
  };
}
