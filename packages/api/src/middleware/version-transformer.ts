import type { FastifyRequest, FastifyReply } from 'fastify';
import semver from 'semver';

interface TransformRule {
  fromVersion: string;
  toVersion: string;
  transformRequest?: (body: any) => any;
  transformResponse?: (body: any) => any;
}

// Version transformation rules
const transformationRules: TransformRule[] = [
  {
    fromVersion: '1.0.0',
    toVersion: '2.0.0',
    transformRequest: (body) => {
      // Transform v1 requests to v2 format
      if (body && typeof body === 'object') {
        // Example: v1 uses 'hasPepperPlus', v2 uses 'isPepperPlus'
        if ('hasPepperPlus' in body) {
          body.isPepperPlus = body.hasPepperPlus;
          delete body.hasPepperPlus;
        }
        
        // Example: v1 uses 'user_id', v2 uses 'userId'
        if ('user_id' in body) {
          body.userId = body.user_id;
          delete body.user_id;
        }
        
        // Example: v1 uses 'created_at', v2 uses 'createdAt'
        if ('created_at' in body) {
          body.createdAt = body.created_at;
          delete body.created_at;
        }
      }
      return body;
    },
    transformResponse: (body) => {
      // Transform v2 responses to v1 format
      if (body && typeof body === 'object') {
        // Recursively transform objects
        const transform = (obj: any): any => {
          if (Array.isArray(obj)) {
            return obj.map(transform);
          }
          
          if (obj && typeof obj === 'object') {
            const transformed: any = {};
            
            for (const [key, value] of Object.entries(obj)) {
              // Convert camelCase to snake_case for v1
              const snakeKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
              
              // Special field mappings
              if (key === 'isPepperPlus') {
                transformed.hasPepperPlus = value;
              } else if (key === 'userId') {
                transformed.user_id = value;
              } else if (key === 'createdAt') {
                transformed.created_at = value;
              } else if (key === 'updatedAt') {
                transformed.updated_at = value;
              } else if (snakeKey !== key) {
                transformed[snakeKey] = transform(value);
              } else {
                transformed[key] = transform(value);
              }
            }
            
            return transformed;
          }
          
          return obj;
        };
        
        return transform(body);
      }
      return body;
    },
  },
];

export function createVersionTransformer() {
  return {
    transformRequest: (request: FastifyRequest, targetVersion: string) => {
      const requestVersion = request.apiVersion;
      
      if (requestVersion === targetVersion) {
        return request.body;
      }
      
      // Find applicable transformation rule
      const rule = transformationRules.find(
        r => semver.satisfies(requestVersion, r.fromVersion) && 
             semver.satisfies(targetVersion, r.toVersion)
      );
      
      if (rule && rule.transformRequest) {
        request.body = rule.transformRequest(request.body);
      }
      
      return request.body;
    },
    
    transformResponse: (request: FastifyRequest, response: any) => {
      const requestVersion = request.apiVersion;
      const currentVersion = '2.0.0'; // Current API version
      
      if (requestVersion === currentVersion) {
        return response;
      }
      
      // Find applicable transformation rule
      const rule = transformationRules.find(
        r => semver.satisfies(requestVersion, r.fromVersion) && 
             semver.satisfies(currentVersion, r.toVersion)
      );
      
      if (rule && rule.transformResponse) {
        return rule.transformResponse(response);
      }
      
      return response;
    },
  };
}

// Helper function to convert between naming conventions
export function convertNamingConvention(
  obj: any,
  fromConvention: 'camelCase' | 'snake_case',
  toConvention: 'camelCase' | 'snake_case'
): any {
  if (fromConvention === toConvention) return obj;
  
  const convert = (str: string): string => {
    if (fromConvention === 'camelCase' && toConvention === 'snake_case') {
      return str.replace(/([A-Z])/g, '_$1').toLowerCase();
    } else if (fromConvention === 'snake_case' && toConvention === 'camelCase') {
      return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    }
    return str;
  };
  
  const transform = (value: any): any => {
    if (Array.isArray(value)) {
      return value.map(transform);
    }
    
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      const transformed: any = {};
      for (const [key, val] of Object.entries(value)) {
        transformed[convert(key)] = transform(val);
      }
      return transformed;
    }
    
    return value;
  };
  
  return transform(obj);
}