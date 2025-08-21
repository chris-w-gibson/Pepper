import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import pino from 'pino';

const loggingPlugin: FastifyPluginAsync = async (fastify) => {
  // Configure structured logging
  const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => {
        return { level: label };
      },
    },
    serializers: {
      req: (req: FastifyRequest) => ({
        id: req.id,
        method: req.method,
        url: req.url,
        path: req.routerPath,
        parameters: req.params,
        query: req.query,
        headers: {
          'user-agent': req.headers['user-agent'],
          'x-forwarded-for': req.headers['x-forwarded-for'],
          'x-real-ip': req.headers['x-real-ip'],
        },
        userId: req.user?.id,
        ip: req.ip,
      }),
      res: (res) => ({
        statusCode: res.statusCode,
      }),
      err: pino.stdSerializers.err,
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.password',
        'req.body.token',
        'req.body.receipt',
        'req.body.creditCard',
        '*.password',
        '*.token',
        '*.secret',
        '*.apiKey',
      ],
      censor: '[REDACTED]',
    },
    ...(process.env.NODE_ENV === 'production' && {
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: false,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
          singleLine: true,
        },
      },
    }),
  });

  // Log request context
  fastify.addHook('onRequest', async (request, reply) => {
    request.log = logger.child({
      requestId: request.id,
      userId: request.user?.id,
      sessionId: request.headers['x-session-id'],
      traceId: request.headers['x-trace-id'] || request.id,
    });

    request.log.info({
      msg: 'Request received',
      method: request.method,
      url: request.url,
      userAgent: request.headers['user-agent'],
    });
  });

  // Log response
  fastify.addHook('onResponse', async (request, reply) => {
    const duration = reply.getResponseTime();
    
    request.log.info({
      msg: 'Request completed',
      method: request.method,
      url: request.url,
      statusCode: reply.statusCode,
      duration,
    });

    // Log slow queries
    if (duration > 1000) {
      request.log.warn({
        msg: 'Slow request detected',
        method: request.method,
        url: request.url,
        duration,
      });
    }
  });

  // Log errors with full context
  fastify.setErrorHandler((error, request, reply) => {
    const errorId = crypto.randomUUID();
    
    request.log.error({
      msg: 'Request error',
      errorId,
      error: {
        message: error.message,
        stack: error.stack,
        code: error.code,
        statusCode: error.statusCode,
      },
      context: {
        method: request.method,
        url: request.url,
        params: request.params,
        query: request.query,
        userId: request.user?.id,
      },
    });

    // Return user-friendly error
    const statusCode = error.statusCode || 500;
    reply.status(statusCode).send({
      error: statusCode >= 500 ? 'Internal Server Error' : error.message,
      errorId,
      statusCode,
    });
  });

  // Audit logging for sensitive operations
  fastify.decorate('auditLog', function(action: string, details: Record<string, any>) {
    logger.info({
      type: 'AUDIT',
      action,
      userId: details.userId,
      targetId: details.targetId,
      details: details.data,
      timestamp: new Date().toISOString(),
      ip: details.ip,
      userAgent: details.userAgent,
    });
  });

  // Security event logging
  fastify.decorate('securityLog', function(event: string, details: Record<string, any>) {
    logger.warn({
      type: 'SECURITY',
      event,
      userId: details.userId,
      ip: details.ip,
      details: details.data,
      timestamp: new Date().toISOString(),
    });
  });

  // Business event logging
  fastify.decorate('businessLog', function(event: string, details: Record<string, any>) {
    logger.info({
      type: 'BUSINESS',
      event,
      userId: details.userId,
      details: details.data,
      timestamp: new Date().toISOString(),
    });
  });
};

declare module 'fastify' {
  interface FastifyInstance {
    auditLog: (action: string, details: Record<string, any>) => void;
    securityLog: (event: string, details: Record<string, any>) => void;
    businessLog: (event: string, details: Record<string, any>) => void;
  }
}

import crypto from 'crypto';

export default fp(loggingPlugin, {
  name: 'logging',
});