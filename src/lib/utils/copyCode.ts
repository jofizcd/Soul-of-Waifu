import { tooltip as glassTooltip } from './tooltip';
const revertTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
const tipHandles = new WeakMap<HTMLElement, { destroy(): void }>();
const tipButtons = new WeakMap<HTMLElement, Set<HTMLElement>>();
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
async function copyText(text: string): Promise<boolean> {
  return copyTextToClipboard(text);
}
export function copyCode(node: HTMLElement) {
  async function onClick(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest?.('[data-sow-copy]') as HTMLElement | null;
    if (!btn || !node.contains(btn)) return;
    e.preventDefault();
    e.stopPropagation();
    const block = btn.closest('[data-sow-code]') || btn.parentElement?.parentElement;
    const pre = block?.querySelector('pre');
    const text = pre?.innerText ?? '';
    if (!text) return;
    if (!(await copyText(text))) return;
    const original = btn.innerHTML;
    const pending = revertTimers.get(btn);
    if (pending) clearTimeout(pending);
    btn.innerHTML = `✓<span>${btn.dataset.copiedLabel || 'Copied!'}</span>`;
    revertTimers.set(
      btn,
      setTimeout(() => {
        if (btn.isConnected) btn.innerHTML = original;
        revertTimers.delete(btn);
      }, 1500),
    );
  }

  node.addEventListener('click', onClick);

  function endTip(btn: HTMLElement) {
    const handle = tipHandles.get(btn);
    if (handle) {
      try { handle.destroy(); } catch {}
      tipHandles.delete(btn);
    }
    tipButtons.get(node)?.delete(btn);
  }

  function onMouseOver(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest?.('[data-sow-copy]') as HTMLElement | null;
    if (!btn || !node.contains(btn) || tipHandles.has(btn)) return;
    tipHandles.set(
      btn,
      glassTooltip(btn, { text: btn.dataset.copyTip || btn.dataset.copiedLabel || 'Copy', position: 'top' })
    );
    let set = tipButtons.get(node);
    if (!set) {
      set = new Set();
      tipButtons.set(node, set);
    }
    set.add(btn);
  }

  function onMouseOut(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest?.('[data-sow-copy]') as HTMLElement | null;
    if (!btn) return;
    const to = (e as MouseEvent).relatedTarget as Node | null;
    if (to && btn.contains(to)) return;
    endTip(btn);
  }

  node.addEventListener('mouseover', onMouseOver);
  node.addEventListener('mouseout', onMouseOut);
  return {
    destroy() {
      node.removeEventListener('click', onClick);
      node.removeEventListener('mouseover', onMouseOver);
      node.removeEventListener('mouseout', onMouseOut);


      const set = tipButtons.get(node);
      if (set) {
        for (const btn of [...set]) endTip(btn);
        tipButtons.delete(node);
      }
    },
  };
}
