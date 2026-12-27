import { Router } from 'express';
import { eq, and, inArray, desc, asc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  questions,
  questionOptions,
  quizzes,
  quizQuestions,
  quizAttempts,
  quizAnswers,
  masteryRecords,
  profiles,
  subjects,
  topics,
  grades,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { createQuizSchema, submitQuizSchema } from '../lib/security.ts';
import {
  computeLevelFromXp,
  computeStreakUpdate,
  computeUpdatedMastery,
  todayIsoDate,
} from '../lib/mastery.ts';
import {
  evaluateAndUnlockAchievements,
  getActivePlanForProfile,
  getTodayQuotaUsage,
} from './helpers.ts';

export const testsRouter = Router();

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// List available filter options + attempt history
testsRouter.get('/tests/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [gradeRows, subjectRows, topicRows, attempts] = await Promise.all([
      db.select().from(grades).orderBy(asc(grades.number)),
      db.select().from(subjects).where(eq(subjects.isActive, true)).orderBy(asc(subjects.sortOrder)),
      db.select({
        id: topics.id,
        gradeId: topics.gradeId,
        subjectId: topics.subjectId,
        titleUz: topics.titleUz,
        titleRu: topics.titleRu,
      }).from(topics),
      db
        .select({
          id: quizAttempts.id,
          quizId: quizAttempts.quizId,
          scorePercent: quizAttempts.scorePercent,
          correctCount: quizAttempts.correctCount,
          totalCount: quizAttempts.totalCount,
          durationSeconds: quizAttempts.durationSeconds,
          xpEarned: quizAttempts.xpEarned,
          status: quizAttempts.status,
          completedAt: quizAttempts.completedAt,
          quizTitle: quizzes.title,
          subjectNameUz: subjects.nameUz,
          subjectNameRu: subjects.nameRu,
        })
        .from(quizAttempts)
        .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
        .innerJoin(subjects, eq(quizzes.subjectId, subjects.id))
        .where(eq(quizAttempts.profileId, req.profile!.id))
        .orderBy(desc(quizAttempts.startedAt))
        .limit(20),
    ]);

    const [plan, usage] = await Promise.all([
      getActivePlanForProfile(req.profile!.id),
      getTodayQuotaUsage(req.profile!.id),
    ]);

    res.json({ grades: gradeRows, subjects: subjectRows, topics: topicRows, attempts, plan, usage });
  } catch (error) {
    console.error('GET /api/tests/overview error:', error);
    res.status(500).json({ error: 'Failed to load test center.' });
  }
});

// Create randomized test from verified question bank (enforcing daily test quota)
testsRouter.post('/tests/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test parameters.', details: parsed.error.flatten() });
      return;
    }

    const profile = req.profile!;
    const [plan, usage] = await Promise.all([
      getActivePlanForProfile(profile.id),
      getTodayQuotaUsage(profile.id),
    ]);

    if (usage.testsUsedToday >= plan.testQuotaPerDay) {
      res.status(429).json({
        error: `Kunlik test limiti tugadi (${plan.testQuotaPerDay}/${plan.testQuotaPerDay}). Rejangizni yangilang yoki ertaga davom eting.`,
        code: 'TEST_QUOTA_EXCEEDED',
      });
      return;
    }

    const data = parsed.data;
    // Try exact topic/grade/subject first, then fall back to subject questions so tests always feel rich
    let pool = await db
      .select()
      .from(questions)
      .where(
        data.topicId
          ? and(eq(questions.topicId, data.topicId), eq(questions.isVerified, true))
          : and(eq(questions.subjectId, data.subjectId), eq(questions.gradeId, data.gradeId), eq(questions.isVerified, true)),
      );

    if (pool.length === 0) {
      pool = await db
        .select()
        .from(questions)
        .where(and(eq(questions.subjectId, data.subjectId), eq(questions.isVerified, true)));
    }
    if (pool.length === 0) {
      pool = await db.select().from(questions).where(eq(questions.isVerified, true));
    }

    const selected = shuffle(pool).slice(0, Math.min(data.questionCount, pool.length));
    const [subject] = await db.select().from(subjects).where(eq(subjects.id, data.subjectId)).limit(1);
    const [topic] = data.topicId
      ? await db.select().from(topics).where(eq(topics.id, data.topicId)).limit(1)
      : [undefined];

    const title = topic ? `${subject?.nameUz ?? 'Test'}: ${topic.titleUz}` : `${subject?.nameUz ?? 'Test'} nazorat testi`;

    const [quiz] = await db
      .insert(quizzes)
      .values({
        profileId: profile.id,
        gradeId: data.gradeId,
        subjectId: data.subjectId,
        topicId: data.topicId ?? null,
        title,
        durationMinutes: data.durationMinutes,
        questionCount: selected.length,
      })
      .returning();

    for (let i = 0; i < selected.length; i++) {
      await db.insert(quizQuestions).values({
        quizId: quiz.id,
        questionId: selected[i].id,
        sortOrder: i,
      });
    }

    const [attempt] = await db
      .insert(quizAttempts)
      .values({
        quizId: quiz.id,
        profileId: profile.id,
        totalCount: selected.length,
        status: 'in_progress',
      })
      .returning();

    res.status(201).json({ quizId: quiz.id, attemptId: attempt.id });
  } catch (error) {
    console.error('POST /api/tests/generate error:', error);
    res.status(500).json({ error: 'Failed to generate test.' });
  }
});

// Load quiz questions WITHOUT leaking correct answers!
testsRouter.get('/tests/:quizId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, req.params.quizId), eq(quizzes.profileId, req.profile!.id)))
      .limit(1);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, quiz.id), eq(quizAttempts.profileId, req.profile!.id)))
      .orderBy(desc(quizAttempts.startedAt))
      .limit(1);

    const qLinks = await db
      .select({
        question: questions,
        sortOrder: quizQuestions.sortOrder,
      })
      .from(quizQuestions)
      .innerJoin(questions, eq(quizQuestions.questionId, questions.id))
      .where(eq(quizQuestions.quizId, quiz.id))
      .orderBy(asc(quizQuestions.sortOrder));

    const qIds = qLinks.map((q) => q.question.id);
    const allOptions = qIds.length
      ? await db
          .select({
            id: questionOptions.id,
            questionId: questionOptions.questionId,
            labelUz: questionOptions.labelUz,
            labelRu: questionOptions.labelRu,
            sortOrder: questionOptions.sortOrder,
          })
          .from(questionOptions)
          .where(inArray(questionOptions.questionId, qIds))
      : [];

    const sanitizedQuestions = qLinks.map(({ question }) => ({
      id: question.id,
      questionType: question.questionType,
      promptUz: question.promptUz,
      promptRu: question.promptRu,
      difficulty: question.difficulty,
      // Shuffle answer options for anti-memorization
      options: shuffle(allOptions.filter((o) => o.questionId === question.id)),
    }));

    res.json({ quiz, attempt, questions: sanitizedQuestions });
  } catch (error) {
    console.error('GET /api/tests/:quizId error:', error);
    res.status(500).json({ error: 'Failed to load test.' });
  }
});

// Deterministic server-side grading against verified answer keys + adaptive mastery update
testsRouter.post('/tests/:quizId/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = submitQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid submission payload.' });
      return;
    }

    const profile = req.profile!;
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, req.params.quizId), eq(quizzes.profileId, profile.id)))
      .limit(1);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, quiz.id), eq(quizAttempts.profileId, profile.id)))
      .orderBy(desc(quizAttempts.startedAt))
      .limit(1);
    if (!attempt) {
      res.status(404).json({ error: 'Attempt not found.' });
      return;
    }
    if (attempt.status === 'completed') {
      res.json({ attemptId: attempt.id, alreadySubmitted: true });
      return;
    }

    const qLinks = await db
      .select({ question: questions })
      .from(quizQuestions)
      .innerJoin(questions, eq(quizQuestions.questionId, questions.id))
      .where(eq(quizQuestions.quizId, quiz.id));

    const qIds = qLinks.map((q) => q.question.id);
    const options = qIds.length
      ? await db.select().from(questionOptions).where(inArray(questionOptions.questionId, qIds))
      : [];

    const submittedMap = new Map(parsed.data.answers.map((a) => [a.questionId, a]));

    let correctCount = 0;
    const topicStats = new Map<string, { correct: number; total: number }>();

    for (const { question } of qLinks) {
      const sub = submittedMap.get(question.id);
      const qOpts = options.filter((o) => o.questionId === question.id);
      const correctOptionIds = qOpts.filter((o) => o.isCorrect).map((o) => o.id).sort();
      let isCorrect = false;

      if (question.questionType === 'short') {
        const expected = (question.correctAnswerText ?? '').trim().toLowerCase();
        const actual = (sub?.shortAnswer ?? '').trim().toLowerCase();
        isCorrect = expected.length > 0 && actual === expected;
      } else {
        const chosen = [...new Set(sub?.selectedOptionIds ?? [])].sort();
        isCorrect =
          correctOptionIds.length > 0 &&
          chosen.length === correctOptionIds.length &&
          chosen.every((id, i) => id === correctOptionIds[i]);
      }

      if (isCorrect) correctCount += 1;

      const tStat = topicStats.get(question.topicId) ?? { correct: 0, total: 0 };
      tStat.total += 1;
      if (isCorrect) tStat.correct += 1;
      topicStats.set(question.topicId, tStat);

      await db.insert(quizAnswers).values({
        attemptId: attempt.id,
        questionId: question.id,
        selectedOptionIdsJson: sub?.selectedOptionIds ?? [],
        shortAnswer: sub?.shortAnswer ?? null,
        isCorrect,
      });
    }

    const totalCount = qLinks.length;
    const scorePercent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const xpEarned = 15 + correctCount * 10 + (scorePercent >= 80 ? 20 : 0);

    await db
      .update(quizAttempts)
      .set({
        scorePercent,
        correctCount,
        totalCount,
        durationSeconds: parsed.data.durationSeconds,
        xpEarned,
        status: 'completed',
        completedAt: new Date(),
      })
      .where(eq(quizAttempts.id, attempt.id));

    // Update adaptive mastery records transparently per topic
    for (const [topicId, stat] of topicStats.entries()) {
      const [existing] = await db
        .select()
        .from(masteryRecords)
        .where(and(eq(masteryRecords.profileId, profile.id), eq(masteryRecords.topicId, topicId)))
        .limit(1);

      const updated = computeUpdatedMastery({
        previousScore: existing?.masteryScore ?? 0,
        previousAttempts: existing?.attemptsCount ?? 0,
        previousCorrect: existing?.correctCount ?? 0,
        previousTotalAnswered: existing?.totalAnswered ?? 0,
        previousRepeatedMistakes: existing?.repeatedMistakesCount ?? 0,
        sessionCorrect: stat.correct,
        sessionTotal: stat.total,
      });

      await db
        .insert(masteryRecords)
        .values({
          profileId: profile.id,
          topicId,
          masteryScore: updated.masteryScore,
          attemptsCount: updated.attemptsCount,
          correctCount: updated.correctCount,
          totalAnswered: updated.totalAnswered,
          studyMinutes: Math.max(1, Math.round(parsed.data.durationSeconds / 60)),
          repeatedMistakesCount: updated.repeatedMistakesCount,
          lastPracticedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [masteryRecords.profileId, masteryRecords.topicId],
          set: {
            masteryScore: updated.masteryScore,
            attemptsCount: updated.attemptsCount,
            correctCount: updated.correctCount,
            totalAnswered: updated.totalAnswered,
            studyMinutes: (existing?.studyMinutes ?? 0) + Math.max(1, Math.round(parsed.data.durationSeconds / 60)),
            repeatedMistakesCount: updated.repeatedMistakesCount,
            lastPracticedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    }

    // Update student XP, Level, Streak (preventing duplicate claims via completed status check above)
    const nextXp = profile.xp + xpEarned;
    await db
      .update(profiles)
      .set({
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        streakDays: computeStreakUpdate(profile.lastActiveDate, profile.streakDays, todayIsoDate()),
        lastActiveDate: todayIsoDate(),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id));

    const unlocked = await evaluateAndUnlockAchievements(profile.id);

    res.json({
      attemptId: attempt.id,
      scorePercent,
      correctCount,
      totalCount,
      xpEarned,
      unlockedAchievements: unlocked,
    });
  } catch (error) {
    console.error('POST /api/tests/:quizId/submit error:', error);
    res.status(500).json({ error: 'Failed to submit test.' });
  }
});

// Detailed result review (after completion)
testsRouter.get('/results/:attemptId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [attempt] = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.id, req.params.attemptId), eq(quizAttempts.profileId, req.profile!.id)))
      .limit(1);
    if (!attempt) {
      res.status(404).json({ error: 'Result not found.' });
      return;
    }

    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, attempt.quizId)).limit(1);
    const answers = await db
      .select({
        answer: quizAnswers,
        question: questions,
        topicTitleUz: topics.titleUz,
        topicTitleRu: topics.titleRu,
      })
      .from(quizAnswers)
      .innerJoin(questions, eq(quizAnswers.questionId, questions.id))
      .innerJoin(topics, eq(questions.topicId, topics.id))
      .where(eq(quizAnswers.attemptId, attempt.id));

    const qIds = answers.map((a) => a.question.id);
    const options = qIds.length
      ? await db.select().from(questionOptions).where(inArray(questionOptions.questionId, qIds))
      : [];

    const detailed = answers.map((row) => ({
      questionId: row.question.id,
      questionType: row.question.questionType,
      promptUz: row.question.promptUz,
      promptRu: row.question.promptRu,
      explanationUz: row.question.explanationUz,
      explanationRu: row.question.explanationRu,
      correctAnswerText: row.question.correctAnswerText,
      topicTitleUz: row.topicTitleUz,
      topicTitleRu: row.topicTitleRu,
      selectedOptionIds: row.answer.selectedOptionIdsJson ?? [],
      shortAnswer: row.answer.shortAnswer,
      isCorrect: row.answer.isCorrect,
      options: options.filter((o) => o.questionId === row.question.id),
    }));

    const weakTopicIds = [...new Set(detailed.filter((d) => !d.isCorrect).map((d) => d.topicTitleUz))];

    res.json({ attempt, quiz, detailed, weakTopics: weakTopicIds });
  } catch (error) {
    console.error('GET /api/results/:attemptId error:', error);
    res.status(500).json({ error: 'Failed to load test results.' });
  }
});
