import { eq, and, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  subscriptions,
  subscriptionPlans,
  aiUsage,
  quizAttempts,
  achievements,
  studentAchievements,
  profiles,
  masteryRecords,
  messages,
  conversations,
  notifications,
  auditLogs,
} from '../db/schema.ts';
import { computeLevelFromXp, todayIsoDate } from '../lib/mastery.ts';

export async function getActivePlanForProfile(profileId: string) {
  const rows = await db
    .select({
      planId: subscriptionPlans.id,
      slug: subscriptionPlans.slug,
      nameUz: subscriptionPlans.nameUz,
      nameRu: subscriptionPlans.nameRu,
      priceUzsMonthly: subscriptionPlans.priceUzsMonthly,
      aiQuotaPerDay: subscriptionPlans.aiQuotaPerDay,
      testQuotaPerDay: subscriptionPlans.testQuotaPerDay,
      featuresJson: subscriptionPlans.featuresJson,
      status: subscriptions.status,
      expiresAt: subscriptions.expiresAt,
    })
    .from(subscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
    .where(and(eq(subscriptions.profileId, profileId), eq(subscriptions.status, 'active')))
    .limit(1);

  if (rows[0]) {
    if (!rows[0].expiresAt || new Date(rows[0].expiresAt).getTime() > Date.now()) {
      return rows[0];
    }
  }

  const freeRows = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.slug, 'free'))
    .limit(1);
  if (freeRows[0]) {
    return {
      planId: freeRows[0].id,
      slug: freeRows[0].slug,
      nameUz: freeRows[0].nameUz,
      nameRu: freeRows[0].nameRu,
      priceUzsMonthly: freeRows[0].priceUzsMonthly,
      aiQuotaPerDay: freeRows[0].aiQuotaPerDay,
      testQuotaPerDay: freeRows[0].testQuotaPerDay,
      featuresJson: freeRows[0].featuresJson,
      status: 'active',
      expiresAt: null,
    };
  }
  return {
    planId: '',
    slug: 'free',
    nameUz: 'Bepul',
    nameRu: 'Бесплатный',
    priceUzsMonthly: 0,
    aiQuotaPerDay: 5,
    testQuotaPerDay: 2,
    featuresJson: [] as string[],
    status: 'active',
    expiresAt: null,
  };
}

export async function getTodayQuotaUsage(profileId: string) {
  const today = todayIsoDate();
  const aiCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiUsage)
    .where(and(eq(aiUsage.profileId, profileId), eq(aiUsage.usageDate, today)));

  const startOfDay = new Date(`${today}T00:00:00.000Z`);
  const testCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(quizAttempts)
    .where(and(eq(quizAttempts.profileId, profileId), sql`${quizAttempts.startedAt} >= ${startOfDay}`));

  return {
    aiUsedToday: aiCountRows[0]?.count ?? 0,
    testsUsedToday: testCountRows[0]?.count ?? 0,
  };
}

export async function evaluateAndUnlockAchievements(profileId: string) {
  const [profile] = await db.select().from(profiles).where(eq(profiles.id, profileId)).limit(1);
  if (!profile) return [];

  const allAchievements = await db.select().from(achievements);
  const existing = await db
    .select({ achievementId: studentAchievements.achievementId })
    .from(studentAchievements)
    .where(eq(studentAchievements.profileId, profileId));
  const unlockedSet = new Set(existing.map((e) => e.achievementId));

  const [testStat] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(quizAttempts)
    .where(and(eq(quizAttempts.profileId, profileId), eq(quizAttempts.status, 'completed')));

  const [msgStat] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .where(and(eq(conversations.profileId, profileId), eq(messages.role, 'user')));

  const [strongStat] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(masteryRecords)
    .where(and(eq(masteryRecords.profileId, profileId), sql`${masteryRecords.masteryScore} >= 80`));

  const newlyUnlocked: typeof allAchievements = [];
  let bonusXp = 0;

  for (const ach of allAchievements) {
    if (unlockedSet.has(ach.id)) continue;
    let qualifies = false;
    if (ach.ruleKey === 'tests_completed') qualifies = (testStat?.count ?? 0) >= ach.threshold;
    if (ach.ruleKey === 'tutor_messages') qualifies = (msgStat?.count ?? 0) >= ach.threshold;
    if (ach.ruleKey === 'streak_days') qualifies = profile.streakDays >= ach.threshold;
    if (ach.ruleKey === 'xp_total') qualifies = profile.xp >= ach.threshold;
    if (ach.ruleKey === 'mastery_strong') qualifies = (strongStat?.count ?? 0) >= ach.threshold;

    if (qualifies) {
      await db
        .insert(studentAchievements)
        .values({ profileId, achievementId: ach.id })
        .onConflictDoNothing();
      newlyUnlocked.push(ach);
      bonusXp += ach.xpReward;
      await db.insert(notifications).values({
        profileId,
        titleUz: `Yangi yutuq: ${ach.titleUz}`,
        titleRu: `Новое достижение: ${ach.titleRu}`,
        bodyUz: `${ach.descriptionUz} (+${ach.xpReward} XP)`,
        bodyRu: `${ach.descriptionRu} (+${ach.xpReward} XP)`,
      });
    }
  }

  if (bonusXp > 0) {
    const newXp = profile.xp + bonusXp;
    await db
      .update(profiles)
      .set({ xp: newXp, level: computeLevelFromXp(newXp), updatedAt: new Date() })
      .where(eq(profiles.id, profileId));
  }

  return newlyUnlocked;
}

export async function logAudit(params: {
  actorProfileId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorProfileId: params.actorProfileId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      detailsJson: params.details ?? {},
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export function maskStudentName(fullName: string): string {
  const parts = (fullName || 'O‘quvchi').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 12);
  return `${parts[0]} ${parts[1][0]?.toUpperCase() ?? ''}.`;
}
