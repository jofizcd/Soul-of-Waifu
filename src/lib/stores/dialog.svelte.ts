import { i18n } from '../i18n/translations.svelte';
export type ConfirmChoice = 'confirm' | 'extra' | 'cancel';
export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  text: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  extraText: string;
  resolve?: (value: boolean) => void;
  resolveChoice?: (value: ConfirmChoice) => void;
}
export interface InputDialogState {
  isOpen: boolean;
  title: string;
  label: string;
  value: string;
  multiline?:boolean;
  placeholder: string;
  confirmText: string;
  cancelText: string;
  resolve?: (value: string | null) => void;
}
export type SelectOption = string | { value: string; label: string };
export interface SelectDialogState {
  isOpen: boolean;
  title: string;
  label: string;
  items: SelectOption[];
  selectedItem: string;
  confirmText: string;
  cancelText: string;
  resolve?: (value: string | null) => void;
}
export type ModalType = 'voice' | 'call' | 'call_mode' | 'expressions' | 'soul_memory' | 'context' | 'stage_context' | 'wallpaper' | 'lounge_wallpaper' | 'gateway_detail' | 'about' | 'author_notes' | 'summary' | 'character_detail' | 'character_picker' | 'persona_picker' | 'provider_picker' | 'import_source' | 'import_source_pick_file' | 'inventory' | 'logs' | null;
export interface ActiveModalState {
  type: ModalType;
  data?: any;
}
class DialogManager {
  confirmState = $state<ConfirmDialogState>({
    isOpen: false,
    title: '',
    text: '',
    confirmText: '',
    cancelText: '',
    danger: false,
    extraText: ''
  });
  inputState = $state<InputDialogState>({
    isOpen: false,
    title: '',
    label: '',
    value: '',
    placeholder: '',
    confirmText: '',
    cancelText: ''
  });
  selectState = $state<SelectDialogState>({
    isOpen: false,
    title: '',
    label: '',
    items: [],
    selectedItem: '',
    confirmText: '',
    cancelText: ''
  });
  activeModal = $state<ActiveModalState>({
    type: null,
    data: null
  });
  confirm(
    title: string,
    text: string,
    confirmText?: string,
    cancelText?: string,
    danger = false
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const pending = this.confirmState;
      if (pending?.isOpen) {
        if (pending.resolveChoice) pending.resolveChoice('cancel');
        else if (pending.resolve) pending.resolve(false);
      }
      this.confirmState = {
        isOpen: true,
        title,
        text,
        confirmText: confirmText || i18n.t.common.dialogConfirm,
        cancelText: cancelText || i18n.t.common.dialogCancel,
        danger,
        extraText: '',
        resolve
      };
    });
  }
  confirmWithExtra(
    title: string,
    text: string,
    confirmText: string,
    extraText: string,
    cancelText?: string,
    danger = true,
  ): Promise<ConfirmChoice> {
    return new Promise((resolve) => {
      const pending = this.confirmState;
      if (pending?.isOpen) {
        if (pending.resolveChoice) pending.resolveChoice('cancel');
        else if (pending.resolve) pending.resolve(false);
      }
      this.confirmState = {
        isOpen: true,
        title,
        text,
        confirmText: confirmText || i18n.t.common.dialogConfirm,
        cancelText: cancelText || i18n.t.common.dialogCancel,
        danger,
        extraText,
        resolveChoice: resolve,
      };
    });
  }
  resolveConfirm(value: boolean) {
    this.resolveConfirmChoice(value ? 'confirm' : 'cancel');
  }
  resolveConfirmChoice(choice: ConfirmChoice) {
    const st = this.confirmState;
    if (st.resolveChoice) {
      st.resolveChoice(choice);
      delete st.resolveChoice;
    } else if (st.resolve) {
      st.resolve(choice === 'confirm');
      delete st.resolve;
    }
    st.isOpen = false;
    st.extraText = '';
  }
  prompt(
    title: string,
    label: string,
    defaultValue = '',
    placeholder = '',
    confirmText?: string,
    cancelText?: string, multiline = false
  ): Promise<string | null> {
    return new Promise((resolve) => {
      if (this.inputState?.isOpen && this.inputState.resolve) {
        this.inputState.resolve(null);
      }
      this.inputState = {
        isOpen: true,
        title,
        label,
        value: defaultValue, multiline,
        placeholder,
        confirmText: confirmText || i18n.t.common.dialogAccept,
        cancelText: cancelText || i18n.t.common.dialogCancel,
        resolve
      };
    });
  }
  resolvePrompt(value: string | null) {
    if (this.inputState.resolve) {
      this.inputState.resolve(value);
      delete this.inputState.resolve;
    }
    this.inputState.isOpen = false;
  }
  select(
    title: string,
    label: string,
    items: SelectOption[],
    selected = '',
    confirmText?: string,
    cancelText?: string
  ): Promise<string | null> {
    const first = items[0];
    const defaultVal = typeof first === 'object' ? first.value : (first || '');
    return new Promise((resolve) => {
      if (this.selectState?.isOpen && this.selectState.resolve) {
        this.selectState.resolve(null);
      }
      this.selectState = {
        isOpen: true,
        title,
        label,
        items,
        selectedItem: selected || defaultVal,
        confirmText: confirmText || i18n.t.common.dialogSelect,
        cancelText: cancelText || i18n.t.common.dialogCancel,
        resolve
      };
    });
  }
  resolveSelect(value: string | null) {
    if (this.selectState.resolve) {
      this.selectState.resolve(value);
      delete this.selectState.resolve;
    }
    this.selectState.isOpen = false;
  }
  openModal(type: ModalType, data?: any) {
    this.activeModal = { type, data };
  }
  closeModal() {
    this.activeModal = { type: null, data: null };
  }
}
export const dialogStore = new DialogManager();
