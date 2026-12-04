const STORAGE_KEY = 'vinxa_owner_token';
const WEBHOOK_URL_KEY = 'vinxa_webhook_url';
const AUTO_WEBHOOK_KEY = 'vinxa_auto_webhook';
const HELP_DISMISSED_KEY = 'vinxa_help_seen';

export function getOwnerToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    let token = localStorage.getItem(STORAGE_KEY);
    if (!token || token.length < 16) {
      const bytes = new Uint8Array(24);
      crypto.getRandomValues(bytes);
      token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(STORAGE_KEY, token);
    }
    return token;
  } catch {
    return 'fallback-ephemeral-owner-token-1234';
  }
}

export function getSavedWebhookUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(WEBHOOK_URL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveWebhookSettings(url: string, autoSend: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WEBHOOK_URL_KEY, url.trim());
    localStorage.setItem(AUTO_WEBHOOK_KEY, autoSend ? 'true' : 'false');
  } catch {
    /* ignore */
  }
}

export function getAutoWebhookEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(AUTO_WEBHOOK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function hasSeenHelp(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(HELP_DISMISSED_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markHelpSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HELP_DISMISSED_KEY, 'true');
  } catch {
    /* ignore */
  }
}
