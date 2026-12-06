import { i18n } from '../i18n/translations.svelte';

export type ToastType = 'success' | 'info' | 'warning' | 'error';
export interface ToastItem {
  id: string;
  title: string;
  text: string;
  type: ToastType;
  duration: number;
}
class ToastManager {
  toasts = $state<ToastItem[]>([]);
  show(text: string, title = '', type: ToastType = 'info', duration = 3500) {
    const id = Math.random().toString(36).substring(2, 9);
    const item: ToastItem = { id, title, text, type, duration };
    this.toasts = [...this.toasts, item];
    if (duration > 0) {
      setTimeout(() => {
        this.dismiss(id);
      }, duration);
    }
  }
  success(text: string, title = i18n.t.common.toastSuccess) {
    this.show(text, title, 'success');
  }
  info(text: string, title = i18n.t.common.toastInfo) {
    this.show(text, title, 'info');
  }
  warning(text: string, title = i18n.t.common.toastWarning) {
    this.show(text, title, 'warning');
  }
  error(text: string, title = i18n.t.common.toastError) {
    this.show(text, title, 'error', 5000);
  }
  dismiss(id: string) {
    this.toasts = this.toasts.filter(t => t.id !== id);
  }
}
export const toastStore = new ToastManager();
export function sow_toast(text: string, title = '', type: ToastType = 'info', duration = 3500) {
  toastStore.show(text, title, type, duration);
}
