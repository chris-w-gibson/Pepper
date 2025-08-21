import type { UserId } from '@pepper/shared';
import { redisService } from './redis.service';

interface WebSocketMessage {
  type: string;
  data: any;
}

export class WebSocketService {
  private connections: Map<UserId, Set<any>> = new Map();

  // Register a WebSocket connection for a user
  registerConnection(userId: UserId, ws: any): void {
    if (!this.connections.has(userId)) {
      this.connections.set(userId, new Set());
    }
    this.connections.get(userId)!.add(ws);

    // Handle disconnect
    ws.on('close', () => {
      const userConnections = this.connections.get(userId);
      if (userConnections) {
        userConnections.delete(ws);
        if (userConnections.size === 0) {
          this.connections.delete(userId);
        }
      }
    });
  }

  // Send message to specific user
  async sendToUser(userId: UserId, message: WebSocketMessage): Promise<void> {
    const connections = this.connections.get(userId);

    if (connections && connections.size > 0) {
      // Direct WebSocket delivery
      const messageStr = JSON.stringify(message);
      connections.forEach((ws) => {
        if (ws.readyState === 1) {
          // OPEN state
          ws.send(messageStr);
        }
      });
    } else {
      // Fallback: Store in Redis for polling clients
      const key = `ws_messages:${userId}`;
      await redisService.lpush(key, JSON.stringify(message));
      // Expire after 5 minutes
      await redisService.expire(key, 300);
    }
  }

  // Broadcast to multiple users
  async broadcast(userIds: UserId[], message: WebSocketMessage): Promise<void> {
    await Promise.all(userIds.map((userId) => this.sendToUser(userId, message)));
  }

  // Get pending messages for polling clients
  async getPendingMessages(userId: UserId): Promise<WebSocketMessage[]> {
    const key = `ws_messages:${userId}`;
    const messages = await redisService.lrange(key, 0, -1);

    if (messages.length > 0) {
      // Clear the messages after retrieval
      await redisService.del(key);
      return messages.map((msg) => JSON.parse(msg));
    }

    return [];
  }

  // Send pepper balance update (US-008 AC4: Balance updates within <2s)
  async sendPepperBalanceUpdate(
    userId: UserId,
    newBalance: number,
    transaction?: any,
  ): Promise<void> {
    await this.sendToUser(userId, {
      type: 'pepper_balance_update',
      data: {
        balance: newBalance,
        transaction,
        timestamp: new Date().toISOString(),
      },
    });
  }

  // Send notification
  async sendNotification(
    userId: UserId,
    notification: {
      id: string;
      type: string;
      title: string;
      message: string;
      data?: any;
    },
  ): Promise<void> {
    await this.sendToUser(userId, {
      type: 'notification',
      data: notification,
    });
  }

  // Get active connection count for a user
  getConnectionCount(userId: UserId): number {
    return this.connections.get(userId)?.size || 0;
  }

  // Check if user is connected
  isUserConnected(userId: UserId): boolean {
    return this.getConnectionCount(userId) > 0;
  }
}
