import type { FastifyInstance } from 'fastify';
import { ContactFormBodySchema } from '../../schemas/validation.js';
import { firebaseAuth } from '../../config/firebase.js';

export default async function contactModule(fastify: FastifyInstance) {
  // Optionally decode Firebase user if token is present, without failing if missing/invalid.
  fastify.addHook('preHandler', async (request) => {
    try {
      const authHeader = request.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const decoded = await firebaseAuth.verifyIdToken(authHeader.substring(7));
        request.firebaseUser = {
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
        };
      }
    } catch {
      // Ignore errors for optional auth
    }
  });

  fastify.post('/', async (request, reply) => {
    // 1. Validate the body
    const bodyResult = ContactFormBodySchema.safeParse(request.body);
    if (!bodyResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: bodyResult.error.format(),
      });
    }

    const { name, email, topic, message } = bodyResult.data;
    const userId = request.firebaseUser?.uid ?? null;

    const client = await fastify.pg.connect();
    try {
      await client.query(
        `INSERT INTO contact_messages (name, email, topic, message, user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [name, email, topic, message, userId]
      );

      return reply.status(201).send({ success: true, message: 'Message sent successfully' });
    } catch (error) {
      fastify.log.error(error, 'Error inserting contact message');
      return reply.status(500).send({ error: 'Failed to save message' });
    } finally {
      client.release();
    }
  });
}
