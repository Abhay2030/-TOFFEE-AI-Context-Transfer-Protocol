import type { FastifyReply, FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    verifyFirebaseToken: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}
