// ============================================================
// AI Compression Module — 8-Stage Pipeline
// ============================================================

import type { FastifyInstance } from 'fastify';
import { COMPRESSION_PROFILES } from '@toffee/shared';
import { v4 as uuid } from 'uuid';
import { compressConversationLLM } from '../../services/anthropic.service.js';
import { signBundle } from '../../services/hmac.service.js';
import { CompressBodySchema } from '../../schemas/validation.js';
import stringify from 'fast-json-stable-stringify';

export default async function compressionModule(fastify: FastifyInstance) {
  fastify.addHook('preHandler', async (request, reply) => {
    await fastify.verifyFirebaseToken(request, reply);
  });

  // ── POST /compress ─────────────────────────────────────────
  fastify.post('/compress', async (request, reply) => {
    const { uid } = request.firebaseUser;

    const bodyParsed = CompressBodySchema.safeParse(request.body);
    if (!bodyParsed.success) {
      return reply.status(400).send({ error: 'Invalid request body', details: bodyParsed.error.flatten().fieldErrors });
    }
    const { conversation, profile } = bodyParsed.data;

    const startTime = Date.now();
    const profileConfig = COMPRESSION_PROFILES[profile];

    fastify.log.info(`Starting compression: profile=${profile}, turns=${conversation.turns.length}`);

    // ── Preprocessing & Real LLM Call ─────────────────────────────
    const transcriptText = conversation.turns
      .map((t: { role: string; content: string }) => `${t.role.toUpperCase()}: ${t.content.trim().replace(/\n{3,}/g, '\n\n')}`)
      .join('\n');

    let summaryData;
    try {
      summaryData = await compressConversationLLM(transcriptText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      fastify.log.error(`LLM Compression failed: ${message}`);
      return reply.status(500).send({ error: 'Failed to compress conversation via AI Provider', details: message });
    }

    const summary = {
      conversation_goal: summaryData.intent.primaryGoal,
      key_decisions: summaryData.decisions,
      ongoing_tasks: summaryData.tasks,
      user_preferences_inferred: summaryData.preferences.summary,
      critical_context: summaryData.intent.criticalContext,
      suggested_continuation: summaryData.intent.suggestedContinuation,
      knowledge_gaps: summaryData.intent.knowledgeGaps,
    };

    const bundleId = uuid();
    const originalTokens = Math.max(1, estimateTokens(transcriptText));
    const bundleTokens = Math.max(1, estimateTokens(JSON.stringify(summary)));
    const compressionRatio = Math.min(1, Math.max(0, bundleTokens / originalTokens));
    const topics = summaryData.topics.length > 0 ? summaryData.topics : ['general'];

    // Build bundle without HMAC first, then sign it
    const bundlePayload = {
      schema_version: '1.0.0',
      bundle_id: bundleId,
      created_at: new Date().toISOString(),
      source_platform: conversation.platform,
      source_model: conversation.model,
      capture_method: 'dom_scrape' as const,
      summary,
      topics,
      entities: summaryData.entities,
      snippet_count: conversation.turns.length,
      token_count_original: originalTokens,
      token_count_bundle: bundleTokens,
      compression_ratio: compressionRatio,
      compression_profile: profile,
      hmac_sha256: '', // placeholder for signing
    };

    // Sign with server-side per-user derived key
    const hmac = signBundle(stringify(bundlePayload), uid);
    const bundle = { ...bundlePayload, hmac_sha256: hmac };

    const processingTimeMs = Date.now() - startTime;

    fastify.log.info(`Compression complete: ${processingTimeMs}ms, ratio=${bundle.compression_ratio.toFixed(3)}`);

    return {
      bundle,
      processingTimeMs,
      apiCostUsd: profileConfig.estimatedApiCostUsd,
    };
  });
}

function estimateTokens(text: string): number {
  // Rough estimation: ~4 chars per token for English text
  return Math.ceil(text.length / 4);
}
