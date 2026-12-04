'use client';

import { useEffect, useState } from 'react';
import { Check, Webhook } from 'lucide-react';
import { ThemeSelector } from '@/components/theme-toggle';
import { useToast } from '@/components/toast';
import { Button, Card } from '@/components/ui';
import {
  getAutoWebhookEnabled,
  getSavedWebhookUrl,
  saveWebhookSettings
} from '@/lib/owner-token';

export default function SettingsPage() {
  const { pushToast } = useToast();
  const [webhookUrl, setWebhookUrl] = useState('');
  const [autoSend, setAutoSend] = useState(false);

  useEffect(() => {
    setWebhookUrl(getSavedWebhookUrl());
    setAutoSend(getAutoWebhookEnabled());
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveWebhookSettings(webhookUrl, autoSend);
    pushToast('Settings saved locally in your browser.', 'success');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings &amp; Integrations
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize appearance and connect Vinxa Live action items to Azure DevOps, Jira, or Slack.
        </p>
      </div>

      <Card className="p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Follows your operating system preference by default, or pin light/dark mode.
        </p>
        <ThemeSelector />
      </Card>

      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Webhook className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Enterprise Webhook (Vinxa Integration)
          </h2>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Send meeting summaries, decisions, and action items to Azure DevOps, Jira, Slack, or a
          custom EVOCS automation endpoint. Requests include an HMAC-SHA256 signature in the{' '}
          <code className="font-mono">x-vinxa-signature</code> header.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="webhook-url" className="block text-xs font-semibold mb-1.5">
              Webhook URL
            </label>
            <input
              id="webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://your-automation.example.com/webhooks/vinxa"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={autoSend}
              onChange={(e) => setAutoSend(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <span>Automatically send action items to this webhook when a recording ends</span>
          </label>

          <Button type="submit" variant="primary" size="sm">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Save webhook settings
          </Button>
        </form>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Payload format
          </h3>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-xs text-slate-100 font-mono">
{`{
  "event": "meeting.completed",
  "meeting": { "id": "...", "title": "...", "durationMs": 42000 },
  "summary": "...",
  "decisions": ["..."],
  "action_items": [{ "task": "...", "owner": "Amit", "due": "Friday", "done": false }],
  "shareUrl": "http://localhost:3000/share/abc1234567"
}`}
          </pre>
        </div>
      </Card>
    </div>
  );
}
