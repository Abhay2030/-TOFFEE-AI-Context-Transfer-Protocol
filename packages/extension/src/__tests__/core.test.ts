import { describe, it, expect } from 'vitest';
import type { ToffeeBundle } from '@toffee/shared';
import { optimizeBundleForInjection } from '../core/injection/tokenOptimizer';
import { generateHMAC, verifyHMAC } from '../core/crypto';
import {
  gzipString,
  gunzipString,
  uint8ArrayToBase64,
  base64ToUint8Array,
} from '../core/compression';

function makeBundle(overrides: Partial<ToffeeBundle> = {}): ToffeeBundle {
  return {
    schema_version: '1.0.0',
    bundle_id: '123e4567-e89b-12d3-a456-426614174000',
    created_at: new Date().toISOString(),
    source_platform: 'chatgpt',
    source_model: 'gpt-4o',
    capture_method: 'dom_scrape',
    summary: {
      conversation_goal: 'Build an Edge extension',
      key_decisions: ['Use MV3'],
      ongoing_tasks: ['Publish to Edge Add-ons'],
      user_preferences_inferred: 'Concise TypeScript',
      critical_context: 'All core features implemented.',
      suggested_continuation: 'Run final verification.',
      knowledge_gaps: [],
      raw_excerpt: ['Quote 1', 'Quote 2'],
    },
    topics: ['edge', 'mv3', 'typescript', 'testing', 'toffee'],
    entities: [
      { name: 'Edge', type: 'product', mentions: 3 },
      { name: 'Toffee', type: 'project', mentions: 5 },
      { name: 'Vitest', type: 'tool', mentions: 2 },
      { name: 'Dexie', type: 'tool', mentions: 2 },
    ],
    snippet_count: 6,
    token_count_original: 5000,
    token_count_bundle: 1000,
    compression_ratio: 0.2,
    compression_profile: 'standard',
    version: 1,
    hmac_sha256: 'a'.repeat(64),
    ...overrides,
  };
}

describe('Extension Core Utilities', () => {
  describe('optimizeBundleForInjection', () => {
    it('resolves model ID keys from TOKEN_LIMITS without falling back to 8K', () => {
      const bundle = makeBundle({ token_count_bundle: 10_000 });
      // gpt-4o has 128,000 context window -> 50% budget = 64,000, so 10,000 tokens should not trim
      const res = optimizeBundleForInjection(bundle, { targetModel: 'gpt-4o' });
      expect(res.tokensTrimmed).toBe(0);
      expect(res.tokensProjected).toBe(10_000);
    });

    it('trims excerpts, entities, and topics when exceeding maxAbsoluteTokens', () => {
      const bundle = makeBundle({ token_count_bundle: 5000 });
      const res = optimizeBundleForInjection(bundle, {
        targetModel: 'gpt-4o',
        maxAbsoluteTokens: 100,
      });
      expect(res.tokensTrimmed).toBeGreaterThan(0);
      expect(res.optimizedBundle.summary.raw_excerpt).toBeUndefined();
      expect(res.optimizedBundle.topics.length).toBeLessThanOrEqual(3);
      expect(res.optimizedBundle.entities?.length).toBeLessThanOrEqual(2);
    });
  });

  describe('crypto HMAC helpers', () => {
    it('signs and verifies payload integrity', async () => {
      const payload = JSON.stringify({ hello: 'edge' });
      const sig = await generateHMAC(payload, 'secret-key-123');
      expect(sig).toMatch(/^[a-f0-9]{64}$/);
      expect(await verifyHMAC(payload, sig, 'secret-key-123')).toBe(true);
      expect(await verifyHMAC(payload + '!', sig, 'secret-key-123')).toBe(false);
    });
  });

  describe('compression helpers', () => {
    it('round-trips gzip and base64 conversion', async () => {
      const input = JSON.stringify({ msg: 'Hello Microsoft Edge', count: 42 });
      const gz = await gzipString(input);
      const b64 = uint8ArrayToBase64(gz);
      const back = await gunzipString(base64ToUint8Array(b64));
      expect(back).toBe(input);
    });
  });
});
