import { z } from 'zod';
import { env, useMockLlm } from '../env.js';

const actionItemInputSchema = z
  .object({
    task: z.string().min(1).max(300),
    owner: z.string().min(1).max(80).optional(),
    owner_name: z.string().min(1).max(80).optional(),
    owner_email: z.string().email().nullable().optional().catch(null),
    due: z.string().max(80).nullable().default(null)
  })
  .transform((a) => ({
    task: a.task,
    owner: (a.owner_name || a.owner || 'Unassigned').trim() || 'Unassigned',
    owner_email: a.owner_email ?? null,
    due: a.due ?? null
  }));

export const notesSchema = z.object({
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(4000),
  decisions: z.array(z.string().min(1).max(300)).max(20).default([]),
  action_items: z.array(actionItemInputSchema).max(30).default([]),
  topics: z.array(z.string().min(1).max(60)).max(12).default([])
});

export type MeetingNotes = z.infer<typeof notesSchema>;

export class LlmError extends Error {}

/**
 * Defensive JSON extraction from model output:
 * strips markdown code fences, finds the outermost {...} block, and repairs
 * trailing commas before giving up.
 */
export function extractJson(raw: string): unknown {
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) {
    throw new LlmError('No JSON object found in model output');
  }

  let candidate = s.slice(first, last + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    candidate = candidate.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(candidate);
    } catch {
      throw new LlmError('Model output was not parseable JSON');
    }
  }
}

async function callOpenAi(system: string, user: string): Promise<string> {
  const base = env.OPENAI_BASE_URL.replace(/\/+$/, '');
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${env.OPENAI_API_KEY ?? ''}`
  };
  const payload = {
    model: env.OPENAI_MODEL,
    temperature: 0.2,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ]
  };

  let res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...payload, response_format: { type: 'json_object' } }),
    signal: AbortSignal.timeout(60_000)
  });

  if (res.status === 400) {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000)
    });
  }

  if (!res.ok) {
    throw new LlmError(`OpenAI API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? '';
}

async function callAnthropic(system: string, user: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY ?? '',
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 2000,
      temperature: 0.2,
      system,
      messages: [{ role: 'user', content: user }]
    }),
    signal: AbortSignal.timeout(60_000)
  });

  if (!res.ok) {
    throw new LlmError(`Anthropic API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  return (data.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('');
}

/**
 * Ask the LLM for JSON. Parses defensively and retries ONCE with a stricter
 * instruction if the first reply is not valid JSON.
 */
export async function llmJson<T>(
  system: string,
  user: string,
  validate: (value: unknown) => T
): Promise<T> {
  const call = env.LLM_PROVIDER === 'anthropic' ? callAnthropic : callOpenAi;
  const attempt = async (userMsg: string): Promise<T> => validate(extractJson(await call(system, userMsg)));

  try {
    return await attempt(user);
  } catch (firstError) {
    try {
      return await attempt(
        `${user}\n\nIMPORTANT: Your previous reply was not valid JSON matching the schema. Reply with ONLY a single valid JSON object — no prose, no markdown fences.`
      );
    } catch {
      throw firstError instanceof Error ? firstError : new LlmError('LLM request failed');
    }
  }
}

export function llmProviderName(): string {
  return useMockLlm() ? 'mock' : env.LLM_PROVIDER;
}
