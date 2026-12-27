import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles, grades, subscriptionPlans, subscriptions } from '../db/schema.ts';

export type UserRole = 'student' | 'parent' | 'admin' | 'super_admin';

export interface ProfileRow {
  id: string;
  uid: string;
  email: string;
  role: string;
  fullName: string;
  phone: string | null;
  gradeId: string | null;
  preferredLang: string;
  region: string | null;
  school: string | null;
  selectedSubjectIds: string[] | null;
  dailyGoalMinutes: number;
  xp: number;
  level: number;
  streakDays: number;
  lastActiveDate: string | null;
  onboardingCompleted: boolean;
  isMinor: boolean;
  avatarUrl: string | null;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: ProfileRow;
}

const INITIAL_SUPER_ADMIN_EMAIL = (process.env['SUPER_ADMIN_EMAIL'] || 'rrgsoft2m@gmail.com').toLowerCase();

export async function syncProfileFromToken(decoded: DecodedIdToken): Promise<ProfileRow> {
  const email = (decoded.email || '').toLowerCase();
  const isInitialAdmin = email === INITIAL_SUPER_ADMIN_EMAIL;
  const displayName = decoded.name || (email ? email.split('@')[0] : 'O‘quvchi');

  const existing = await db.select().from(profiles).where(eq(profiles.uid, decoded.uid)).limit(1);
  if (existing[0]) {
    if (isInitialAdmin && existing[0].role !== 'super_admin') {
      const updated = await db
        .update(profiles)
        .set({ role: 'super_admin', email, updatedAt: new Date() })
        .where(eq(profiles.id, existing[0].id))
        .returning();
      return updated[0] as ProfileRow;
    }
    return existing[0] as ProfileRow;
  }

  // Default new accounts to grade 8 if available so dashboard and tutor immediately have context
  const defaultGrade = await db.select().from(grades).where(eq(grades.number, 8)).limit(1);

  const inserted = await db
    .insert(profiles)
    .values({
      uid: decoded.uid,
      email,
      fullName: displayName,
      avatarUrl: decoded.picture || null,
      role: isInitialAdmin ? 'super_admin' : 'student',
      gradeId: defaultGrade[0]?.id ?? null,
      preferredLang: 'uz',
      onboardingCompleted: isInitialAdmin,
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        updatedAt: new Date(),
      },
    })
    .returning();

  const profile = inserted[0] as ProfileRow;

  // Assign default FREE subscription row if none exists
  const existingSub = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.profileId, profile.id))
    .limit(1);
  if (!existingSub[0]) {
    const freePlan = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.slug, 'free'))
      .limit(1);
    if (freePlan[0]) {
      await db.insert(subscriptions).values({
        profileId: profile.id,
        planId: freePlan[0].id,
        status: 'active',
      });
    }
  }

  return profile;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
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
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.profile = await syncProfileFromToken(decoded);
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.profile = await syncProfileFromToken(decoded);
  } catch {
    // Proceed unauthenticated for optional routes
  }
  next();
};

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.profile) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!allowedRoles.includes(req.profile.role as UserRole)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
      return;
    }
    next();
  };
}
