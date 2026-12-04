'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Link2Off,
  Send,
  Share2,
  Trash2
} from 'lucide-react';
import { api } from '@/lib/api';
import { downloadMarkdown } from '@/lib/markdown';
import { downloadPdf } from '@/lib/pdf';
import { getSavedWebhookUrl } from '@/lib/owner-token';
import type { MeetingFull } from '@/lib/types';
import { ModalDialog } from '../dialog';
import { useToast } from '../toast';
import { Button } from '../ui';

interface ShareControlsProps {
  full: MeetingFull;
  onShareChanged: (slug: string | null) => void;
  onDeleted: () => void;
}

export function ShareControls({ full, onShareChanged, onDeleted }: ShareControlsProps) {
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' && full.meeting.shareSlug
      ? `${window.location.origin}/share/${full.meeting.shareSlug}`
      : full.meeting.shareSlug
        ? `/share/${full.meeting.shareSlug}`
        : null;

  const handleCreateShare = async () => {
    setBusy(true);
    try {
      const res = await api.createShareLink(full.meeting.id);
      onShareChanged(res.slug);
      const url = `${window.location.origin}/share/${res.slug}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      pushToast('Share link created and copied to clipboard.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not create share link', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    pushToast('Share link copied.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async () => {
    setBusy(true);
    try {
      await api.revokeShareLink(full.meeting.id);
      onShareChanged(null);
      pushToast('Share link disabled.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not revoke link', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleWebhook = async () => {
    const url = getSavedWebhookUrl();
    if (!url) {
      pushToast('Configure your webhook URL in Settings first.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await api.sendWebhook(full.meeting.id, url);
      if (res.delivered) {
        pushToast(`Action items sent to webhook (HTTP ${res.status}).`, 'success');
      } else {
        pushToast(
          res.error || `Webhook returned HTTP ${res.status}. Check Settings.`,
          'error'
        );
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Webhook failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await api.deleteMeeting(full.meeting.id);
      setConfirmDeleteOpen(false);
      pushToast('Recording, transcript, and share link permanently deleted.', 'success');
      onDeleted();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => downloadMarkdown(full)}
          aria-label="Export Markdown"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export .md
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => downloadPdf(full)}
          aria-label="Export PDF"
        >
          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
          Export .pdf
        </Button>

        {full.meeting.shareSlug ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Copy link
            </Button>
            <Link
              href={`/share/${full.meeting.shareSlug}`}
              target="_blank"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              View shared
            </Link>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void handleRevoke()}
            >
              <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
              Disable link
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            size="sm"
            disabled={busy || full.meeting.status === 'recording'}
            onClick={() => void handleCreateShare()}
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Create share link
          </Button>
        )}

        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleWebhook()}>
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          Send action items
        </Button>

        <Button
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete permanently
        </Button>
      </div>

      <ModalDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete recording permanently?"
      >
        <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
          <p>
            This will permanently delete <strong>{full.meeting.title}</strong>, its transcript,
            summary, decisions, action items, highlights, and immediately revoke any active share
            link. This action cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              autoFocus
              onClick={() => setConfirmDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void handleDelete()}>
              Delete permanently
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
