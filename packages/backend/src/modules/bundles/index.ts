// ============================================================
// Bundles Module — CRUD + Cloud Storage
// ============================================================

import type { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import zlib from 'zlib';
import util from 'util';
import { env } from '../../config/env.js';
import { s3 } from '../../config/s3.js';
import {
  BundleListQuerySchema,
  CreateBundleBodySchema,
  MergeBundlesBodySchema,
  UpdateTagsBodySchema,
  UuidParamsSchema,
} from '../../schemas/validation.js';
import { sseService } from '../../services/sse.service.js';
import { ensureUserExists } from '../../services/user.service.js';

const gunzip = util.promisify(zlib.gunzip);
const gzip = util.promisify(zlib.gzip);

async function decodeS3BundleJson(body: { transformToByteArray: () => Promise<Uint8Array> }): Promise<Record<string, unknown>> {
  const rawBytes = Buffer.from(await body.transformToByteArray());
  try {
    const jsonBytes = await gunzip(rawBytes);
    return JSON.parse(jsonBytes.toString('utf-8')) as Record<string, unknown>;
  } catch {
    // Fallback in case a legacy object was stored as base64-encoded gzipped text
    const decodedB64 = Buffer.from(rawBytes.toString('utf-8'), 'base64');
    const jsonBytes = await gunzip(decodedB64);
    return JSON.parse(jsonBytes.toString('utf-8')) as Record<string, unknown>;
  }
}

export default async function bundlesModule(fastify: FastifyInstance) {
  // Auth preHandler for all routes in this module (Firebase)
  fastify.addHook('preHandler', async (request, reply) => {
    await fastify.verifyFirebaseToken(request, reply);
  });

  // ── GET / — List bundles ───────────────────────────────────
  fastify.get('/', async (request, reply) => {
    const { uid } = request.firebaseUser;

    const queryParsed = BundleListQuerySchema.safeParse(request.query);
    if (!queryParsed.success) {
      return reply.status(400).send({ error: 'Invalid query parameters', details: queryParsed.error.flatten().fieldErrors });
    }
    const { page, pageSize, tag, search } = queryParsed.data;

    let whereClause = 'WHERE user_id = $1';
    const filterParams: unknown[] = [uid];
    let paramIdx = 2;

    if (tag) {
      whereClause += ` AND ($${paramIdx} = ANY(tags) OR LOWER(source_platform) = LOWER($${paramIdx}))`;
      filterParams.push(tag);
      paramIdx++;
    }

    if (search) {
      whereClause += ` AND (display_name ILIKE $${paramIdx} OR source_platform ILIKE $${paramIdx} OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE $${paramIdx}))`;
      filterParams.push(`%${search}%`);
      paramIdx++;
    }

    const listQuery = `SELECT id, display_name, source_platform, source_model, compression_profile, token_count_original, token_count_bundle, tags, created_at, updated_at FROM toffee_bundles ${whereClause} ORDER BY created_at DESC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
    const listParams = [...filterParams, pageSize, (page - 1) * pageSize];

    const [result, countResult] = await Promise.all([
      fastify.pg.query(listQuery, listParams),
      fastify.pg.query(`SELECT COUNT(*) FROM toffee_bundles ${whereClause}`, filterParams),
    ]);

    return {
      bundles: result.rows,
      total: parseInt(countResult.rows[0].count, 10),
      page,
      pageSize,
    };
  });

  // ── POST / — Create bundle ─────────────────────────────────
  fastify.post('/', async (request, reply) => {
    const { uid, email } = request.firebaseUser;

    const bodyParsed = CreateBundleBodySchema.safeParse(request.body);
    if (!bodyParsed.success) {
      return reply.status(400).send({ error: 'Invalid request body', details: bodyParsed.error.flatten().fieldErrors });
    }
    const body = bodyParsed.data;

    let bundleId = body.id || uuid();
    if (body.id) {
      const existing = await fastify.pg.query(
        'SELECT user_id, s3_key FROM toffee_bundles WHERE id = $1',
        [body.id]
      );
      if (existing.rows.length > 0) {
        if (existing.rows[0].user_id === uid) {
          return reply.status(200).send({ id: body.id, s3Key: existing.rows[0].s3_key, alreadyExists: true });
        }
        // Never overwrite or expose another user's bundle ID
        bundleId = uuid();
      }
    }

    const s3Key = `bundles/${uid}/${bundleId}.toffee`;
    const clampedRatio = Math.min(1, Math.max(0, body.compression_ratio));

    const client = await fastify.pg.connect();
    try {
      await client.query('BEGIN');
      await ensureUserExists(client, { uid, email });

      // Store metadata in PostgreSQL
      await client.query(
        `INSERT INTO toffee_bundles (id, user_id, display_name, source_platform, source_model, compression_profile, token_count_original, token_count_bundle, compression_ratio, s3_key, tags)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [bundleId, uid, body.display_name, body.source_platform, body.source_model, body.compression_profile, body.token_count_original, body.token_count_bundle, clampedRatio, s3Key, body.tags]
      );

      // Upload to S3
      await s3.send(new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: s3Key,
        Body: Buffer.from(body.bundle_data, 'base64'),
        ContentType: 'application/x-toffee',
        ServerSideEncryption: 'aws:kms',
      }));

      await client.query('COMMIT');
      fastify.log.info(`Bundle created: ${bundleId} for user ${uid}`);

      // Emit Server-Sent Event to connected dashboards
      sseService.sendToUser(uid, 'new_bundle', { id: bundleId, display_name: body.display_name });

      return reply.status(201).send({ id: bundleId, s3Key });
    } catch (error) {
      await client.query('ROLLBACK');
      fastify.log.error(error);
      return reply.status(500).send({ error: 'Failed to create bundle' });
    } finally {
      client.release();
    }
  });

  // ── POST /merge — Merge multiple bundles ───────────────────
  fastify.post('/merge', async (request, reply) => {
    const { uid, email } = request.firebaseUser;

    const bodyParsed = MergeBundlesBodySchema.safeParse(request.body);
    if (!bodyParsed.success) {
      return reply.status(400).send({ error: 'Invalid merge request', details: bodyParsed.error.flatten().fieldErrors });
    }
    const { bundleIds, display_name } = bodyParsed.data;
    const uniqueBundleIds = Array.from(new Set(bundleIds));
    if (uniqueBundleIds.length < 2) {
      return reply.status(400).send({ error: 'Provide at least two distinct bundleIds to merge' });
    }

    const client = await fastify.pg.connect();
    let inTx = false;
    try {
      // 1. Fetch metadata and verify ownership
      const result = await client.query(
        'SELECT id, s3_key, token_count_original, token_count_bundle FROM toffee_bundles WHERE id = ANY($1) AND user_id = $2',
        [uniqueBundleIds, uid]
      );

      if (result.rows.length !== uniqueBundleIds.length) {
        return reply.status(404).send({ error: 'One or more bundles not found or access denied' });
      }

      // 2. Download from S3 and decompress
      const bundlesData: Array<{
        source_platform?: string;
        topics?: string[];
        snippet_count?: number;
        summary?: {
          conversation_goal?: string;
          critical_context?: string;
          key_decisions?: string[];
          ongoing_tasks?: string[];
          knowledge_gaps?: string[];
        };
      }> = [];
      let totalOriginalTokens = 0;
      let totalBundleTokens = 0;

      for (const row of result.rows) {
        totalOriginalTokens += Number(row.token_count_original) || 0;
        totalBundleTokens += Number(row.token_count_bundle) || 0;

        const s3Response = await s3.send(new GetObjectCommand({
          Bucket: env.AWS_S3_BUCKET,
          Key: row.s3_key,
        }));

        if (s3Response.Body) {
          const parsed = await decodeS3BundleJson(s3Response.Body);
          bundlesData.push(parsed);
        }
      }

      if (bundlesData.length === 0) {
        return reply.status(422).send({ error: 'Selected bundles contain no readable payload data' });
      }

      // 3. Merge payloads
      const newBundleId = uuid();
      const mergedTopics = new Set<string>();
      let mergedContext = '';
      let mergedGoal = '';

      bundlesData.forEach((b, index) => {
        if (Array.isArray(b.topics)) {
          b.topics.forEach((t) => mergedTopics.add(t));
        }
        mergedContext += `\n[Context from ${b.source_platform || 'Bundle ' + (index + 1)}]\n${b.summary?.critical_context || ''}\n`;
        if (b.summary?.conversation_goal) {
          mergedGoal += `${b.summary.conversation_goal}; `;
        }
      });

      const safeOriginalTokens = Math.max(1, totalOriginalTokens);
      const safeBundleTokens = Math.max(1, totalBundleTokens);
      const safeRatio = Math.min(1, Math.max(0, safeBundleTokens / safeOriginalTokens));

      const mergedBundle = {
        schema_version: '1.0.0',
        bundle_id: newBundleId,
        created_at: new Date().toISOString(),
        source_platform: 'toffee-stitched',
        source_model: 'multi-model-stitch',
        capture_method: 'dom_scrape',
        summary: {
          conversation_goal: mergedGoal.trim() || 'Merged conversation context',
          key_decisions: bundlesData.flatMap((b) => b.summary?.key_decisions || []),
          ongoing_tasks: bundlesData.flatMap((b) => b.summary?.ongoing_tasks || []),
          user_preferences_inferred: 'Mixed contexts',
          critical_context: mergedContext.trim() || 'Merged context',
          suggested_continuation: 'Review merged context.',
          knowledge_gaps: bundlesData.flatMap((b) => b.summary?.knowledge_gaps || []),
        },
        topics: mergedTopics.size > 0 ? Array.from(mergedTopics) : ['stitched-context'],
        snippet_count: bundlesData.reduce((acc, b) => acc + (b.snippet_count || 1), 0),
        token_count_original: safeOriginalTokens,
        token_count_bundle: safeBundleTokens,
        compression_ratio: safeRatio,
        compression_profile: 'standard',
        version: 1,
        hmac_sha256: '0'.repeat(64),
      };

      const finalJsonString = JSON.stringify(mergedBundle);
      const finalCompressedBytes = await gzip(Buffer.from(finalJsonString, 'utf-8'));
      const newS3Key = `bundles/${uid}/${newBundleId}.toffee`;

      await client.query('BEGIN');
      inTx = true;

      await ensureUserExists(client, { uid, email });

      // 4. Save to Postgres
      await client.query(
        `INSERT INTO toffee_bundles (id, user_id, display_name, source_platform, source_model, compression_profile, token_count_original, token_count_bundle, compression_ratio, s3_key, tags)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [newBundleId, uid, display_name || 'Stitched Context', 'toffee-stitched', 'multi-model-stitch', 'standard', safeOriginalTokens, safeBundleTokens, safeRatio, newS3Key, Array.from(mergedTopics)]
      );

      // 5. Upload to S3
      await s3.send(new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: newS3Key,
        Body: finalCompressedBytes,
        ContentType: 'application/x-toffee',
        ServerSideEncryption: 'aws:kms',
      }));

      await client.query('COMMIT');
      inTx = false;

      sseService.sendToUser(uid, 'new_bundle', { id: newBundleId, display_name: display_name || 'Stitched Context' });

      return reply.status(201).send({ id: newBundleId, s3Key: newS3Key });
    } catch (error: unknown) {
      if (inTx) await client.query('ROLLBACK');
      fastify.log.error(error);
      const message = error instanceof Error ? error.message : 'Failed to merge bundles';
      return reply.status(500).send({ error: message });
    } finally {
      client.release();
    }
  });

  // ── GET /tags — Get unique tags ─────────────────────────────
  fastify.get('/tags', async (request) => {
    const { uid } = request.firebaseUser;

    const result = await fastify.pg.query(
      'SELECT DISTINCT unnest(tags) as tag FROM toffee_bundles WHERE user_id = $1 ORDER BY tag ASC',
      [uid]
    );

    return { tags: result.rows.map((row) => row.tag) };
  });

  // ── GET /:id — Get bundle ──────────────────────────────────
  fastify.get('/:id', async (request, reply) => {
    const { uid } = request.firebaseUser;

    const paramsParsed = UuidParamsSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      return reply.status(400).send({ error: 'Invalid bundle ID', details: paramsParsed.error.flatten().fieldErrors });
    }
    const { id } = paramsParsed.data;

    const result = await fastify.pg.query(
      'SELECT * FROM toffee_bundles WHERE id = $1 AND user_id = $2',
      [id, uid]
    );

    if (result.rows.length === 0) {
      return reply.status(404).send({ error: 'Bundle not found' });
    }

    const bundle = result.rows[0];

    // Generate pre-signed URL for download
    const downloadUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: bundle.s3_key }),
      { expiresIn: 3600 }
    );

    return { ...bundle, downloadUrl };
  });

  // ── PATCH /:id/tags — Update bundle tags ───────────────────
  fastify.patch('/:id/tags', async (request, reply) => {
    const { uid } = request.firebaseUser;

    const paramsParsed = UuidParamsSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      return reply.status(400).send({ error: 'Invalid bundle ID', details: paramsParsed.error.flatten().fieldErrors });
    }
    const { id } = paramsParsed.data;

    const bodyParsed = UpdateTagsBodySchema.safeParse(request.body);
    if (!bodyParsed.success) {
      return reply.status(400).send({ error: 'Tags must be an array of strings', details: bodyParsed.error.flatten().fieldErrors });
    }
    const { tags } = bodyParsed.data;

    const result = await fastify.pg.query(
      'UPDATE toffee_bundles SET tags = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3 RETURNING id',
      [tags, id, uid]
    );

    if (result.rows.length === 0) {
      return reply.status(404).send({ error: 'Bundle not found' });
    }

    return { success: true };
  });

  // ── DELETE /:id — Delete bundle ────────────────────────────
  fastify.delete('/:id', async (request, reply) => {
    const { uid } = request.firebaseUser;

    const paramsParsed = UuidParamsSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      return reply.status(400).send({ error: 'Invalid bundle ID', details: paramsParsed.error.flatten().fieldErrors });
    }
    const { id } = paramsParsed.data;

    const result = await fastify.pg.query(
      'SELECT s3_key FROM toffee_bundles WHERE id = $1 AND user_id = $2',
      [id, uid]
    );

    if (result.rows.length === 0) {
      return reply.status(404).send({ error: 'Bundle not found' });
    }

    // Delete from PostgreSQL first inside the owner scope, then clean up S3
    await fastify.pg.query('DELETE FROM toffee_bundles WHERE id = $1 AND user_id = $2', [id, uid]);

    try {
      await s3.send(new DeleteObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: result.rows[0].s3_key,
      }));
    } catch (s3Err) {
      fastify.log.warn({ err: s3Err, s3Key: result.rows[0].s3_key }, 'Failed to delete S3 object after DB delete');
    }

    fastify.log.info(`Bundle deleted: ${id}`);

    return reply.status(204).send();
  });
}
