import fp from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import { WebSocketService } from '../services/websocket.service';
import type { UserId } from '@pepper/shared';

declare module 'fastify' {
  interface FastifyInstance {
    websocket: WebSocketService;
  }
}

const websocketPlugin: FastifyPluginAsync = async (fastify) => {
  const websocketService = new WebSocketService();

  // Register WebSocket support
  await fastify.register(import('@fastify/websocket'));

  // Decorate with WebSocket service
  fastify.decorate('websocket', websocketService);

  // WebSocket route for real-time messaging
  fastify.get('/ws', { websocket: true }, (connection, request) => {
    const socket = connection.socket;

    // Authenticate WebSocket connection
    const query = request.query as { token?: string };
    const token = query.token;

    if (!token) {
      socket.send(JSON.stringify({ type: 'error', data: { message: 'Authentication required' } }));
      socket.close();
      return;
    }

    // Verify JWT token
    let userId: UserId;
    try {
      const payload = fastify.jwt.verify<{ id: string }>(token);
      userId = payload.id as UserId;
    } catch (error) {
      socket.send(JSON.stringify({ type: 'error', data: { message: 'Invalid token' } }));
      socket.close();
      return;
    }

    // Register connection
    websocketService.registerConnection(userId, socket);

    // Send connection acknowledgment
    socket.send(
      JSON.stringify({
        type: 'connected',
        data: {
          userId,
          timestamp: new Date().toISOString(),
        },
      }),
    );

    // Handle incoming messages
    socket.on('message', async (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString());

        switch (data.type) {
          case 'ping':
            socket.send(JSON.stringify({ type: 'pong', data: { timestamp: Date.now() } }));
            break;

          case 'typing':
            // Broadcast typing indicator to conversation partner
            if (data.conversationId && data.recipientId) {
              await websocketService.sendToUser(data.recipientId, {
                type: 'typing',
                data: {
                  conversationId: data.conversationId,
                  userId,
                  isTyping: data.isTyping,
                },
              });
            }
            break;

          case 'read_receipt':
            // Send read receipt to message sender
            if (data.messageId && data.senderId) {
              await websocketService.sendToUser(data.senderId, {
                type: 'read_receipt',
                data: {
                  messageId: data.messageId,
                  readBy: userId,
                  readAt: new Date().toISOString(),
                },
              });
            }
            break;

          default:
            socket.send(
              JSON.stringify({
                type: 'error',
                data: { message: 'Unknown message type' },
              }),
            );
        }
      } catch (error) {
        fastify.log.error(error);
        socket.send(
          JSON.stringify({
            type: 'error',
            data: { message: 'Invalid message format' },
          }),
        );
      }
    });

    // Handle errors
    socket.on('error', (error) => {
      fastify.log.error({ userId, error }, 'WebSocket error');
    });

    // Log disconnection
    socket.on('close', () => {
      fastify.log.info({ userId }, 'WebSocket disconnected');
    });
  });

  // Polling endpoint for clients without WebSocket support
  fastify.get(
    '/api/v1/messages/poll',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const messages = await websocketService.getPendingMessages(userId);

      return reply.send({
        messages,
        timestamp: new Date().toISOString(),
      });
    },
  );
};

export default fp(websocketPlugin, {
  name: 'websocket',
  dependencies: ['jwt'],
});
