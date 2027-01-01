import type { Request, Response, NextFunction } from 'express';
import {
  verifyFirebaseIdToken,
  type FirebaseIdTokenClaims,
} from '../lib/firebase-id-token.ts';

export interface AuthRequest extends Request {
  user?: FirebaseIdTokenClaims;
}

type TokenVerifier = (token: string) => Promise<FirebaseIdTokenClaims>;

export function createRequireAuth(verifyToken: TokenVerifier = verifyFirebaseIdToken) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Missing token' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Unauthorized: Empty token' });
      return;
    }

    try {
      req.user = await verifyToken(token);
      next();
    } catch {
      res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  };
}

export const requireAuth = createRequireAuth();
