<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { botbooruMe, openInBrowser } from '../../ipc';
  import type { BotbooruAccount, BotbooruAuthResult } from '../../types/contracts';
  import { ExternalLink, Loader2, LogOut, UserRound } from 'lucide-svelte';

  let {
    account,
    onclose,
    onsaved,
    onlogout,
  }: {
    account: BotbooruAccount | null;
    onclose: () => void;
    onsaved: (result: BotbooruAuthResult) => void | Promise<void>;
    onlogout: () => void | Promise<void>;
  } = $props();

  let tokenInput = $state('');
  let busy = $state<'' | 'token' | 'logout'>('');
  let error = $state('');

  function errorText(err: unknown): string {
    const raw = String(err ?? '').replace(/^Error:\s*/, '');
    if (raw.includes('BOTBOORU_TOKEN_REJECTED')) return i18n.t.gateway.botbooruAuthTokenInvalid;
    if (raw.includes('BOTBOORU_DESKTOP_ONLY')) return i18n.t.gateway.botbooruAuthDesktopOnly;
    return raw || i18n.t.gateway.botbooruAuthError;
  }

  async function submitToken(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const token = tokenInput.trim();
    if (!token) {
      error = i18n.t.gateway.botbooruAuthTokenInvalid;
      return;
    }
    busy = 'token';
    error = '';
    try {
      const res = await botbooruMe(token);
      await onsaved(res);
    } catch (err) {
      error = errorText(err);
    } finally {
      busy = '';
    }
  }

  async function logout() {
    if (busy) return;
    busy = 'logout';
    try {
      await onlogout();
    } finally {
      busy = '';
    }
  }

  function openRegister() {
    void openInBrowser('https://botbooru.com/account');
  }
</script>

<SowModal title={i18n.t.gateway.botbooruAccountTitle} maxWidth="max-w-md" {onclose}>
  <div class="flex flex-col gap-4">
    {#if account}
      <div class="auth-card flex flex-col gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="auth-avatar flex items-center justify-center shrink-0">
            <UserRound class="w-4 h-4" />
          </span>
          <div class="flex flex-col min-w-0">
            <span class="auth-username truncate">{account.username || 'BotBooru'}</span>
            <span class="auth-caption">{i18n.t.gateway.botbooruAuthLoggedInAs.replace('{name}', account.username || 'BotBooru')}</span>
          </div>
        </div>
        <div class="auth-divider"></div>
        <div class="flex flex-col gap-1">
          <span class="auth-status {account.show_nsfw ? 'on' : 'off'}">
            {account.show_nsfw ? i18n.t.gateway.botbooruNsfwShowOn : i18n.t.gateway.botbooruNsfwShowOff}
          </span>
          <span class="auth-hint">{i18n.t.gateway.botbooruNsfwHint}</span>
        </div>
      </div>
      <button type="button" class="auth-btn secondary w-full" onclick={logout} disabled={busy !== ''}>
        {#if busy === 'logout'}
          <Loader2 class="w-4 h-4 animate-spin" />
        {:else}
          <LogOut class="w-4 h-4" />
        {/if}
        <span>{i18n.t.gateway.botbooruAuthLogout}</span>
      </button>
    {:else}
      <p class="auth-intro">{i18n.t.gateway.botbooruAuthIntro}</p>

      <form class="auth-form" onsubmit={submitToken}>
        <div class="auth-field">
          <label for="botbooru-auth-token">{i18n.t.gateway.botbooruAuthTokenLabel}</label>
          <input
            id="botbooru-auth-token"
            type="password"
            bind:value={tokenInput}
            placeholder={i18n.t.gateway.botbooruAuthTokenPh}
            autocomplete="off"
            spellcheck="false"
            disabled={busy !== ''}
          />
        </div>
        <p class="auth-hint">{i18n.t.gateway.botbooruAuthTokenHint}</p>
        {#if error}
          <div class="auth-error" role="alert">{error}</div>
        {/if}
        <button type="submit" class="auth-btn w-full" disabled={busy !== ''}>
          {#if busy === 'token'}
            <Loader2 class="w-4 h-4 animate-spin" />
            <span>{i18n.t.gateway.botbooruAuthChecking}</span>
          {:else}
            <span>{i18n.t.gateway.botbooruAuthSaveToken}</span>
          {/if}
        </button>
      </form>

      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="auth-hint">{i18n.t.gateway.botbooruAuthNoAccount}</span>
        <button type="button" class="auth-link" onclick={openRegister}>
          <span>{i18n.t.gateway.botbooruAuthRegister}</span>
          <ExternalLink class="w-3 h-3" />
        </button>
      </div>
    {/if}
  </div>
</SowModal>

<style>
  .auth-intro {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: var(--text-secondary);
  }
  .auth-card {
    padding: 14px;
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 2px);
  }
  .auth-avatar {
    width: 34px;
    height: 34px;
    border-radius: calc(var(--ui-radius-sm) + 1px);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
    color: var(--accent-bright);
  }
  .auth-username {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .auth-caption {
    font-size: 12px;
    color: var(--text-muted);
  }
  .auth-status {
    font-size: 12px;
    font-weight: 600;
  }
  .auth-status.on {
    color: var(--success);
  }
  .auth-status.off {
    color: var(--text-muted);
  }
  .auth-hint {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--text-muted);
  }
  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .auth-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .auth-field label {
    font-size: 12px;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .auth-field input {
    height: 38px;
    padding: 0 12px;
    font-size: 13px;
    color: var(--text-primary);
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
    outline: none;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .auth-field input::placeholder {
    color: color-mix(in srgb, var(--text-primary) 35%, transparent);
  }
  .auth-field input:focus {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--glass-border));
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .auth-field input:disabled {
    opacity: 0.55;
  }
  .auth-btn {
    height: 38px;
    padding: 0 16px;
    border-radius: calc(var(--ui-radius-sm) + 1px);
    font-size: 13px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    cursor: pointer;
    color: var(--text-primary);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
    border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--glass-border));
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }
  .auth-btn:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 70%, var(--glass-border));
  }
  .auth-btn.secondary {
    background: transparent;
    border-color: var(--glass-border);
    color: var(--text-secondary);
  }
  .auth-btn.secondary:hover:not(:disabled) {
    background: color-mix(in srgb, var(--text-primary) 5%, transparent);
    border-color: var(--glass-border-strong);
    color: var(--text-primary);
  }
  .auth-btn:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .auth-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    font-size: 12px;
    font-weight: 500;
    color: var(--accent-bright);
    background: none;
    border: none;
    cursor: pointer;
  }
  .auth-link:hover {
    text-decoration: underline;
  }
  .auth-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: var(--text-muted);
  }
  .auth-divider::before,
  .auth-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--glass-border);
  }
  .auth-error {
    padding: 10px 12px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--text-primary);
    background: color-mix(in srgb, var(--danger) 12%, var(--bg-primary));
    border: 1px solid color-mix(in srgb, var(--danger) 40%, var(--glass-border));
    border-radius: calc(var(--ui-radius-sm) + 1px);
  }
</style>
