import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z
      .string()
      .default('http://localhost:3000')
      .describe(
        'Comma-separated allowed origins for CORS, e.g. http://localhost:3000,https://vinxa.vercel.app'
      ),
    DATABASE_URL: z.string().optional(),
    DB_DRIVER: z.enum(['postgres', 'sqlite']).default('sqlite'),
    SQLITE_PATH: z.string().default('./data/vinxa.db'),
    DEEPGRAM_API_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
    LLM_PROVIDER: z.enum(['openai', 'anthropic']).default('openai'),
    OPENAI_API_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
    OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
    OPENAI_MODEL: z.string().default('gpt-4o-mini'),
    ANTHROPIC_API_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
    ANTHROPIC_MODEL: z.string().default('claude-3-5-haiku-20241022'),
    DEMO_MODE: z.enum(['true', 'false']).default('false'),
    DEMO_SPEED: z.coerce.number().min(0.5).max(10).default(1),
    STORE_AUDIO: z.enum(['true', 'false']).default('false'),
    WEBHOOK_SECRET: z.string().default('change-me-in-production')
  })
  .superRefine((cfg, ctx) => {
    if (cfg.DB_DRIVER === 'postgres' && !cfg.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message:
          'DATABASE_URL is required when DB_DRIVER=postgres. Set it (Supabase/Neon/local) or use DB_DRIVER=sqlite for offline demo.'
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('\n[x] Invalid environment variables in server/.env:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  console.error('   Copy server/.env.example to server/.env and fill the values.\n');
  process.exit(1);
}

export const env = parsed.data;

export const allowedOrigins = env.WEB_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

/** Mock STT is used in DEMO_MODE or when no Deepgram key is configured. */
export function useMockStt(): boolean {
  return env.DEMO_MODE === 'true' || !env.DEEPGRAM_API_KEY;
}

/** Mock LLM is used in DEMO_MODE or when the configured provider has no key. */
export function useMockLlm(): boolean {
  if (env.DEMO_MODE === 'true') return true;
  if (env.LLM_PROVIDER === 'openai') return !env.OPENAI_API_KEY;
  return !env.ANTHROPIC_API_KEY;
}
