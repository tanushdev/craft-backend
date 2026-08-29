import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'ces-super-secret-key-12345';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    email: string;
    companyId: string;
    role: string;
    permissions: string[];
  };
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const token = typeof authHeader === 'string' ? authHeader.replace('Bearer ', '') : undefined;

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    // Super Admins override all checks
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({ error: `Forbidden: Missing permission ${permission}` });
    }

    next();
  };
}
