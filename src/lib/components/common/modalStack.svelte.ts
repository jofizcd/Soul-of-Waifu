const stack: symbol[] = [];
export function pushModal(id: symbol): () => void {
  stack.push(id);
  return () => {
    const at = stack.indexOf(id);
    if (at >= 0) stack.splice(at, 1);
  };
}
export function popModal(id: symbol): void {
  const at = stack.indexOf(id);
  if (at >= 0) stack.splice(at, 1);
}
export function isTopModal(id: symbol): boolean {
  return stack[stack.length - 1] === id;
}
const FOCUSABLE = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');
function firstFocusable(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  return root.querySelector<HTMLElement>(FOCUSABLE);
}
export function trapFocus(root: HTMLElement | null) {
  return (e: FocusEvent) => {
    if (!root) return;
    const target = e.target as HTMLElement | null;
    if (target && root.contains(target)) return;
    (firstFocusable(root) || root).focus();
  };
}
export function focusOnOpen(root: HTMLElement | null): void {
  if (!root) return;
  queueMicrotask(() => {
    if (!root.isConnected) return;
    (firstFocusable(root) || root).focus();
  });
}
