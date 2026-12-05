// ============================================================
// Environment Configuration with Zod Validation
// ============================================================

import { z } from 'zod';
import 'dotenv/config';

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  FRONTEND_URL: z.preprocess(emptyToUndefined, z.string().url().default('https://toffee-ai-context-transfer-protocol-red.vercel.app')),
  ADMIN_EMAILS: z.preprocess(emptyToUndefined, z.string().optional()),

  // Database
  DATABASE_URL: z.string().url().default('postgresql://toffee:toffee@localhost:5432/toffee'),
  REDIS_URL: z.preprocess(emptyToUndefined, z.string().optional()),

  // Firebase
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_SERVICE_ACCOUNT_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  // HMAC Bundle Signing
  HMAC_SECRET: z.string().min(32, 'HMAC_SECRET must be at least 32 characters long for security'),
  EXTENSION_ID: z.preprocess(
    emptyToUndefined,
    z.string().length(32, 'Microsoft Edge extension IDs are exactly 32 characters').optional()
  ),

  // JWT (kept for backward compat — refresh token expiry config)
  JWT_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  // AI Providers
  ANTHROPIC_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  OPENAI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  // AWS
  AWS_REGION: z.string().default('us-east-1'),
  AWS_S3_BUCKET: z.string().default('toffee-bundles'),
  AWS_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  AWS_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  // OAuth
  GOOGLE_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
  GITHUB_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  GITHUB_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
