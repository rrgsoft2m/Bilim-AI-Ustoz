import { Router } from 'express';
import { eq, and, desc, asc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  conversations,
  messages,
  subjects,
  topics,
  grades,
  aiUsage,
  profiles,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { tutorMessageSchema } from '../lib/security.ts';
import {
  getGeminiClient,
  TUTOR_MODEL,
  buildTutorSystemInstruction,
  estimateTokensAndCost,
} from '../lib/gemini.ts';
import { computeLevelFromXp, computeStreakUpdate, todayIsoDate } from '../lib/mastery.ts';
import {
  evaluateAndUnlockAchievements,
  getActivePlanForProfile,
  getTodayQuotaUsage,
} from './helpers.ts';

export const tutorRouter = Router();

// List user's conversations
tutorRouter.get('/tutor/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: conversations.id,
        title: conversations.title,
        mode: conversations.mode,
        subjectId: conversations.subjectId,
        topicId: conversations.topicId,
        updatedAt: conversations.updatedAt,
        subjectNameUz: subjects.nameUz,
        subjectNameRu: subjects.nameRu,
      })
      .from(conversations)
      .leftJoin(subjects, eq(conversations.subjectId, subjects.id))
      .where(eq(conversations.profileId, req.profile!.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(30);
    res.json({ conversations: rows });
  } catch (error) {
    console.error('GET /api/tutor/conversations error:', error);
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

// Load single conversation (strictly scoped to authenticated owner)
tutorRouter.get('/tutor/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, req.params.id), eq(conversations.profileId, req.profile!.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conv.id))
      .orderBy(asc(messages.createdAt));
    res.json({ conversation: conv, messages: msgs });
  } catch (error) {
    console.error('GET /api/tutor/conversations/:id error:', error);
    res.status(500).json({ error: 'Failed to load conversation.' });
  }
});

// Delete own conversation
tutorRouter.delete('/tutor/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, req.params.id), eq(conversations.profileId, req.profile!.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    await db.delete(aiUsage).where(eq(aiUsage.conversationId, conv.id));
    await db.delete(messages).where(eq(messages.conversationId, conv.id));
    await db.delete(conversations).where(eq(conversations.id, conv.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/tutor/conversations/:id error:', error);
    res.status(500).json({ error: 'Failed to delete conversation.' });
  }
});

// Message feedback (thumbs up/down)
tutorRouter.post('/tutor/messages/:id/feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ feedback: z.enum(['up', 'down']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid feedback.' });
      return;
    }
    const [msg] = await db
      .select({ id: messages.id, profileId: conversations.profileId })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(eq(messages.id, req.params.id))
      .limit(1);
    if (!msg || msg.profileId !== req.profile!.id) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    await db
      .update(messages)
      .set({ feedback: parsed.data.feedback })
      .where(eq(messages.id, msg.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/tutor/messages/:id/feedback error:', error);
    res.status(500).json({ error: 'Failed to save feedback.' });
  }
});

// Streaming SSE AI Ustoz tutoring endpoint with server-side quota enforcement
tutorRouter.post('/tutor/message', requireAuth, async (req: AuthRequest, res) => {
  const parsed = tutorMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid message payload.', details: parsed.error.flatten() });
    return;
  }

  const profile = req.profile!;
  const data = parsed.data;

  try {
    // 1. Server-side quota enforcement (free users can NEVER bypass quotas)
    const [plan, usage] = await Promise.all([
      getActivePlanForProfile(profile.id),
      getTodayQuotaUsage(profile.id),
    ]);

    if (usage.aiUsedToday >= plan.aiQuotaPerDay) {
      res.status(429).json({
        error: `Kunlik AI ustoz limiti tugadi (${plan.aiQuotaPerDay}/${plan.aiQuotaPerDay}). Rejangizni yangilang yoki ertaga davom eting.`,
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    // 2. Load or create conversation (always verifying ownership)
    let conv;
    if (data.conversationId) {
      const [existing] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, data.conversationId), eq(conversations.profileId, profile.id)))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      conv = existing;
    } else {
      const titleCandidate = data.message.slice(0, 64).trim();
      const [created] = await db
        .insert(conversations)
        .values({
          profileId: profile.id,
          subjectId: data.subjectId ?? null,
          topicId: data.topicId ?? null,
          mode: data.mode,
          title: titleCandidate || 'Yangi suhbat',
        })
        .returning();
      conv = created;
    }

    // 3. Resolve grade, subject, and topic context
    const [gradeRows, subjectRows, topicRows] = await Promise.all([
      profile.gradeId ? db.select().from(grades).where(eq(grades.id, profile.gradeId)).limit(1) : Promise.resolve([]),
      conv.subjectId ? db.select().from(subjects).where(eq(subjects.id, conv.subjectId)).limit(1) : Promise.resolve([]),
      conv.topicId ? db.select().from(topics).where(eq(topics.id, conv.topicId)).limit(1) : Promise.resolve([]),
    ]);

    const lang = (['uz', 'ru', 'en'].includes(profile.preferredLang) ? profile.preferredLang : 'uz') as 'uz' | 'ru' | 'en';
    const systemInstruction = buildTutorSystemInstruction({
      lang,
      gradeNumber: gradeRows[0]?.number ?? 8,
      subjectName: subjectRows[0]?.nameUz ?? 'Umumiy maktab fani',
      topicTitle: topicRows[0]?.titleUz ?? null,
      mode: data.mode,
    });

    // Save user message first
    await db.insert(messages).values({
      conversationId: conv.id,
      role: 'user',
      content: data.message,
      hasImage: Boolean(data.imageBase64),
    });

    // 4. Configure Server-Sent Events (SSE)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    writeEvent('meta', { conversationId: conv.id, mode: data.mode });

    const ai = getGeminiClient();
    const inputPayload = data.imageBase64 && data.imageMimeType
      ? [
          {
            type: 'image' as const,
            mime_type: data.imageMimeType,
            data: data.imageBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, ''),
          },
          { type: 'text' as const, text: data.message },
        ]
      : data.message;

    let assistantText = '';
    let nextInteractionId = '';

    // Use stateful chaining only with server-verified previousInteractionId from DB
    const stream = await ai.interactions.create({
      model: TUTOR_MODEL,
      input: inputPayload,
      system_instruction: systemInstruction,
      previous_interaction_id: conv.previousInteractionId ?? undefined,
      stream: true,
    });

    for await (const event of stream) {
      if (event.event_type === 'interaction.created' || event.event_type === 'interaction.completed') {
        if (event.interaction?.id) {
          nextInteractionId = event.interaction.id;
        }
      } else if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        assistantText += event.delta.text;
        writeEvent('delta', { text: event.delta.text });
      }
    }

    if (!assistantText.trim()) {
      assistantText =
        lang === 'ru'
          ? 'Не удалось сформировать ответ. Попробуйте переформулировать вопрос.'
          : 'Javob shakllantirilmadi. Savolni boshqacharoq yozib ko‘ring.';
      writeEvent('delta', { text: assistantText });
    }

    const { estimatedTokens, estimatedCostUsd } = estimateTokensAndCost(
      systemInstruction.length + data.message.length,
      assistantText.length,
    );

    const [savedAssistant] = await db
      .insert(messages)
      .values({
        conversationId: conv.id,
        role: 'assistant',
        content: assistantText,
        tokensUsed: estimatedTokens,
        model: TUTOR_MODEL,
      })
      .returning();

    await db
      .update(conversations)
      .set({
        previousInteractionId: nextInteractionId || conv.previousInteractionId,
        mode: data.mode,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, conv.id));

    await db.insert(aiUsage).values({
      profileId: profile.id,
      conversationId: conv.id,
      model: TUTOR_MODEL,
      promptChars: data.message.length,
      outputChars: assistantText.length,
      estimatedTokens,
      estimatedCostUsd,
      usageDate: todayIsoDate(),
    });

    // Small XP reward for asking a learning question + streak update
    const nextXp = profile.xp + 5;
    const nextStreak = computeStreakUpdate(profile.lastActiveDate, profile.streakDays, todayIsoDate());
    await db
      .update(profiles)
      .set({
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        streakDays: nextStreak,
        lastActiveDate: todayIsoDate(),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id));

    const unlocked = await evaluateAndUnlockAchievements(profile.id);

    writeEvent('done', {
      conversationId: conv.id,
      messageId: savedAssistant.id,
      tokensUsed: estimatedTokens,
      aiUsedToday: usage.aiUsedToday + 1,
      aiQuotaPerDay: plan.aiQuotaPerDay,
      xpEarned: 5,
      unlockedAchievements: unlocked,
    });
    res.end();
  } catch (error: unknown) {
    console.error('AI Tutor error:', error);
    const message =
      error instanceof Error && error.message.includes('GEMINI_API_KEY')
        ? 'AI xizmati hozircha sozlanmagan (Settings > Secrets bo‘limida GEMINI_API_KEY ni tekshiring).'
        : 'AI Ustoz bilan bog‘lanishda xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});
