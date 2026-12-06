import { copyTextToClipboard } from './copyCode';
import { i18n } from '../i18n/translations.svelte';
import { sow_toast } from '../stores/toast.svelte';
import { isTauri } from '../ipc';
export type EditableField = HTMLInputElement | HTMLTextAreaElement | HTMLElement;
const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'image', 'range', 'color', 'hidden',
]);
export function fieldFromEventTarget(target: EventTarget | null): EditableField | null {
  const el = (target as HTMLElement | null)?.closest?.(
    'input, textarea, [contenteditable]:not([contenteditable="false"])',
  ) as EditableField | null;
  if (!el) return null;
  if (el instanceof HTMLInputElement) {
    if (NON_TEXT_INPUT_TYPES.has(el.type)) return null;
    if (el.disabled) return null;
  } else if (el instanceof HTMLTextAreaElement) {
    if (el.disabled) return null;
  } else if (!(el as HTMLElement).isContentEditable) {
    return null;
  }
  return el;
}
function selectedText(el: EditableField): string {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const s = el.selectionStart ?? 0;
    const e = el.selectionEnd ?? 0;
    return el.value.slice(Math.min(s, e), Math.max(s, e));
  }
  return window.getSelection()?.toString() ?? '';
}
function isReadOnly(el: EditableField): boolean {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.readOnly;
  return false;
}
function notifyInput(el: EditableField, data?: string) {
  el.dispatchEvent(new InputEvent('input', { bubbles: true, data }));
}
function deleteSelection(el: EditableField) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const s = Math.min(el.selectionStart ?? 0, el.selectionEnd ?? 0);
    const e = Math.max(el.selectionStart ?? 0, el.selectionEnd ?? 0);
    el.focus();
    el.setRangeText('', s, e, 'end');
    notifyInput(el);
  } else {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      sel.deleteFromDocument();
      notifyInput(el);
    }
  }
}
async function insertText(el: EditableField, text: string) {
  el.focus();
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const len = el.value.length;
    const rawS = el.selectionStart ?? len;
    const rawE = el.selectionEnd ?? len;
    const s = Math.min(rawS, rawE);
    const e = Math.max(rawS, rawE);
    el.setRangeText(text, s, e, 'end');
    notifyInput(el, text);
    return;
  }
  try {
    if (document.execCommand('insertText', false, text)) return;
  } catch {}
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(text));
    range.collapse(false);
    notifyInput(el, text);
  }
}
async function doCut(el: EditableField): Promise<boolean> {
  const text = selectedText(el);
  if (!text || isReadOnly(el)) return false;
  const ok = await copyTextToClipboard(text);
  if (!ok) return false;
  deleteSelection(el);
  return true;
}
async function doCopy(el: EditableField): Promise<boolean> {
  const text = selectedText(el);
  if (!text) return false;
  return copyTextToClipboard(text);
}
async function doPaste(el: EditableField): Promise<boolean> {
  if (isReadOnly(el)) return false;
  let text: string | null = null;
  if (isTauri()) {
    try {
      const { readText } = await import('@tauri-apps/plugin-clipboard-manager');
      text = await readText();
    } catch {
      text = null;
    }
  } else {
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = null;
    }
  }
  if (text == null) {
    try {
      el.focus();
      return document.execCommand('paste');
    } catch {
      return false;
    }
  }
  if (!text) return true;
  await insertText(el, text);
  return true;
}
let currentMenu: HTMLDivElement | null = null;
let cleanupFns: Array<() => void> = [];
export function closeFieldMenu() {
  for (const fn of cleanupFns) {
    try {
      fn();
    } catch {}
  }
  cleanupFns = [];
  if (currentMenu?.parentNode) currentMenu.parentNode.removeChild(currentMenu);
  currentMenu = null;
}
function menuButton(label: string, disabled: boolean, onPick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.disabled = disabled;
  btn.setAttribute('role', 'menuitem');
  btn.style.cssText = [
    'display:block', 'width:100%', 'text-align:left',
    'padding:7px 12px', 'border-radius:8px', 'border:0', 'background:transparent',
    'color:rgba(255,255,255,0.85)', 'font-size:12px', 'font-family:inherit',
    'cursor:pointer', 'transition:background .12s',
  ].join(';');
  if (disabled) {
    btn.style.opacity = '0.35';
    btn.style.cursor = 'default';
  } else {
    btn.addEventListener('mouseenter', () => { btn.style.background = 'rgba(255,255,255,0.1)'; });
    btn.addEventListener('mouseleave', () => { btn.style.background = 'transparent'; });
  }
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeFieldMenu();
    if (!disabled) void onPick();
  });
  return btn;
}
export function openFieldMenu(clientX: number, clientY: number, el: EditableField) {
  closeFieldMenu();
  const t = i18n.t.common;
  const sel = selectedText(el);
  const ro = isReadOnly(el);
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.style.cssText = [
    'position:fixed', 'z-index:9999', 'min-width:150px',
    'padding:6px', 'border-radius:12px',
    'background:rgba(24,24,32,0.96)', 'backdrop-filter:blur(16px)',
    'border:1px solid rgba(255,255,255,0.15)',
    'box-shadow:0 18px 48px rgba(0,0,0,0.8)',
    'font-family:inherit', 'user-select:none',
  ].join(';');
  menu.appendChild(menuButton(t.fieldCut, !sel || ro, () => { void doCut(el); }));
  menu.appendChild(menuButton(t.fieldCopy, !sel, () => { void doCopy(el); }));
  menu.appendChild(
    menuButton(t.fieldPaste, ro, async () => {
      const ok = await doPaste(el);
      if (!ok) sow_toast(t.fieldPasteFail, '', 'error');
    }),
  );
  const onPointerDown = (e: PointerEvent) => {
    if (menu.contains(e.target as Node | null)) return;
    closeFieldMenu();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeFieldMenu();
  };
  const onScroll = () => closeFieldMenu();
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onScroll);
  cleanupFns = [
    () => window.removeEventListener('pointerdown', onPointerDown, true),
    () => window.removeEventListener('keydown', onKey),
    () => window.removeEventListener('scroll', onScroll, true),
    () => window.removeEventListener('resize', onScroll),
  ];
  document.body.appendChild(menu);
  currentMenu = menu;
  const w = menu.offsetWidth || 160;
  const h = menu.offsetHeight || 110;
  menu.style.left = `${Math.max(8, Math.min(clientX, window.innerWidth - w - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(clientY, window.innerHeight - h - 8))}px`;
}
