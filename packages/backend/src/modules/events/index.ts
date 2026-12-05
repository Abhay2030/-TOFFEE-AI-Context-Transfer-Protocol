import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { sseService } from '../../services/sse.service.js';
import { isOriginAllowed } from '../../config/cors.js';

const eventsModule: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // We use standard Fastify hooks, requiring a valid Firebase Token to connect
  fastify.addHook('onRequest', fastify.verifyFirebaseToken);

  fastify.get('/stream', async (request, reply) => {
    const userId = request.firebaseUser.uid;

    // Tell Fastify we are taking full control of the raw response stream
    reply.hijack();

    // Explicitly set CORS headers only for allowed origins
    const origin = request.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      reply.raw.setHeader('Access-Control-Allow-Origin', origin);
      reply.raw.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    // Set headers for Server-Sent Events
    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache');
    reply.raw.setHeader('Connection', 'keep-alive');
    reply.raw.flushHeaders();

    // Register this client connection
    sseService.addClient(userId, reply);
  });
};

export default eventsModule;
