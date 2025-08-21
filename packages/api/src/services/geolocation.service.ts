import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import { redisService } from './redis.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface Location {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: Date;
}

export interface GeoValidationResult {
  isValid: boolean;
  distance?: number;
  isSpoofed?: boolean;
  suspicionReasons?: string[];
}

export interface ProximityCheckResult {
  withinRange: boolean;
  distance: number;
  lastSeenA?: Date;
  lastSeenB?: Date;
}

export class GeolocationService {
  private readonly EARTH_RADIUS_KM = 6371;
  private readonly GPS_UPDATE_INTERVAL_HOURS = 6; // AC1: GPS snapshot every 6h
  private readonly PROXIMITY_THRESHOLD_KM = 5; // AC3: 5km for verified meetings
  private readonly SPOOFING_THRESHOLD_KM = 500; // AC4: >500km jumps suspicious
  private readonly SPOOFING_TIME_THRESHOLD_HOURS = 1; // AC4: in <1h
  private readonly LOCATION_CACHE_TTL = 3600; // 1 hour cache

  async updateUserLocation(
    userId: UserId,
    location: Location,
    source: 'gps' | 'ip' = 'gps',
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Get previous location for spoofing check
    const previousLocation = await this.getUserLocation(userId, trx);

    // AC4: Suspicious spoofing detection
    if (previousLocation && previousLocation.location_updated_at) {
      const timeDiff = Date.now() - previousLocation.location_updated_at.getTime();
      const hoursDiff = timeDiff / (1000 * 60 * 60);

      if (hoursDiff < this.SPOOFING_TIME_THRESHOLD_HOURS) {
        const distance = this.calculateDistance(
          previousLocation.location_lat,
          previousLocation.location_lng,
          location.latitude,
          location.longitude,
        );

        if (distance > this.SPOOFING_THRESHOLD_KM) {
          // Flag for trust review
          await this.flagSuspiciousMovement(
            userId,
            {
              previousLocation: {
                lat: previousLocation.location_lat,
                lng: previousLocation.location_lng,
                timestamp: previousLocation.location_updated_at,
              },
              newLocation: {
                lat: location.latitude,
                lng: location.longitude,
                timestamp: new Date(),
              },
              distance,
              hoursDiff,
            },
            trx,
          );
        }
      }
    }

    // Update location in profile
    await trx
      .updateTable('profiles')
      .set({
        location_lat: location.latitude,
        location_lng: location.longitude,
        location_accuracy: location.accuracy || (source === 'gps' ? 10 : 1000),
        location_source: source,
        location_updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .execute();

    // Cache location for quick access
    const cacheKey = `location:${userId}`;
    await redisService.set(
      cacheKey,
      JSON.stringify({
        lat: location.latitude,
        lng: location.longitude,
        accuracy: location.accuracy,
        source,
        timestamp: Date.now(),
      }),
      this.LOCATION_CACHE_TTL,
    );

    // Record location history for analysis
    await this.recordLocationHistory(userId, location, source, trx);
  }

  async getUserLocation(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{
    location_lat: number;
    location_lng: number;
    location_accuracy: number;
    location_source: string;
    location_updated_at: Date;
  } | null> {
    // Check cache first
    const cacheKey = `location:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      const data = JSON.parse(cached);
      return {
        location_lat: data.lat,
        location_lng: data.lng,
        location_accuracy: data.accuracy,
        location_source: data.source,
        location_updated_at: new Date(data.timestamp),
      };
    }

    // Get from database
    const profile = await trx
      .selectFrom('profiles')
      .select([
        'location_lat',
        'location_lng',
        'location_accuracy',
        'location_source',
        'location_updated_at',
      ])
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (profile && profile.location_lat && profile.location_lng) {
      // Cache for next time
      await redisService.set(
        cacheKey,
        JSON.stringify({
          lat: profile.location_lat,
          lng: profile.location_lng,
          accuracy: profile.location_accuracy,
          source: profile.location_source,
          timestamp: profile.location_updated_at.getTime(),
        }),
        this.LOCATION_CACHE_TTL,
      );

      return profile as any;
    }

    return null;
  }

  async checkProximity(
    userIdA: UserId,
    userIdB: UserId,
    trx: KyselyDatabase = db,
  ): Promise<ProximityCheckResult> {
    const [locationA, locationB] = await Promise.all([
      this.getUserLocation(userIdA, trx),
      this.getUserLocation(userIdB, trx),
    ]);

    if (!locationA || !locationB) {
      return {
        withinRange: false,
        distance: Infinity,
      };
    }

    const distance = this.calculateDistance(
      locationA.location_lat,
      locationA.location_lng,
      locationB.location_lat,
      locationB.location_lng,
    );

    return {
      withinRange: distance <= this.PROXIMITY_THRESHOLD_KM,
      distance,
      lastSeenA: locationA.location_updated_at,
      lastSeenB: locationB.location_updated_at,
    };
  }

  async validateGeoMatch(
    userIdA: UserId,
    userIdB: UserId,
    conversationStartTime: Date,
    trx: KyselyDatabase = db,
  ): Promise<GeoValidationResult> {
    // AC3: Reviews tagged "Verified In-Person" if both GPS within 5km during conversation
    const proximityCheck = await this.checkProximity(userIdA, userIdB, trx);

    if (!proximityCheck.withinRange) {
      return {
        isValid: false,
        distance: proximityCheck.distance,
      };
    }

    // Check if locations were updated during conversation
    const conversationWindow = new Date(conversationStartTime.getTime() + 24 * 60 * 60 * 1000); // 24h window

    const validTimeRange =
      proximityCheck.lastSeenA &&
      proximityCheck.lastSeenB &&
      proximityCheck.lastSeenA >= conversationStartTime &&
      proximityCheck.lastSeenA <= conversationWindow &&
      proximityCheck.lastSeenB >= conversationStartTime &&
      proximityCheck.lastSeenB <= conversationWindow;

    return {
      isValid: validTimeRange && proximityCheck.withinRange,
      distance: proximityCheck.distance,
    };
  }

  async getLocationFromIP(ipAddress: string): Promise<Location | null> {
    // AC2: GPS denied → coarse IP geo lookup
    try {
      // In production, use a service like MaxMind GeoIP2
      // For now, return mock data
      console.log(`Getting location for IP: ${ipAddress}`);

      // Mock implementation
      return {
        latitude: 37.7749 + (Math.random() - 0.5) * 0.1,
        longitude: -122.4194 + (Math.random() - 0.5) * 0.1,
        accuracy: 5000, // 5km accuracy for IP geolocation
      };
    } catch (error) {
      console.error('Failed to get location from IP:', error);
      return null;
    }
  }

  async getUsersInRadius(
    centerLat: number,
    centerLng: number,
    radiusKm: number,
    limit: number = 100,
    trx: KyselyDatabase = db,
  ): Promise<
    Array<{
      userId: UserId;
      distance: number;
      lastSeen: Date;
    }>
  > {
    // Use Haversine formula in SQL for efficient radius search
    const users = await trx
      .selectFrom('profiles')
      .innerJoin('users', 'profiles.user_id', 'users.id')
      .select([
        'users.id',
        'profiles.location_lat',
        'profiles.location_lng',
        'profiles.location_updated_at',
        sql<number>`
          ${this.EARTH_RADIUS_KM} * 2 * ASIN(SQRT(
            POWER(SIN((${centerLat} - profiles.location_lat) * PI() / 180 / 2), 2) +
            COS(${centerLat} * PI() / 180) * COS(profiles.location_lat * PI() / 180) *
            POWER(SIN((${centerLng} - profiles.location_lng) * PI() / 180 / 2), 2)
          ))
        `.as('distance'),
      ])
      .where('users.is_suspended', '=', false)
      .where('profiles.location_lat', 'is not', null)
      .where('profiles.location_lng', 'is not', null)
      .having(sql`distance`, '<=', radiusKm)
      .orderBy('distance', 'asc')
      .limit(limit)
      .execute();

    return users.map((u) => ({
      userId: u.id as UserId,
      distance: u.distance,
      lastSeen: u.location_updated_at || new Date(0),
    }));
  }

  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    // Haversine formula
    const dLat = this.toRadians(lat2 - lat1);
    const dLng = this.toRadians(lng2 - lng1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return this.EARTH_RADIUS_KM * c;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private async flagSuspiciousMovement(
    userId: UserId,
    details: any,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // AC4: Suspicious spoofing triggers trust review
    await trx
      .insertInto('user_reports')
      .values({
        reporter_id: 'system' as UserId,
        reported_user_id: userId,
        report_type: 'other',
        description: `Suspicious movement detected: ${details.distance}km in ${details.hoursDiff}h`,
        context_type: 'location_update',
        device_info: JSON.stringify(details),
      })
      .execute();

    console.warn(`Location spoofing detected for user ${userId}:`, details);
  }

  private async recordLocationHistory(
    userId: UserId,
    location: Location,
    source: string,
    _trx: KyselyDatabase = db,
  ): Promise<void> {
    // Store location history for pattern analysis
    // In production, this might be a separate time-series database
    const key = `location:history:${userId}`;
    const history = {
      lat: location.latitude,
      lng: location.longitude,
      accuracy: location.accuracy,
      source,
      timestamp: Date.now(),
    };

    // Keep last 100 location updates
    await redisService.lpush(key, JSON.stringify(history));
    await redisService.ltrim(key, 0, 99);
    await redisService.expire(key, 30 * 24 * 60 * 60); // 30 days
  }

  async getLocationHistory(
    userId: UserId,
    limit: number = 10,
  ): Promise<
    Array<{
      lat: number;
      lng: number;
      accuracy?: number;
      source: string;
      timestamp: number;
    }>
  > {
    const key = `location:history:${userId}`;
    const history = await redisService.lrange(key, 0, limit - 1);

    return history.map((h) => JSON.parse(h));
  }
}
