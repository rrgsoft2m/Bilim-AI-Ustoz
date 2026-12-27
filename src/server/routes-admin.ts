import { Router } from 'express';
import { eq, desc, asc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  profiles,
  subjects,
  topics,
  lessons,
  questions,
  questionOptions,
  grades,
  quizAttempts,
  aiUsage,
  payments,
  subscriptionPlans,
  subscriptions,
  supportTickets,
  auditLogs,
} from '../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { escapeCsvCell } from '../lib/security.ts';
import { logAudit } from './helpers.ts';

export const adminRouter = Router();

// Enforce strict RBAC on ALL admin endpoints server-side
adminRouter.use('/admin', requireAuth, requireRole('admin', 'super_admin'));

adminRouter.get('/admin/overview', async (_req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [
      userCount,
      studentCount,
      attemptCount,
      aiCountToday,
      aiTotalCost,
      paidRevenue,
      activePaidSubs,
      popularSubjects,
      recentAudit,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(profiles),
      db.select({ count: sql<number>`count(*)::int` }).from(profiles).where(eq(profiles.role, 'student')),
      db.select({ count: sql<number>`count(*)::int` }).from(quizAttempts).where(eq(quizAttempts.status, 'completed')),
      db.select({ count: sql<number>`count(*)::int` }).from(aiUsage).where(eq(aiUsage.usageDate, today)),
      db.select({
        tokens: sql<number>`coalesce(sum(${aiUsage.estimatedTokens}), 0)::int`,
        costUsd: sql<number>`coalesce(sum(${aiUsage.estimatedCostUsd}), 0)::float`,
      }).from(aiUsage),
      db
        .select({ total: sql<number>`coalesce(sum(${payments.amountUzs}), 0)::int` })
        .from(payments)
        .where(eq(payments.status, 'paid')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(subscriptions)
        .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
        .where(sql`${subscriptions.status} = 'active' AND ${subscriptionPlans.slug} != 'free'`),
      db
        .select({
          nameUz: subjects.nameUz,
          topicCount: sql<number>`count(${topics.id})::int`,
        })
        .from(subjects)
        .leftJoin(topics, eq(topics.subjectId, subjects.id))
        .groupBy(subjects.id)
        .orderBy(desc(sql`count(${topics.id})`))
        .limit(6),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(20),
    ]);

    res.json({
      stats: {
        totalUsers: userCount[0]?.count ?? 0,
        totalStudents: studentCount[0]?.count ?? 0,
        completedTests: attemptCount[0]?.count ?? 0,
        aiRequestsToday: aiCountToday[0]?.count ?? 0,
        aiTotalTokens: aiTotalCost[0]?.tokens ?? 0,
        aiEstimatedCostUsd: Number((aiTotalCost[0]?.costUsd ?? 0).toFixed(4)),
        paidRevenueUzs: paidRevenue[0]?.total ?? 0,
        paidSubscribers: activePaidSubs[0]?.count ?? 0,
      },
      popularSubjects,
      recentAudit,
    });
  } catch (error) {
    console.error('GET /api/admin/overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

// Users management
adminRouter.get('/admin/users', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        fullName: profiles.fullName,
        email: profiles.email,
        role: profiles.role,
        xp: profiles.xp,
        level: profiles.level,
        streakDays: profiles.streakDays,
        gradeNumber: grades.number,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .leftJoin(grades, eq(profiles.gradeId, grades.id))
      .orderBy(desc(profiles.createdAt))
      .limit(100);
    res.json({ users: rows });
  } catch (error) {
    console.error('GET /api/admin/users error:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

adminRouter.patch('/admin/users/:id/role', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ role: z.enum(['student', 'parent', 'admin', 'super_admin']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const [updated] = await db
      .update(profiles)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(profiles.id, req.params.id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_role_updated',
      targetType: 'profile',
      targetId: updated.id,
      details: { newRole: parsed.data.role },
    });
    res.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/admin/users/:id/role error:', error);
    res.status(500).json({ error: 'Failed to update role.' });
  }
});

// Curriculum content creation (Admin-verified topics & lessons)
adminRouter.post('/admin/topics', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      gradeId: z.string().uuid(),
      subjectId: z.string().uuid(),
      titleUz: z.string().trim().min(2).max(160),
      titleRu: z.string().trim().min(2).max(160),
      descriptionUz: z.string().trim().min(4).max(500),
      descriptionRu: z.string().trim().min(4).max(500),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
      contentUz: z.string().trim().min(10).max(15000),
      contentRu: z.string().trim().min(10).max(15000),
      sourceNote: z.string().trim().max(300).optional(),
      isCurriculumVerified: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid topic payload.', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const slug = `${d.titleUz.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const [topic] = await db
      .insert(topics)
      .values({
        gradeId: d.gradeId,
        subjectId: d.subjectId,
        slug,
        titleUz: d.titleUz,
        titleRu: d.titleRu,
        descriptionUz: d.descriptionUz,
        descriptionRu: d.descriptionRu,
        difficulty: d.difficulty,
        isCurriculumVerified: d.isCurriculumVerified,
        sourceNote: d.sourceNote ?? 'Administrator tomonidan qo‘shilgan',
      })
      .returning();

    const [lesson] = await db
      .insert(lessons)
      .values({
        topicId: topic.id,
        titleUz: d.titleUz,
        titleRu: d.titleRu,
        contentUz: d.contentUz,
        contentRu: d.contentRu,
        durationMinutes: 15,
        isPublished: true,
      })
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_topic_created',
      targetType: 'topic',
      targetId: topic.id,
      details: { titleUz: topic.titleUz, isCurriculumVerified: d.isCurriculumVerified },
    });

    res.status(201).json({ topic, lesson });
  } catch (error) {
    console.error('POST /api/admin/topics error:', error);
    res.status(500).json({ error: 'Failed to create topic.' });
  }
});

// Add verified question to question bank
adminRouter.post('/admin/questions', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      gradeId: z.string().uuid(),
      subjectId: z.string().uuid(),
      topicId: z.string().uuid(),
      questionType: z.enum(['single', 'multiple', 'boolean', 'short']).default('single'),
      promptUz: z.string().trim().min(5).max(1000),
      promptRu: z.string().trim().min(5).max(1000),
      explanationUz: z.string().trim().min(5).max(1000),
      explanationRu: z.string().trim().min(5).max(1000),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
      correctAnswerText: z.string().trim().max(200).optional(),
      options: z
        .array(z.object({ uz: z.string().min(1), ru: z.string().min(1), isCorrect: z.boolean() }))
        .optional()
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question payload.' });
      return;
    }
    const d = parsed.data;
    const [q] = await db
      .insert(questions)
      .values({
        gradeId: d.gradeId,
        subjectId: d.subjectId,
        topicId: d.topicId,
        questionType: d.questionType,
        promptUz: d.promptUz,
        promptRu: d.promptRu,
        explanationUz: d.explanationUz,
        explanationRu: d.explanationRu,
        difficulty: d.difficulty,
        correctAnswerText: d.correctAnswerText ?? null,
        isVerified: true,
      })
      .returning();

    for (let i = 0; i < d.options.length; i++) {
      await db.insert(questionOptions).values({
        questionId: q.id,
        labelUz: d.options[i].uz,
        labelRu: d.options[i].ru,
        isCorrect: d.options[i].isCorrect,
        sortOrder: i,
      });
    }

    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_question_created',
      targetType: 'question',
      targetId: q.id,
    });

    res.status(201).json({ question: q });
  } catch (error) {
    console.error('POST /api/admin/questions error:', error);
    res.status(500).json({ error: 'Failed to create question.' });
  }
});

// Configurable subscription quotas & pricing (Super Admin)
adminRouter.get('/admin/plans', async (_req, res) => {
  try {
    const rows = await db.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.priceUzsMonthly));
    res.json({ plans: rows });
  } catch (error) {
    console.error('GET /api/admin/plans error:', error);
    res.status(500).json({ error: 'Failed to load plans.' });
  }
});

adminRouter.patch('/admin/plans/:id', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      priceUzsMonthly: z.number().int().min(0).max(5_000_000),
      aiQuotaPerDay: z.number().int().min(1).max(1000),
      testQuotaPerDay: z.number().int().min(1).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid plan parameters.' });
      return;
    }
    const [updated] = await db
      .update(subscriptionPlans)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(subscriptionPlans.id, req.params.id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_plan_updated',
      targetType: 'subscription_plan',
      targetId: updated.id,
      details: parsed.data,
    });
    res.json({ plan: updated });
  } catch (error) {
    console.error('PATCH /api/admin/plans/:id error:', error);
    res.status(500).json({ error: 'Failed to update plan.' });
  }
});

// Support tickets & Payments
adminRouter.get('/admin/tickets', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: supportTickets.id,
        subject: supportTickets.subject,
        message: supportTickets.message,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
        userName: profiles.fullName,
        userEmail: profiles.email,
      })
      .from(supportTickets)
      .innerJoin(profiles, eq(supportTickets.profileId, profiles.id))
      .orderBy(desc(supportTickets.createdAt))
      .limit(50);
    res.json({ tickets: rows });
  } catch (error) {
    console.error('GET /api/admin/tickets error:', error);
    res.status(500).json({ error: 'Failed to load tickets.' });
  }
});

adminRouter.patch('/admin/tickets/:id', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ status: z.enum(['open', 'resolved']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const [updated] = await db
      .update(supportTickets)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(supportTickets.id, req.params.id))
      .returning();
    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_ticket_updated',
      targetType: 'support_ticket',
      targetId: req.params.id,
      details: { status: parsed.data.status },
    });
    res.json({ ticket: updated });
  } catch (error) {
    console.error('PATCH /api/admin/tickets/:id error:', error);
    res.status(500).json({ error: 'Failed to update ticket.' });
  }
});

adminRouter.get('/admin/payments', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: payments.id,
        provider: payments.provider,
        amountUzs: payments.amountUzs,
        status: payments.status,
        verifiedSignature: payments.verifiedSignature,
        createdAt: payments.createdAt,
        userEmail: profiles.email,
        planNameUz: subscriptionPlans.nameUz,
      })
      .from(payments)
      .innerJoin(profiles, eq(payments.profileId, profiles.id))
      .innerJoin(subscriptionPlans, eq(payments.planId, subscriptionPlans.id))
      .orderBy(desc(payments.createdAt))
      .limit(50);
    res.json({ payments: rows });
  } catch (error) {
    console.error('GET /api/admin/payments error:', error);
    res.status(500).json({ error: 'Failed to load payments.' });
  }
});

// Safe CSV export for users (formula injection mitigated)
adminRouter.get('/admin/export/users.csv', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        fullName: profiles.fullName,
        email: profiles.email,
        role: profiles.role,
        xp: profiles.xp,
        level: profiles.level,
        streakDays: profiles.streakDays,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .orderBy(desc(profiles.createdAt));

    const header = ['Full Name', 'Email', 'Role', 'XP', 'Level', 'Streak Days', 'Created At'].map(escapeCsvCell).join(',');
    const lines = rows.map((r) =>
      [r.fullName, r.email, r.role, r.xp, r.level, r.streakDays, r.createdAt.toISOString()]
        .map(escapeCsvCell)
        .join(','),
    );

    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'admin_export_users_csv',
      targetType: 'export',
      details: { rowCount: rows.length },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bilim-ai-users.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (error) {
    console.error('CSV export error:', error);
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
});
