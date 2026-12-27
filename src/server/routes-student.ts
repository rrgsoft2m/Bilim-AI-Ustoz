import { Router } from 'express';
import { eq, desc, asc, and, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  profiles,
  grades,
  subjects,
  topics,
  lessons,
  learningObjectives,
  learningPlans,
  learningTasks,
  quizAttempts,
  quizzes,
  masteryRecords,
  achievements,
  studentAchievements,
  notifications,
  supportTickets,
  consents,
  subscriptionPlans,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { onboardingSchema } from '../lib/security.ts';
import { computeStreakUpdate, getMasteryLevelKey, todayIsoDate } from '../lib/mastery.ts';
import { getActivePlanForProfile, getTodayQuotaUsage, maskStudentName } from './helpers.ts';
import { z } from 'zod';

export const studentRouter = Router();

// Public catalog endpoints for landing page & curriculum browsing
studentRouter.get('/public/catalog', async (_req, res) => {
  try {
    const [gradeRows, subjectRows, planRows] = await Promise.all([
      db.select().from(grades).orderBy(asc(grades.number)),
      db.select().from(subjects).where(eq(subjects.isActive, true)).orderBy(asc(subjects.sortOrder)),
      db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true)).orderBy(asc(subscriptionPlans.priceUzsMonthly)),
    ]);
    res.json({ grades: gradeRows, subjects: subjectRows, plans: planRows });
  } catch (error) {
    console.error('Public catalog error:', error);
    res.status(500).json({ error: 'Database query failed.' });
  }
});

// Current authenticated profile + plan + quota
studentRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const [plan, usage, gradeRows] = await Promise.all([
      getActivePlanForProfile(profile.id),
      getTodayQuotaUsage(profile.id),
      profile.gradeId ? db.select().from(grades).where(eq(grades.id, profile.gradeId)).limit(1) : Promise.resolve([]),
    ]);
    res.json({
      profile: {
        ...profile,
        grade: gradeRows[0] ?? null,
      },
      plan,
      usage,
    });
  } catch (error) {
    console.error('GET /api/me error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// Update onboarding or profile settings (never allows elevating to admin/super_admin)
studentRouter.post('/onboarding', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }
    const profile = req.profile!;
    const data = parsed.data;
    const isAdmin = profile.role === 'admin' || profile.role === 'super_admin';
    const nextRole = isAdmin ? profile.role : data.role;

    const updatedRows = await db
      .update(profiles)
      .set({
        fullName: data.fullName,
        phone: data.phone ?? null,
        role: nextRole,
        gradeId: data.gradeId ?? profile.gradeId,
        preferredLang: data.preferredLang,
        region: data.region ?? null,
        school: data.school ?? null,
        selectedSubjectIds: data.selectedSubjectIds,
        dailyGoalMinutes: data.dailyGoalMinutes,
        onboardingCompleted: true,
        streakDays: computeStreakUpdate(profile.lastActiveDate, profile.streakDays, todayIsoDate()),
        lastActiveDate: todayIsoDate(),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id))
      .returning();

    // Save consent records
    await db.insert(consents).values({
      studentProfileId: profile.id,
      consentType: 'privacy',
      accepted: data.privacyAccepted,
      acceptedAt: data.privacyAccepted ? new Date() : null,
    });
    if (nextRole === 'student') {
      await db.insert(consents).values({
        studentProfileId: profile.id,
        consentType: 'parental_minor',
        accepted: data.parentalConsentAccepted,
        acceptedAt: data.parentalConsentAccepted ? new Date() : null,
      });
    }

    // Generate personal learning plan if none exists yet for student
    if (nextRole === 'student') {
      const existingPlan = await db
        .select()
        .from(learningPlans)
        .where(eq(learningPlans.profileId, profile.id))
        .limit(1);

      if (!existingPlan[0]) {
        const [plan] = await db
          .insert(learningPlans)
          .values({
            profileId: profile.id,
            summaryUz: 'Haftalik shaxsiy reja: asosiy mavzularni o‘rganish, AI ustoz bilan mashq va diagnostik testlar.',
            summaryRu: 'Недельный план: изучение ключевых тем, практика с AI-наставником и диагностические тесты.',
          })
          .returning();

        const starterTopics = await db
          .select()
          .from(topics)
          .limit(3);

        for (let i = 0; i < starterTopics.length; i++) {
          const t = starterTopics[i];
          await db.insert(learningTasks).values({
            planId: plan.id,
            profileId: profile.id,
            topicId: t.id,
            titleUz: i === 0 ? `Darsni o‘qish: ${t.titleUz}` : i === 1 ? `AI ustoz bilan savol-javob: ${t.titleUz}` : `Test topshirish: ${t.titleUz}`,
            titleRu: i === 0 ? `Изучить урок: ${t.titleRu}` : i === 1 ? `Вопросы AI-учителю: ${t.titleRu}` : `Пройти тест: ${t.titleRu}`,
            taskType: i === 0 ? 'lesson' : i === 1 ? 'tutor' : 'test',
            dueDate: new Date(Date.now() + (i + 1) * 86400000).toISOString().slice(0, 10),
          });
        }
      }
    }

    res.json({ profile: updatedRows[0] });
  } catch (error) {
    console.error('Onboarding error:', error);
    res.status(500).json({ error: 'Failed to save onboarding details.' });
  }
});

// Dashboard summary (100% live PostgreSQL data)
studentRouter.get('/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const [
      subjectRows,
      recentAttempts,
      masteryRows,
      taskRows,
      unlockedAchRows,
      allAchRows,
      unreadNotifRows,
      plan,
      usage,
    ] = await Promise.all([
      db.select().from(subjects).where(eq(subjects.isActive, true)).orderBy(asc(subjects.sortOrder)),
      db
        .select({
          id: quizAttempts.id,
          scorePercent: quizAttempts.scorePercent,
          correctCount: quizAttempts.correctCount,
          totalCount: quizAttempts.totalCount,
          xpEarned: quizAttempts.xpEarned,
          completedAt: quizAttempts.completedAt,
          quizTitle: quizzes.title,
          subjectId: quizzes.subjectId,
        })
        .from(quizAttempts)
        .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
        .where(and(eq(quizAttempts.profileId, profile.id), eq(quizAttempts.status, 'completed')))
        .orderBy(desc(quizAttempts.completedAt))
        .limit(6),
      db
        .select({
          topicId: masteryRecords.topicId,
          masteryScore: masteryRecords.masteryScore,
          attemptsCount: masteryRecords.attemptsCount,
          topicTitleUz: topics.titleUz,
          topicTitleRu: topics.titleRu,
          subjectId: topics.subjectId,
          subjectNameUz: subjects.nameUz,
          subjectNameRu: subjects.nameRu,
        })
        .from(masteryRecords)
        .innerJoin(topics, eq(masteryRecords.topicId, topics.id))
        .innerJoin(subjects, eq(topics.subjectId, subjects.id))
        .where(eq(masteryRecords.profileId, profile.id))
        .orderBy(asc(masteryRecords.masteryScore)),
      db
        .select()
        .from(learningTasks)
        .where(eq(learningTasks.profileId, profile.id))
        .orderBy(asc(learningTasks.isCompleted), asc(learningTasks.dueDate))
        .limit(6),
      db
        .select({
          id: achievements.id,
          slug: achievements.slug,
          titleUz: achievements.titleUz,
          titleRu: achievements.titleRu,
          unlockedAt: studentAchievements.unlockedAt,
        })
        .from(studentAchievements)
        .innerJoin(achievements, eq(studentAchievements.achievementId, achievements.id))
        .where(eq(studentAchievements.profileId, profile.id)),
      db.select({ count: sql<number>`count(*)::int` }).from(achievements),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.profileId, profile.id), eq(notifications.isRead, false))),
      getActivePlanForProfile(profile.id),
      getTodayQuotaUsage(profile.id),
    ]);

    // Recommended topics (weakest mastery first, else unstarted topics matching student's grade)
    const masteredIds = new Set(masteryRows.map((m) => m.topicId));
    const weakTopics = masteryRows
      .filter((m) => m.masteryScore < 80)
      .slice(0, 3)
      .map((m) => ({
        topicId: m.topicId,
        titleUz: m.topicTitleUz,
        titleRu: m.topicTitleRu,
        subjectNameUz: m.subjectNameUz,
        subjectNameRu: m.subjectNameRu,
        masteryScore: m.masteryScore,
        reasonKey: 'weak_mastery',
      }));

    let recommendedTopics = weakTopics;
    if (recommendedTopics.length < 3) {
      const candidateTopics = await db
        .select({
          topicId: topics.id,
          titleUz: topics.titleUz,
          titleRu: topics.titleRu,
          subjectNameUz: subjects.nameUz,
          subjectNameRu: subjects.nameRu,
        })
        .from(topics)
        .innerJoin(subjects, eq(topics.subjectId, subjects.id))
        .limit(6);

      for (const ct of candidateTopics) {
        if (recommendedTopics.length >= 3) break;
        if (!masteredIds.has(ct.topicId)) {
          recommendedTopics.push({ ...ct, masteryScore: 0, reasonKey: 'new_topic' });
        }
      }
    }

    // Average mastery per subject for chart
    const subjectProgress = subjectRows.map((sub) => {
      const records = masteryRows.filter((m) => m.subjectId === sub.id);
      const avg =
        records.length > 0
          ? Math.round(records.reduce((acc, r) => acc + r.masteryScore, 0) / records.length)
          : 0;
      return {
        subjectId: sub.id,
        slug: sub.slug,
        nameUz: sub.nameUz,
        nameRu: sub.nameRu,
        category: sub.category,
        masteryAvg: avg,
        practicedTopics: records.length,
      };
    });

    res.json({
      profile,
      plan,
      usage,
      subjects: subjectProgress,
      recentAttempts,
      tasks: taskRows,
      recommendedTopics,
      achievements: unlockedAchRows,
      totalAchievements: allAchRows[0]?.count ?? 0,
      unreadNotifications: unreadNotifRows[0]?.count ?? 0,
    });
  } catch (error) {
    console.error('GET /api/dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard.' });
  }
});

// Subjects & Topics
studentRouter.get('/subjects', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: subjects.id,
        slug: subjects.slug,
        nameUz: subjects.nameUz,
        nameRu: subjects.nameRu,
        nameEn: subjects.nameEn,
        descriptionUz: subjects.descriptionUz,
        descriptionRu: subjects.descriptionRu,
        category: subjects.category,
        topicCount: sql<number>`count(${topics.id})::int`,
      })
      .from(subjects)
      .leftJoin(topics, eq(topics.subjectId, subjects.id))
      .where(eq(subjects.isActive, true))
      .groupBy(subjects.id)
      .orderBy(asc(subjects.sortOrder));
    res.json({ subjects: rows });
  } catch (error) {
    console.error('GET /api/subjects error:', error);
    res.status(500).json({ error: 'Failed to load subjects.' });
  }
});

studentRouter.get('/subjects/:subjectId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const subjectId = req.params.subjectId;
    const gradeFilter = req.query.gradeId as string | undefined;
    const [subject] = await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const topicRows = await db
      .select({
        id: topics.id,
        gradeId: topics.gradeId,
        gradeNumber: grades.number,
        titleUz: topics.titleUz,
        titleRu: topics.titleRu,
        descriptionUz: topics.descriptionUz,
        descriptionRu: topics.descriptionRu,
        difficulty: topics.difficulty,
        isCurriculumVerified: topics.isCurriculumVerified,
        sourceNote: topics.sourceNote,
        lessonId: lessons.id,
        durationMinutes: lessons.durationMinutes,
      })
      .from(topics)
      .innerJoin(grades, eq(topics.gradeId, grades.id))
      .leftJoin(lessons, eq(lessons.topicId, topics.id))
      .where(
        gradeFilter
          ? and(eq(topics.subjectId, subjectId), eq(topics.gradeId, gradeFilter))
          : eq(topics.subjectId, subjectId),
      )
      .orderBy(asc(grades.number), asc(topics.sortOrder));

    const masteryRows = await db
      .select()
      .from(masteryRecords)
      .where(eq(masteryRecords.profileId, req.profile!.id));
    const masteryMap = new Map(masteryRows.map((m) => [m.topicId, m.masteryScore]));

    const gradesList = await db.select().from(grades).orderBy(asc(grades.number));

    res.json({
      subject,
      grades: gradesList,
      topics: topicRows.map((t) => ({
        ...t,
        masteryScore: masteryMap.get(t.id) ?? 0,
        masteryLevel: getMasteryLevelKey(masteryMap.get(t.id) ?? 0),
      })),
    });
  } catch (error) {
    console.error('GET /api/subjects/:id error:', error);
    res.status(500).json({ error: 'Failed to load subject details.' });
  }
});

studentRouter.get('/lessons/:lessonId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lessonId = req.params.lessonId;
    const rows = await db
      .select({
        lesson: lessons,
        topic: topics,
        subject: subjects,
        grade: grades,
      })
      .from(lessons)
      .innerJoin(topics, eq(lessons.topicId, topics.id))
      .innerJoin(subjects, eq(topics.subjectId, subjects.id))
      .innerJoin(grades, eq(topics.gradeId, grades.id))
      .where(eq(lessons.id, lessonId))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }

    const objectives = await db
      .select()
      .from(learningObjectives)
      .where(eq(learningObjectives.topicId, rows[0].topic.id))
      .orderBy(asc(learningObjectives.sortOrder));

    res.json({
      ...rows[0],
      objectives,
    });
  } catch (error) {
    console.error('GET /api/lessons/:id error:', error);
    res.status(500).json({ error: 'Failed to load lesson.' });
  }
});

// Learning Plan & Tasks
studentRouter.get('/learning-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profileId = req.profile!.id;
    const [plan] = await db
      .select()
      .from(learningPlans)
      .where(eq(learningPlans.profileId, profileId))
      .limit(1);
    const tasks = await db
      .select()
      .from(learningTasks)
      .where(eq(learningTasks.profileId, profileId))
      .orderBy(asc(learningTasks.isCompleted), asc(learningTasks.dueDate));
    res.json({ plan: plan ?? null, tasks });
  } catch (error) {
    console.error('GET /api/learning-plan error:', error);
    res.status(500).json({ error: 'Failed to load learning plan.' });
  }
});

studentRouter.patch('/learning-tasks/:taskId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ isCompleted: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }
    const updated = await db
      .update(learningTasks)
      .set({
        isCompleted: parsed.data.isCompleted,
        completedAt: parsed.data.isCompleted ? new Date() : null,
      })
      .where(and(eq(learningTasks.id, req.params.taskId), eq(learningTasks.profileId, req.profile!.id)))
      .returning();
    if (!updated[0]) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task: updated[0] });
  } catch (error) {
    console.error('PATCH /api/learning-tasks error:', error);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

studentRouter.post('/learning-tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      titleUz: z.string().trim().min(2).max(160),
      taskType: z.enum(['lesson', 'tutor', 'test']).default('lesson'),
      dueDate: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task input.' });
      return;
    }
    const profileId = req.profile!.id;
    let [plan] = await db
      .select()
      .from(learningPlans)
      .where(eq(learningPlans.profileId, profileId))
      .limit(1);
    if (!plan) {
      [plan] = await db
        .insert(learningPlans)
        .values({
          profileId,
          summaryUz: 'Shaxsiy o‘quv reja',
          summaryRu: 'Личный учебный план',
        })
        .returning();
    }
    const [task] = await db
      .insert(learningTasks)
      .values({
        planId: plan.id,
        profileId,
        titleUz: parsed.data.titleUz,
        titleRu: parsed.data.titleUz,
        taskType: parsed.data.taskType,
        dueDate: parsed.data.dueDate ?? todayIsoDate(),
      })
      .returning();
    res.status(201).json({ task });
  } catch (error) {
    console.error('POST /api/learning-tasks error:', error);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

// Knowledge Map & Adaptive Analytics
studentRouter.get('/knowledge-map', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profileId = req.profile!.id;
    const allTopics = await db
      .select({
        id: topics.id,
        gradeNumber: grades.number,
        subjectId: subjects.id,
        subjectNameUz: subjects.nameUz,
        subjectNameRu: subjects.nameRu,
        titleUz: topics.titleUz,
        titleRu: topics.titleRu,
        difficulty: topics.difficulty,
        lessonId: lessons.id,
      })
      .from(topics)
      .innerJoin(grades, eq(topics.gradeId, grades.id))
      .innerJoin(subjects, eq(topics.subjectId, subjects.id))
      .leftJoin(lessons, eq(lessons.topicId, topics.id))
      .orderBy(asc(subjects.sortOrder), asc(grades.number));

    const records = await db
      .select()
      .from(masteryRecords)
      .where(eq(masteryRecords.profileId, profileId));
    const recMap = new Map(records.map((r) => [r.topicId, r]));

    const items = allTopics.map((t) => {
      const rec = recMap.get(t.id);
      const score = rec?.masteryScore ?? 0;
      const accuracy =
        rec && rec.totalAnswered > 0 ? Math.round((rec.correctCount / rec.totalAnswered) * 100) : 0;
      return {
        ...t,
        masteryScore: score,
        levelKey: getMasteryLevelKey(score),
        attemptsCount: rec?.attemptsCount ?? 0,
        accuracy,
        repeatedMistakesCount: rec?.repeatedMistakesCount ?? 0,
        lastPracticedAt: rec?.lastPracticedAt ?? null,
      };
    });

    res.json({ items });
  } catch (error) {
    console.error('GET /api/knowledge-map error:', error);
    res.status(500).json({ error: 'Failed to load knowledge map.' });
  }
});

// Achievements
studentRouter.get('/achievements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [all, unlocked] = await Promise.all([
      db.select().from(achievements),
      db.select().from(studentAchievements).where(eq(studentAchievements.profileId, req.profile!.id)),
    ]);
    const unlockedMap = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt]));
    res.json({
      achievements: all.map((a) => ({
        ...a,
        unlocked: unlockedMap.has(a.id),
        unlockedAt: unlockedMap.get(a.id) ?? null,
      })),
    });
  } catch (error) {
    console.error('GET /api/achievements error:', error);
    res.status(500).json({ error: 'Failed to load achievements.' });
  }
});

// Privacy-safe leaderboard (never exposes children's emails, phones, schools, or full names)
studentRouter.get('/leaderboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        fullName: profiles.fullName,
        xp: profiles.xp,
        level: profiles.level,
        streakDays: profiles.streakDays,
        gradeNumber: grades.number,
      })
      .from(profiles)
      .leftJoin(grades, eq(profiles.gradeId, grades.id))
      .where(eq(profiles.role, 'student'))
      .orderBy(desc(profiles.xp))
      .limit(20);

    res.json({
      leaderboard: rows.map((r, idx) => ({
        rank: idx + 1,
        displayName: maskStudentName(r.fullName),
        xp: r.xp,
        level: r.level,
        streakDays: r.streakDays,
        gradeNumber: r.gradeNumber ?? 8,
        isCurrentUser: r.id === req.profile!.id,
      })),
    });
  } catch (error) {
    console.error('GET /api/leaderboard error:', error);
    res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
});

// Notifications
studentRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.profileId, req.profile!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(25);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('GET /api/notifications error:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

studentRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.profileId, req.profile!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/read-all error:', error);
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

// Support tickets
studentRouter.post('/support', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      subject: z.string().trim().min(3).max(120),
      message: z.string().trim().min(10).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid support request.' });
      return;
    }
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        profileId: req.profile!.id,
        subject: parsed.data.subject,
        message: parsed.data.message,
      })
      .returning();
    res.status(201).json({ ticket });
  } catch (error) {
    console.error('POST /api/support error:', error);
    res.status(500).json({ error: 'Failed to create ticket.' });
  }
});
