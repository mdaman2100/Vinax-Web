import { API_URL } from './constants';
import { getOwnerToken } from './owner-token';
import type {
  AskResponse,
  CreateMeetingPayload,
  ListMeetingsResponse,
  ShareResponse,
  UpdateMeetingPayload,
  WebhookResponse
} from './api-types';
import type { ActionItem, HealthStatus, Highlight, Meeting, MeetingFull } from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  includeOwner = true
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type') && init.body) {
    headers.set('content-type', 'application/json');
  }
  if (includeOwner) {
    headers.set('x-owner-token', getOwnerToken());
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store'
  });

  if (!res.ok) {
    let code = 'HTTP_ERROR';
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: { code?: string; message?: string } };
      if (data.error?.code) code = data.error.code;
      if (data.error?.message) message = data.error.message;
    } catch {
      /* non-json error */
    }
    throw new ApiError(res.status, code, message);
  }

  return (await res.json()) as T;
}

export const api = {
  health(): Promise<HealthStatus> {
    return request<HealthStatus>('/api/health', {}, false);
  },

  createMeeting(payload: Omit<CreateMeetingPayload, 'ownerToken'>): Promise<{ meeting: Meeting }> {
    return request<{ meeting: Meeting }>(
      '/api/meetings',
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, ownerToken: getOwnerToken() })
      },
      false
    );
  },

  listMeetings(q?: string): Promise<ListMeetingsResponse> {
    const query = q && q.trim().length > 0 ? `?q=${encodeURIComponent(q.trim())}` : '';
    return request<ListMeetingsResponse>(`/api/meetings${query}`);
  },

  getMeeting(id: string): Promise<MeetingFull> {
    return request<MeetingFull>(`/api/meetings/${encodeURIComponent(id)}`);
  },

  updateMeeting(id: string, patch: UpdateMeetingPayload): Promise<{ meeting: Meeting }> {
    return request<{ meeting: Meeting }>(`/api/meetings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
  },

  deleteMeeting(id: string): Promise<{ deleted: boolean; id: string }> {
    return request<{ deleted: boolean; id: string }>(
      `/api/meetings/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  retrySummarize(id: string, outputLanguage?: string): Promise<{ status: string }> {
    return request<{ status: string }>(`/api/meetings/${encodeURIComponent(id)}/summarize`, {
      method: 'POST',
      body: JSON.stringify({ outputLanguage })
    });
  },

  createShareLink(id: string): Promise<ShareResponse> {
    return request<ShareResponse>(`/api/meetings/${encodeURIComponent(id)}/share`, {
      method: 'POST'
    });
  },

  revokeShareLink(id: string): Promise<{ revoked: boolean }> {
    return request<{ revoked: boolean }>(`/api/meetings/${encodeURIComponent(id)}/share`, {
      method: 'DELETE'
    });
  },

  getSharedMeeting(slug: string): Promise<MeetingFull> {
    return request<MeetingFull>(`/api/share/${encodeURIComponent(slug)}`, {}, false);
  },

  updateActionItem(
    id: number,
    patch: Partial<Pick<ActionItem, 'task' | 'owner' | 'due' | 'done'>>
  ): Promise<{ item: ActionItem }> {
    return request<{ item: ActionItem }>(`/api/action-items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
  },

  addHighlight(id: number | string, atMs: number, note = ''): Promise<{ highlight: Highlight }> {
    return request<{ highlight: Highlight }>(`/api/meetings/${encodeURIComponent(String(id))}/highlights`, {
      method: 'POST',
      body: JSON.stringify({ atMs, note })
    });
  },

  ask(question: string): Promise<AskResponse> {
    return request<AskResponse>('/api/ask', {
      method: 'POST',
      body: JSON.stringify({ question })
    });
  },

  sendWebhook(id: string, url: string): Promise<WebhookResponse> {
    return request<WebhookResponse>(`/api/meetings/${encodeURIComponent(id)}/webhook`, {
      method: 'POST',
      body: JSON.stringify({ url })
    });
  }
};
