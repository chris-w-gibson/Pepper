import { describe, expect, test, vi, beforeEach } from 'vitest';
import { build } from '../../app';
import type { FastifyInstance } from 'fastify';
import { createTestUser } from '../../utils/test-helpers';

describe('Dating Type Display Routes', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await build({ logger: false });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /dating-type-display/user/:userId', () => {
    test('returns dating type display for Active user', async () => {
      const userId = 'test-user-1';

      // Mock database response
      vi.spyOn(app.db, 'selectFrom').mockImplementation(
        () =>
          ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirst: vi.fn().mockResolvedValue({
              dating_type: 'Active',
            }),
          }) as any,
      );

      const response = await app.inject({
        method: 'GET',
        url: `/dating-type-display/user/${userId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body).toMatchObject({
        display: {
          type: 'Active',
          label: 'Active',
          color: '#0066CC',
          backgroundColor: '#E6F2FF',
          icon: '🏃',
          description: 'Loves adventure and staying on the move',
          colorScheme: {
            primary: '#0066CC',
            secondary: '#E6F2FF',
            text: '#0066CC',
            border: '#0066CC',
          },
        },
        isUndeclared: false,
      });
    });

    test('returns Undeclared type with prompt action', async () => {
      const userId = 'test-user-2';

      vi.spyOn(app.db, 'selectFrom').mockImplementation(
        () =>
          ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirst: vi.fn().mockResolvedValue({
              dating_type: 'Undeclared',
            }),
          }) as any,
      );

      const response = await app.inject({
        method: 'GET',
        url: `/dating-type-display/user/${userId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body).toMatchObject({
        display: {
          type: 'Undeclared',
          label: 'Undeclared',
          color: '#666666',
          backgroundColor: '#F5F5F5',
          icon: '❓',
          description: 'Set Yours',
        },
        isUndeclared: true,
        promptAction: '/quiz/start',
      });
    });

    test('returns 404 for non-existent user', async () => {
      vi.spyOn(app.db, 'selectFrom').mockImplementation(
        () =>
          ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirst: vi.fn().mockResolvedValue(null),
          }) as any,
      );

      const response = await app.inject({
        method: 'GET',
        url: '/dating-type-display/user/invalid-user',
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe('POST /dating-type-display/users/badges', () => {
    test('returns badge data for multiple users', async () => {
      const userIds = ['user1', 'user2', 'user3'];

      vi.spyOn(app.db, 'selectFrom').mockImplementation(
        () =>
          ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            execute: vi.fn().mockResolvedValue([
              { id: 'user1', dating_type: 'Active' },
              { id: 'user2', dating_type: 'Sincere' },
              { id: 'user3', dating_type: 'Undeclared' },
            ]),
          }) as any,
      );

      const response = await app.inject({
        method: 'POST',
        url: '/dating-type-display/users/badges',
        body: { userIds },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body).toHaveProperty('user1');
      expect(body).toHaveProperty('user2');
      expect(body).toHaveProperty('user3');

      expect(body.user1.display.type).toBe('Active');
      expect(body.user2.display.type).toBe('Sincere');
      expect(body.user3.isUndeclared).toBe(true);
    });

    test('returns error for empty userIds', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/dating-type-display/users/badges',
        body: { userIds: [] },
      });

      expect(response.statusCode).toBe(400);
    });

    test('returns error for too many userIds', async () => {
      const userIds = Array(101).fill('user');

      const response = await app.inject({
        method: 'POST',
        url: '/dating-type-display/users/badges',
        body: { userIds },
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).error).toContain('Maximum 100 users');
    });
  });

  describe('GET /dating-type-display/all-displays', () => {
    test('returns all dating type displays', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/dating-type-display/all-displays',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body.displays).toHaveLength(5); // All 5 dating types
      expect(body.displays.map((d) => d.type)).toContain('Active');
      expect(body.displays.map((d) => d.type)).toContain('Sincere');
      expect(body.displays.map((d) => d.type)).toContain('Fun');
      expect(body.displays.map((d) => d.type)).toContain('Chill');
      expect(body.displays.map((d) => d.type)).toContain('Undeclared');

      // Each should have colorScheme
      body.displays.forEach((display) => {
        expect(display).toHaveProperty('colorScheme');
        expect(display.colorScheme).toHaveProperty('primary');
        expect(display.colorScheme).toHaveProperty('secondary');
        expect(display.colorScheme).toHaveProperty('text');
        expect(display.colorScheme).toHaveProperty('border');
      });
    });
  });

  describe('GET /dating-type-display/me', () => {
    test('returns authenticated user dating type display', async () => {
      const { token, userId } = await createTestUser(app, {
        dating_type: 'Fun',
      });

      vi.spyOn(app.db, 'selectFrom').mockImplementation(
        () =>
          ({
            select: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
              dating_type: 'Fun',
            }),
          }) as any,
      );

      const response = await app.inject({
        method: 'GET',
        url: '/dating-type-display/me',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body.display.type).toBe('Fun');
      expect(body.display.icon).toBe('🎉');
      expect(body.isUndeclared).toBe(false);
    });

    test('returns 401 for unauthenticated request', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/dating-type-display/me',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
