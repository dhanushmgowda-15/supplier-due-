import { ROLE_PERMISSIONS, ROLES } from '../config.js';

/**
 * Default Member 1 auth verifier adapter.
 * Accepts either:
 * 1. Custom verifier passed via createApp({ authVerifier }) for Member 1 integration
 * 2. Authorization: Bearer <role>:<userId>:<userName> (or JSON base64 token)
 * 3. Header-based Member 1 gateway context: x-user-id + x-user-role (+ optional x-user-name)
 */
export function defaultAuthVerifier(req) {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return null;

    // Support structured dev/integration token format: "ROLE:userId:userName"
    const parts = token.split(':');
    if (parts.length >= 2) {
      const role = parts[0].toUpperCase();
      if (!ROLE_PERMISSIONS[role]) return null;
      return {
        id: parts[1],
        role,
        name: parts.slice(2).join(':') || parts[1],
      };
    }

    // Support base64 JSON token payload for Member 1 JWT-like adapters
    try {
      const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
      const role = String(decoded.role || '').toUpperCase();
      if (decoded.id && ROLE_PERMISSIONS[role]) {
        return {
          id: String(decoded.id),
          role,
          name: String(decoded.name || decoded.id),
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  const userId = req.get('x-user-id');
  const userRole = req.get('x-user-role');
  if (userId && userRole) {
    const role = userRole.toUpperCase();
    if (!ROLE_PERMISSIONS[role]) return null;
    return {
      id: userId.trim(),
      role,
      name: (req.get('x-user-name') || userId).trim(),
    };
  }

  return null;
}

export function createAuthMiddleware(verifier = defaultAuthVerifier) {
  return async function authenticate(req, res, next) {
    try {
      const user = await verifier(req);
      if (!user || !user.id || !user.role || !ROLE_PERMISSIONS[user.role]) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Valid authentication credentials are required.',
        });
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requirePermission(permission) {
  return function permissionGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
    }

    const perms = ROLE_PERMISSIONS[req.user.role];
    if (!perms || !perms.has(permission)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Role '${req.user.role}' lacks '${permission}' permission.`,
      });
    }
    next();
  };
}

export function canReviewDocuments(role) {
  return role === ROLES.ADMIN || role === ROLES.COMPLIANCE_OFFICER;
}
