import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import semver from 'semver';

declare module 'fastify' {
  interface FastifyInstance {
    apiVersions: string[];
    currentApiVersion: string;
    deprecatedVersions: string[];
  }

  interface FastifyRequest {
    apiVersion: string;
  }
}

interface VersioningOptions {
  defaultVersion?: string;
  supportedVersions?: string[];
  deprecatedVersions?: string[];
  strict?: boolean;
}

const versioningPlugin: FastifyPluginAsync<VersioningOptions> = async (
  fastify,
  options
) => {
  const defaultVersion = options.defaultVersion || '1.0.0';
  const supportedVersions = options.supportedVersions || ['1.0.0'];
  const deprecatedVersions = options.deprecatedVersions || [];
  const strict = options.strict !== false;

  // Validate versions
  supportedVersions.forEach(version => {
    if (!semver.valid(version)) {
      throw new Error(`Invalid version format: ${version}`);
    }
  });

  // Sort versions in descending order
  const sortedVersions = supportedVersions.sort((a, b) => semver.rcompare(a, b));
  const currentVersion = sortedVersions[0];

  // Decorate fastify instance
  fastify.decorate('apiVersions', supportedVersions);
  fastify.decorate('currentApiVersion', currentVersion);
  fastify.decorate('deprecatedVersions', deprecatedVersions);

  // Extract version from request
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    let version: string | undefined;

    // 1. Check Accept header (preferred method)
    const acceptHeader = request.headers.accept;
    if (acceptHeader) {
      const versionMatch = acceptHeader.match(/application\/vnd\.pepper\.v(\d+\.\d+\.\d+)\+json/);
      if (versionMatch) {
        version = versionMatch[1];
      }
    }

    // 2. Check X-API-Version header
    if (!version && request.headers['x-api-version']) {
      version = request.headers['x-api-version'] as string;
    }

    // 3. Check URL path versioning (/v1/...)
    if (!version) {
      const pathMatch = request.url.match(/^\/v(\d+(?:\.\d+)?(?:\.\d+)?)\//);
      if (pathMatch) {
        // Convert v1 to 1.0.0, v1.2 to 1.2.0, etc.
        const parts = pathMatch[1].split('.');
        while (parts.length < 3) {
          parts.push('0');
        }
        version = parts.join('.');
      }
    }

    // 4. Use default version
    if (!version) {
      version = defaultVersion;
    }

    // Validate version format
    if (!semver.valid(version)) {
      throw fastify.httpErrors.badRequest(`Invalid API version format: ${version}`);
    }

    // Check if version is supported
    if (strict && !supportedVersions.includes(version)) {
      const message = `API version ${version} is not supported. Supported versions: ${supportedVersions.join(', ')}`;
      throw fastify.httpErrors.badRequest(message);
    }

    // Check if version is deprecated
    if (deprecatedVersions.includes(version)) {
      reply.header('X-API-Deprecated', 'true');
      reply.header('X-API-Deprecation-Date', '2024-12-31');
      reply.header('X-API-Sunset-Date', '2025-06-30');
      reply.header('X-API-Upgrade-Version', currentVersion);
    }

    // Set version on request
    request.apiVersion = version;

    // Add version to response headers
    reply.header('X-API-Version', version);
  });

  // Version constraint helper
  fastify.decorate('versionConstraint', function(constraint: string) {
    return (request: FastifyRequest, reply: FastifyReply, done: Function) => {
      if (!semver.satisfies(request.apiVersion, constraint)) {
        throw fastify.httpErrors.notFound(`This endpoint is not available in API version ${request.apiVersion}`);
      }
      done();
    };
  });

  // Register versioned routes helper
  fastify.decorate('registerVersionedRoute', function(options: any) {
    const { versions, ...routeOptions } = options;
    
    // Register route with version constraint
    fastify.route({
      ...routeOptions,
      preHandler: [
        ...(routeOptions.preHandler || []),
        (request: FastifyRequest, reply: FastifyReply, done: Function) => {
          const versionMatches = versions.some((v: string) => {
            if (v.includes('*') || v.includes('x')) {
              // Handle wildcard versions like 1.x or 1.*
              const range = v.replace(/x|\*/g, '0');
              return semver.satisfies(request.apiVersion, `>=${range}`);
            }
            return request.apiVersion === v;
          });

          if (!versionMatches) {
            throw fastify.httpErrors.notFound(
              `Endpoint ${routeOptions.method} ${routeOptions.url} is not available in API version ${request.apiVersion}`
            );
          }
          done();
        },
      ],
    });
  });

  // Version-specific response transformation
  fastify.addHook('preSerialization', async (request: FastifyRequest, reply: FastifyReply, payload: any) => {
    // Apply version-specific transformations
    if (semver.lt(request.apiVersion, '2.0.0')) {
      // Transform responses for v1.x clients
      if (payload && typeof payload === 'object') {
        // Example: rename fields for backward compatibility
        if ('isPepperPlus' in payload) {
          payload.hasPepperPlus = payload.isPepperPlus;
          delete payload.isPepperPlus;
        }
      }
    }

    return payload;
  });

  // Version documentation endpoint
  fastify.get('/api/versions', async (request, reply) => {
    return {
      current: currentVersion,
      supported: supportedVersions,
      deprecated: deprecatedVersions.map(v => ({
        version: v,
        deprecationDate: '2024-12-31',
        sunsetDate: '2025-06-30',
        upgradeGuide: `https://docs.pepper.com/api/migration/${v}-to-${currentVersion}`,
      })),
      requestedVersion: request.apiVersion,
    };
  });
};

declare module 'fastify' {
  interface FastifyInstance {
    versionConstraint: (constraint: string) => any;
    registerVersionedRoute: (options: any) => void;
  }
}

export default fp(versioningPlugin, {
  name: 'versioning',
  dependencies: ['httpErrors'],
});