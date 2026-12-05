import { env } from './env.js';

const STATIC_ALLOWED_ORIGINS = [
  'https://toffee.ai',
  'https://toffee-ai-context-transfer-protocol-red.vercel.app',
];

export function isOriginAllowed(origin: string | undefined): boolean {
  if (env.NODE_ENV !== 'production') {
    return true;
  }

  if (!origin) {
    return true;
  }

  if (STATIC_ALLOWED_ORIGINS.includes(origin) || origin === env.FRONTEND_URL) {
    return true;
  }

  if (origin.endsWith('.vercel.app')) {
    return true;
  }

  if (env.EXTENSION_ID) {
    return (
      origin === `extension://${env.EXTENSION_ID}` ||
      origin === `chrome-extension://${env.EXTENSION_ID}`
    );
  }

  return origin.startsWith('extension://') || origin.startsWith('chrome-extension://');
}
