import type { FastifyInstance } from 'fastify';
import { env } from '../../config/env.js';

export default async function adminModule(fastify: FastifyInstance) {
  // Auth & Admin preHandler for all routes in this module
  fastify.addHook('preHandler', async (request, reply) => {
    // 1. Verify the user is authenticated via Firebase
    await fastify.verifyFirebaseToken(request, reply);
    if (reply.sent || !request.firebaseUser) {
      return;
    }

    // 2. Verify the authenticated user is the designated admin
    const adminEmails = (env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const userEmail = request.firebaseUser.email?.toLowerCase();
    if (!userEmail || !adminEmails.includes(userEmail)) {
      return reply.status(403).send({ error: 'Forbidden: Admin access only' });
    }
  });

  // ── GET /contact/messages — List all contact messages ────────────────────
  fastify.get('/contact/messages', async (_request, reply) => {
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        'SELECT * FROM contact_messages ORDER BY created_at DESC'
      );
      
      return reply.status(200).send({ messages: result.rows });
    } catch (error) {
      fastify.log.error(error, 'Error fetching contact messages');
      return reply.status(500).send({ error: 'Failed to fetch messages' });
    } finally {
      client.release();
    }
  });
}
