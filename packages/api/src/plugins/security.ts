import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';

const securityPlugin: FastifyPluginAsync = async (fastify) => {
  // Security headers middleware
  fastify.addHook('onSend', async (request, reply) => {
    // Prevent clickjacking
    reply.header('X-Frame-Options', 'DENY');
    
    // Prevent MIME type sniffing
    reply.header('X-Content-Type-Options', 'nosniff');
    
    // Enable XSS protection
    reply.header('X-XSS-Protection', '1; mode=block');
    
    // Referrer policy
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    
    // Content Security Policy
    reply.header(
      'Content-Security-Policy',
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: https:; " +
      "font-src 'self'; " +
      "connect-src 'self' https: wss:; " +
      "media-src 'self'; " +
      "object-src 'none'; " +
      "frame-ancestors 'none'; " +
      "base-uri 'self'; " +
      "form-action 'self';"
    );
    
    // Strict Transport Security (HSTS)
    if (process.env.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    
    // Remove server header
    reply.removeHeader('X-Powered-By');
  });

  // Request ID generation and tracking
  fastify.addHook('onRequest', async (request, reply) => {
    // Generate request ID if not provided
    if (!request.headers['x-request-id']) {
      request.headers['x-request-id'] = crypto.randomUUID();
    }
    
    // Add request ID to response
    reply.header('X-Request-ID', request.headers['x-request-id'] as string);
  });

  // Input sanitization
  fastify.addHook('preValidation', async (request, reply) => {
    // Sanitize common XSS vectors in string inputs
    if (request.body && typeof request.body === 'object') {
      sanitizeObject(request.body);
    }
    
    if (request.query && typeof request.query === 'object') {
      sanitizeObject(request.query);
    }
    
    if (request.params && typeof request.params === 'object') {
      sanitizeObject(request.params);
    }
  });

  // SQL injection prevention (additional layer beyond Kysely)
  fastify.decorate('sanitizeSqlInput', function(input: string): string {
    // Remove common SQL injection patterns
    const patterns = [
      /(\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b)/gi,
      /(--|\/\*|\*\/|xp_|sp_)/gi,
      /(\x00|\x1a)/g, // NULL bytes
    ];
    
    let sanitized = input;
    patterns.forEach(pattern => {
      sanitized = sanitized.replace(pattern, '');
    });
    
    return sanitized;
  });

  // API key validation for admin endpoints
  fastify.decorate('validateApiKey', async function(request: FastifyRequest, reply: FastifyReply) {
    const apiKey = request.headers['x-api-key'] as string;
    
    if (!apiKey) {
      throw fastify.httpErrors.unauthorized('API key required');
    }
    
    // Validate API key format
    if (!/^[a-zA-Z0-9]{32,64}$/.test(apiKey)) {
      throw fastify.httpErrors.unauthorized('Invalid API key format');
    }
    
    // In production, validate against database or cache
    const validApiKeys = (process.env.ADMIN_API_KEYS || '').split(',');
    if (!validApiKeys.includes(apiKey)) {
      // Log failed attempt
      fastify.securityLog('invalid_api_key', {
        ip: request.ip,
        apiKey: apiKey.substring(0, 8) + '...',
        userAgent: request.headers['user-agent'],
      });
      
      throw fastify.httpErrors.unauthorized('Invalid API key');
    }
  });

  // IP-based security checks
  fastify.decorate('checkIpSecurity', async function(request: FastifyRequest) {
    const ip = request.headers['x-real-ip'] || request.headers['x-forwarded-for'] || request.ip;
    
    // Check IP blocklist
    const blockedIps = await getBlockedIps();
    if (blockedIps.includes(ip as string)) {
      throw fastify.httpErrors.forbidden('Access denied');
    }
    
    // Check for Tor exit nodes
    if (await isTorExitNode(ip as string)) {
      fastify.securityLog('tor_access_attempt', {
        ip,
        url: request.url,
        userAgent: request.headers['user-agent'],
      });
      // Optionally block or flag
    }
    
    // Geographic restrictions
    if (process.env.ALLOWED_COUNTRIES) {
      const country = await getCountryFromIp(ip as string);
      const allowedCountries = process.env.ALLOWED_COUNTRIES.split(',');
      if (!allowedCountries.includes(country)) {
        throw fastify.httpErrors.forbidden('Service not available in your region');
      }
    }
  });

  // File upload security
  fastify.decorate('validateFileUpload', function(file: any) {
    // Check file size
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      throw fastify.httpErrors.badRequest('File too large');
    }
    
    // Check file type
    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
    ];
    
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw fastify.httpErrors.badRequest('Invalid file type');
    }
    
    // Check file extension
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
    const ext = file.filename.toLowerCase().slice(file.filename.lastIndexOf('.'));
    if (!allowedExtensions.includes(ext)) {
      throw fastify.httpErrors.badRequest('Invalid file extension');
    }
    
    // Check for double extensions
    if ((file.filename.match(/\./g) || []).length > 1) {
      throw fastify.httpErrors.badRequest('Invalid filename');
    }
  });

  // Session security
  fastify.decorate('validateSession', async function(request: FastifyRequest) {
    const token = request.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      throw fastify.httpErrors.unauthorized('No session token provided');
    }
    
    // Check token format
    if (!/^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(token)) {
      throw fastify.httpErrors.unauthorized('Invalid token format');
    }
    
    // Additional session validation can be added here
  });

  // CSRF protection for state-changing operations
  fastify.decorate('validateCsrf', async function(request: FastifyRequest) {
    const csrfToken = request.headers['x-csrf-token'] as string;
    const sessionCsrf = request.user?.csrfToken;
    
    if (!csrfToken || csrfToken !== sessionCsrf) {
      throw fastify.httpErrors.forbidden('Invalid CSRF token');
    }
  });

  // Encryption utilities
  const algorithm = 'aes-256-gcm';
  const secretKey = process.env.ENCRYPTION_KEY || crypto.randomBytes(32);
  
  fastify.decorate('encrypt', function(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(algorithm, secretKey, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
  });
  
  fastify.decorate('decrypt', function(encryptedData: string): string {
    const parts = encryptedData.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv(algorithm, secretKey, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  });
};

// Helper functions
function sanitizeObject(obj: any): void {
  for (const key in obj) {
    if (typeof obj[key] === 'string') {
      // Remove script tags and other dangerous patterns
      obj[key] = obj[key]
        .replace(/<script[^>]*>.*?<\/script>/gi, '')
        .replace(/<iframe[^>]*>.*?<\/iframe>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
      sanitizeObject(obj[key]);
    }
  }
}

async function getBlockedIps(): Promise<string[]> {
  // In production, this would fetch from database or cache
  return process.env.BLOCKED_IPS?.split(',') || [];
}

async function isTorExitNode(ip: string): Promise<boolean> {
  // In production, check against Tor exit node list
  // For now, return false
  return false;
}

async function getCountryFromIp(ip: string): Promise<string> {
  // In production, use GeoIP database
  // For now, return 'US'
  return 'US';
}

declare module 'fastify' {
  interface FastifyInstance {
    sanitizeSqlInput: (input: string) => string;
    validateApiKey: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    checkIpSecurity: (request: FastifyRequest) => Promise<void>;
    validateFileUpload: (file: any) => void;
    validateSession: (request: FastifyRequest) => Promise<void>;
    validateCsrf: (request: FastifyRequest) => Promise<void>;
    encrypt: (text: string) => string;
    decrypt: (encryptedData: string) => string;
  }
  
  interface FastifyRequest {
    user?: {
      id: string;
      csrfToken?: string;
      isAdmin?: boolean;
      isVerified?: boolean;
      pepper_plus?: boolean;
    };
  }
}

export default fp(securityPlugin, {
  name: 'security',
});