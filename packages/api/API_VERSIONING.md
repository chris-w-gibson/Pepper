# API Versioning Guide

## Overview

The Pepper API implements a comprehensive versioning strategy to ensure backward compatibility while allowing for API evolution. This guide explains how versioning works and how to use it effectively.

## Versioning Methods

The API supports three methods for specifying the API version:

### 1. Accept Header (Recommended)

Use the Accept header with a vendor-specific media type:

```
Accept: application/vnd.pepper.v1.0.0+json
```

### 2. X-API-Version Header

Use a custom header:

```
X-API-Version: 1.0.0
```

### 3. URL Path Versioning

Include the version in the URL path:

```
GET /v1/users/profile
GET /v2/users/profile
```

## Version Format

Versions follow semantic versioning (MAJOR.MINOR.PATCH):
- **MAJOR**: Breaking changes
- **MINOR**: New features, backward compatible
- **PATCH**: Bug fixes, backward compatible

## Current Versions

- **Current Version**: 2.0.0
- **Supported Versions**: 1.0.0, 2.0.0
- **Deprecated Versions**: None
- **Default Version**: 1.0.0 (for backward compatibility)

## Version Differences

### v1.0.0 → v2.0.0 Changes

#### Field Naming Convention
- v1: snake_case (e.g., `user_id`, `created_at`)
- v2: camelCase (e.g., `userId`, `createdAt`)

#### Field Changes
- `hasPepperPlus` → `isPepperPlus`
- `has_pepper_plus` → `isPepperPlus`

#### Response Structure
- More consistent error responses
- Enhanced metadata in list responses
- Standardized pagination format

## Deprecation Policy

1. **Deprecation Notice**: 6 months before sunset
2. **Deprecation Headers**: Included in all responses
3. **Sunset Date**: Clearly communicated
4. **Migration Guide**: Provided for each version

## Response Headers

All responses include version information:

```
X-API-Version: 1.0.0
```

Deprecated versions include additional headers:

```
X-API-Deprecated: true
X-API-Deprecation-Date: 2024-12-31
X-API-Sunset-Date: 2025-06-30
X-API-Upgrade-Version: 2.0.0
```

## Version Discovery

Query available versions:

```bash
GET /api/versions

Response:
{
  "current": "2.0.0",
  "supported": ["1.0.0", "2.0.0"],
  "deprecated": [],
  "requestedVersion": "1.0.0"
}
```

## Client Migration Guide

### Upgrading from v1 to v2

1. **Update field names**: Convert snake_case to camelCase
2. **Update boolean fields**: `hasPepperPlus` → `isPepperPlus`
3. **Test with new version**: Use `X-API-Version: 2.0.0` header
4. **Update Accept header**: Once ready, use `application/vnd.pepper.v2.0.0+json`

### Example Migration

v1 Request:
```javascript
// v1 format
const response = await fetch('/api/v1/users/profile', {
  headers: {
    'Authorization': 'Bearer token'
  }
});

const data = await response.json();
console.log(data.user_id); // snake_case
console.log(data.has_pepper_plus); // old field name
```

v2 Request:
```javascript
// v2 format
const response = await fetch('/api/v1/users/profile', {
  headers: {
    'Authorization': 'Bearer token',
    'X-API-Version': '2.0.0' // or Accept: application/vnd.pepper.v2.0.0+json
  }
});

const data = await response.json();
console.log(data.userId); // camelCase
console.log(data.isPepperPlus); // new field name
```

## Best Practices

1. **Always specify version**: Don't rely on default version
2. **Use Accept header**: Most RESTful approach
3. **Monitor deprecation headers**: Plan migrations early
4. **Test before migrating**: Use version headers to test
5. **Update gradually**: Migrate one endpoint at a time

## SDK Support

### JavaScript/TypeScript

```typescript
import { PepperClient } from '@pepper/sdk';

const client = new PepperClient({
  apiVersion: '2.0.0', // Specify version
  baseUrl: 'https://api.pepper.com'
});

// Client automatically handles versioning
const profile = await client.users.getProfile();
```

### Version-Specific Clients

```typescript
// v1 client
const clientV1 = new PepperClient({ apiVersion: '1.0.0' });

// v2 client
const clientV2 = new PepperClient({ apiVersion: '2.0.0' });
```

## Troubleshooting

### Common Issues

1. **"API version X is not supported"**
   - Check supported versions at `/api/versions`
   - Update to a supported version

2. **Field missing in response**
   - Check version-specific field names
   - Use version transformer in SDK

3. **Deprecation warnings**
   - Monitor X-API-Deprecated header
   - Plan migration before sunset date

## Contact

For version-related questions:
- Documentation: https://docs.pepper.com/api/versioning
- Support: api-support@pepper.com
- Migration Help: api-migration@pepper.com