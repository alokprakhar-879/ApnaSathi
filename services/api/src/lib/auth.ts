import type { APIGatewayProxyEvent } from 'aws-lambda';
import type { UserRole } from '@apno-saath/core';
import { AppError } from './crypto.js';

export interface AuthContext {
  userId: string;
  email?: string;
  phoneE164?: string;
  roles: UserRole[];
  countryCode: string;
}

const VALID_ROLES = new Set<UserRole>(['client', 'family', 'volunteer', 'admin']);

function parseGroups(raw: unknown): UserRole[] {
  if (!raw) return ['client'];
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\s,]+/).filter(Boolean)
      : [];
  const roles = list.filter((g): g is UserRole => VALID_ROLES.has(g as UserRole));
  return roles.length > 0 ? roles : ['client'];
}

export function extractAuthContext(event: APIGatewayProxyEvent): AuthContext {
  const claims = (event.requestContext?.authorizer?.claims ??
    event.requestContext?.authorizer?.jwt?.claims ??
    {}) as Record<string, unknown>;

  const sub = typeof claims.sub === 'string' ? claims.sub : undefined;
  if (sub) {
    return {
      userId: sub,
      email: typeof claims.email === 'string' ? claims.email : undefined,
      phoneE164: typeof claims.phone_number === 'string' ? claims.phone_number : undefined,
      roles: parseGroups(claims['cognito:groups']),
      countryCode:
        typeof claims['custom:country_code'] === 'string'
          ? claims['custom:country_code']
          : process.env.DEFAULT_COUNTRY ?? 'IN',
    };
  }

  // Explicitly gated local/test header only when running in offline unit/integration harness
  if (process.env.ALLOW_TEST_AUTH_HEADERS === 'true') {
    const testUser = event.headers['x-test-user-id'] ?? event.headers['X-Test-User-Id'];
    const testRoles = event.headers['x-test-roles'] ?? event.headers['X-Test-Roles'];
    if (testUser) {
      return {
        userId: testUser,
        roles: parseGroups(testRoles),
        countryCode: process.env.DEFAULT_COUNTRY ?? 'IN',
      };
    }
  }

  throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
}

export function requireRole(ctx: AuthContext, allowed: UserRole[]): void {
  if (!allowed.some((role) => ctx.roles.includes(role))) {
    throw new AppError(403, 'FORBIDDEN', `Required role: ${allowed.join(' or ')}`);
  }
}

export function requireOwnerOrAdmin(ctx: AuthContext, ownerUserId: string): void {
  if (ctx.userId === ownerUserId || ctx.roles.includes('admin')) {
    return;
  }
  throw new AppError(403, 'FORBIDDEN', 'You do not have access to this resource');
}
