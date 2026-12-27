import { Router } from 'express';
import { eq, and, desc, asc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  parentLinks,
  profiles,
  masteryRecords,
  topics,
  subjects,
  quizAttempts,
  quizzes,
  consents,
  telegramAccounts,
  subscriptionPlans,
  subscriptions,
  payments,
  supportTickets,
  grades,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  generateInviteCode,
  verifyClickSignature,
  verifyPaymeBasicAuth,
  verifyTelegramInitData,
} from '../lib/security.ts';
import { getActivePlanForProfile, logAudit } from './helpers.ts';

export const integrationRouter = Router();

// ==================== PARENT EXPERIENCE ====================

// Student generates a secure single-use invitation code for their parent
integrationRouter.post('/parent/invite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const inviteCode = generateInviteCode('OTA');
    const [link] = await db
      .insert(parentLinks)
      .values({
        studentProfileId: req.profile!.id,
        inviteCode,
        status: 'pending',
      })
      .returning();
    res.status(201).json({ link });
  } catch (error) {
    console.error('POST /api/parent/invite error:', error);
    res.status(500).json({ error: 'Failed to create parent invite.' });
  }
});

// Parent claims invite code to link child (verified server-side)
integrationRouter.post('/parent/link', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ inviteCode: z.string().trim().min(6).max(32) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid invite code format.' });
      return;
    }

    const code = parsed.data.inviteCode.toUpperCase();
    const [link] = await db
      .select()
      .from(parentLinks)
      .where(and(eq(parentLinks.inviteCode, code), eq(parentLinks.status, 'pending')))
      .limit(1);

    if (!link) {
      res.status(404).json({ error: 'Taklif kodi topilmadi yoki allaqachon ishlatilgan.' });
      return;
    }
    if (link.studentProfileId === req.profile!.id) {
      res.status(400).json({ error: 'O‘zingizning kodingizni biriktira olmaysiz.' });
      return;
    }

    const [updated] = await db
      .update(parentLinks)
      .set({
        parentProfileId: req.profile!.id,
        status: 'verified',
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(parentLinks.id, link.id))
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      action: 'parent_child_linked',
      targetType: 'parent_link',
      targetId: updated.id,
      details: { studentProfileId: updated.studentProfileId },
    });

    res.json({ link: updated });
  } catch (error) {
    console.error('POST /api/parent/link error:', error);
    res.status(500).json({ error: 'Failed to link child.' });
  }
});

// Parent views ONLY verified linked children
integrationRouter.get('/parent/children', requireAuth, async (req: AuthRequest, res) => {
  try {
    const links = await db
      .select({
        linkId: parentLinks.id,
        notifyWeekly: parentLinks.notifyWeekly,
        notifyWeakTopics: parentLinks.notifyWeakTopics,
        verifiedAt: parentLinks.verifiedAt,
        studentId: profiles.id,
        fullName: profiles.fullName,
        xp: profiles.xp,
        level: profiles.level,
        streakDays: profiles.streakDays,
        dailyGoalMinutes: profiles.dailyGoalMinutes,
        gradeNumber: grades.number,
      })
      .from(parentLinks)
      .innerJoin(profiles, eq(parentLinks.studentProfileId, profiles.id))
      .leftJoin(grades, eq(profiles.gradeId, grades.id))
      .where(and(eq(parentLinks.parentProfileId, req.profile!.id), eq(parentLinks.status, 'verified')));

    const enriched = await Promise.all(
      links.map(async (c) => {
        const [attempts, weakTopics, studentConsents] = await Promise.all([
          db
            .select({
              id: quizAttempts.id,
              scorePercent: quizAttempts.scorePercent,
              correctCount: quizAttempts.correctCount,
              totalCount: quizAttempts.totalCount,
              completedAt: quizAttempts.completedAt,
              quizTitle: quizzes.title,
            })
            .from(quizAttempts)
            .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
            .where(and(eq(quizAttempts.profileId, c.studentId), eq(quizAttempts.status, 'completed')))
            .orderBy(desc(quizAttempts.completedAt))
            .limit(5),
          db
            .select({
              topicTitleUz: topics.titleUz,
              subjectNameUz: subjects.nameUz,
              masteryScore: masteryRecords.masteryScore,
            })
            .from(masteryRecords)
            .innerJoin(topics, eq(masteryRecords.topicId, topics.id))
            .innerJoin(subjects, eq(topics.subjectId, subjects.id))
            .where(eq(masteryRecords.profileId, c.studentId))
            .orderBy(asc(masteryRecords.masteryScore))
            .limit(5),
          db
            .select()
            .from(consents)
            .where(eq(consents.studentProfileId, c.studentId))
            .orderBy(desc(consents.updatedAt))
            .limit(5),
        ]);
        return {
          ...c,
          recentAttempts: attempts,
          weakTopics,
          consents: studentConsents,
        };
      }),
    );

    res.json({ children: enriched });
  } catch (error) {
    console.error('GET /api/parent/children error:', error);
    res.status(500).json({ error: 'Failed to load children progress.' });
  }
});

// Parent updates notification prefs for verified linked child
integrationRouter.patch('/parent/links/:linkId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      notifyWeekly: z.boolean().optional(),
      notifyWeakTopics: z.boolean().optional(),
      revoke: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings.' });
      return;
    }

    const [updated] = await db
      .update(parentLinks)
      .set({
        ...(parsed.data.notifyWeekly !== undefined ? { notifyWeekly: parsed.data.notifyWeekly } : {}),
        ...(parsed.data.notifyWeakTopics !== undefined ? { notifyWeakTopics: parsed.data.notifyWeakTopics } : {}),
        ...(parsed.data.revoke ? { status: 'revoked' } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(parentLinks.id, req.params.linkId), eq(parentLinks.parentProfileId, req.profile!.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    res.json({ link: updated });
  } catch (error) {
    console.error('PATCH /api/parent/links error:', error);
    res.status(500).json({ error: 'Failed to update parental settings.' });
  }
});

// Data export or deletion request (privacy for minors)
integrationRouter.post('/parent/privacy-request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      type: z.enum(['export', 'delete']),
      studentProfileId: z.string().uuid().optional(),
      note: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid privacy request.' });
      return;
    }

    // Ensure parent actually has verified link if targeting a student
    if (parsed.data.studentProfileId && parsed.data.studentProfileId !== req.profile!.id) {
      const [link] = await db
        .select()
        .from(parentLinks)
        .where(
          and(
            eq(parentLinks.parentProfileId, req.profile!.id),
            eq(parentLinks.studentProfileId, parsed.data.studentProfileId),
            eq(parentLinks.status, 'verified'),
          ),
        )
        .limit(1);
      if (!link) {
        res.status(403).json({ error: 'Forbidden: Child is not linked.' });
        return;
      }
    }

    const [ticket] = await db
      .insert(supportTickets)
      .values({
        profileId: req.profile!.id,
        subject: parsed.data.type === 'export' ? 'Ma’lumotlarni eksport qilish so‘rovi' : 'Akkauntni o‘chirish so‘rovi',
        message: parsed.data.note || `Request type: ${parsed.data.type}. Student ID: ${parsed.data.studentProfileId ?? req.profile!.id}`,
      })
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      action: `privacy_${parsed.data.type}_request`,
      targetType: 'support_ticket',
      targetId: ticket.id,
    });

    res.status(201).json({ ticket });
  } catch (error) {
    console.error('POST /api/parent/privacy-request error:', error);
    res.status(500).json({ error: 'Failed to submit privacy request.' });
  }
});

// ==================== TELEGRAM BOT & MINI APP ====================

integrationRouter.get('/telegram/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [account] = await db
      .select()
      .from(telegramAccounts)
      .where(eq(telegramAccounts.profileId, req.profile!.id))
      .limit(1);

    res.json({
      configured: Boolean(process.env['TELEGRAM_BOT_TOKEN']),
      botUsername: process.env['TELEGRAM_BOT_USERNAME'] || null,
      account: account ?? null,
    });
  } catch (error) {
    console.error('GET /api/telegram/status error:', error);
    res.status(500).json({ error: 'Failed to load Telegram status.' });
  }
});

integrationRouter.post('/telegram/link-code', requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = generateInviteCode('TG');
    const [existing] = await db
      .select()
      .from(telegramAccounts)
      .where(eq(telegramAccounts.profileId, req.profile!.id))
      .limit(1);

    let account;
    if (existing) {
      [account] = await db
        .update(telegramAccounts)
        .set({ linkCode: code })
        .where(eq(telegramAccounts.id, existing.id))
        .returning();
    } else {
      [account] = await db
        .insert(telegramAccounts)
        .values({ profileId: req.profile!.id, linkCode: code })
        .returning();
    }
    res.json({ account, deepLink: process.env['TELEGRAM_BOT_USERNAME'] ? `https://t.me/${process.env['TELEGRAM_BOT_USERNAME']}?start=${code}` : null });
  } catch (error) {
    console.error('POST /api/telegram/link-code error:', error);
    res.status(500).json({ error: 'Failed to generate Telegram link code.' });
  }
});

// Validates Telegram Mini App initData cryptographically (never trusts unverified user IDs)
integrationRouter.post('/telegram/verify', async (req, res) => {
  try {
    const schema = z.object({ initData: z.string().min(10) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing initData.' });
      return;
    }

    const result = verifyTelegramInitData(parsed.data.initData, process.env['TELEGRAM_BOT_TOKEN']);
    if (!result.valid || !result.user) {
      res.status(401).json({ error: result.reason || 'Invalid Telegram initData signature.' });
      return;
    }

    const [tgRow] = await db
      .select()
      .from(telegramAccounts)
      .where(eq(telegramAccounts.telegramUserId, String(result.user.id)))
      .limit(1);

    res.json({
      verified: true,
      telegramUser: result.user,
      linkedProfileId: tgRow?.profileId ?? null,
    });
  } catch (error) {
    console.error('POST /api/telegram/verify error:', error);
    res.status(500).json({ error: 'Telegram verification failed.' });
  }
});

// ==================== SUBSCRIPTIONS & PAYMENTS (PAYME / CLICK) ====================

integrationRouter.get('/subscriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [plans, activePlan, paymentHistory] = await Promise.all([
      db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true)).orderBy(asc(subscriptionPlans.priceUzsMonthly)),
      getActivePlanForProfile(req.profile!.id),
      db
        .select({
          id: payments.id,
          provider: payments.provider,
          amountUzs: payments.amountUzs,
          status: payments.status,
          verifiedSignature: payments.verifiedSignature,
          createdAt: payments.createdAt,
          planNameUz: subscriptionPlans.nameUz,
        })
        .from(payments)
        .innerJoin(subscriptionPlans, eq(payments.planId, subscriptionPlans.id))
        .where(eq(payments.profileId, req.profile!.id))
        .orderBy(desc(payments.createdAt))
        .limit(20),
    ]);

    res.json({
      plans,
      activePlan,
      payments: paymentHistory,
      providers: {
        paymeConfigured: Boolean(process.env['PAYME_MERCHANT_ID'] && process.env['PAYME_SECRET_KEY']),
        clickConfigured: Boolean(process.env['CLICK_MERCHANT_ID'] && process.env['CLICK_SERVICE_ID'] && process.env['CLICK_SECRET_KEY']),
      },
    });
  } catch (error) {
    console.error('GET /api/subscriptions error:', error);
    res.status(500).json({ error: 'Failed to load subscriptions.' });
  }
});

// Creates a PENDING payment order — NEVER activates subscription client-side!
integrationRouter.post('/payments/checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      planId: z.string().uuid(),
      provider: z.enum(['payme', 'click']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout request.' });
      return;
    }

    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.id, parsed.data.planId), eq(subscriptionPlans.isActive, true)))
      .limit(1);
    if (!plan || plan.priceUzsMonthly <= 0) {
      res.status(400).json({ error: 'Pullik tarifni tanlang.' });
      return;
    }

    const [payment] = await db
      .insert(payments)
      .values({
        profileId: req.profile!.id,
        planId: plan.id,
        provider: parsed.data.provider,
        amountUzs: plan.priceUzsMonthly,
        status: 'pending',
        verifiedSignature: false,
      })
      .returning();

    let checkoutUrl: string | null = null;
    let integrationStatus: 'ready' | 'pending_credentials' = 'pending_credentials';

    if (parsed.data.provider === 'payme' && process.env['PAYME_MERCHANT_ID']) {
      const base = process.env['PAYME_CHECKOUT_URL'] || 'https://checkout.paycom.uz';
      const payload = Buffer.from(
        `m=${process.env['PAYME_MERCHANT_ID']};ac.order_id=${payment.id};a=${plan.priceUzsMonthly * 100}`,
      ).toString('base64');
      checkoutUrl = `${base}/${payload}`;
      integrationStatus = 'ready';
    }

    if (
      parsed.data.provider === 'click' &&
      process.env['CLICK_MERCHANT_ID'] &&
      process.env['CLICK_SERVICE_ID']
    ) {
      const base = process.env['CLICK_CHECKOUT_URL'] || 'https://my.click.uz/services/pay';
      checkoutUrl = `${base}?service_id=${encodeURIComponent(process.env['CLICK_SERVICE_ID'])}&merchant_id=${encodeURIComponent(process.env['CLICK_MERCHANT_ID'])}&amount=${plan.priceUzsMonthly}&transaction_param=${encodeURIComponent(payment.id)}`;
      integrationStatus = 'ready';
    }

    res.status(201).json({
      payment,
      integrationStatus,
      checkoutUrl,
      message:
        integrationStatus === 'ready'
          ? 'To‘lov sahifasiga o‘ting. Obuna faqat server webhook tasdig‘idan so‘ng faollashadi.'
          : `${parsed.data.provider.toUpperCase()} merchant kalitlari hali sozlanmagan. Buyurtma pending holatida saqlandi — obuna faqat server tomonidan tasdiqlangan to‘lovdan so‘ng faollashadi.`,
    });
  } catch (error) {
    console.error('POST /api/payments/checkout error:', error);
    res.status(500).json({ error: 'Failed to create payment order.' });
  }
});

// Payme JSON-RPC webhook with strict Basic Auth verification
integrationRouter.post('/payments/payme/webhook', async (req, res) => {
  const authorized = verifyPaymeBasicAuth(req.headers.authorization, process.env['PAYME_SECRET_KEY']);
  if (!authorized) {
    res.status(200).json({
      error: { code: -32504, message: { uz: 'Ruxsat etilmagan so‘rov', ru: 'Недостаточно привилегий' } },
      id: req.body?.id ?? null,
    });
    return;
  }

  try {
    const { method, params, id } = req.body ?? {};
    const orderId = params?.account?.order_id as string | undefined;

    if (!orderId) {
      res.json({ error: { code: -31050, message: { uz: 'Buyurtma ID topilmadi' } }, id });
      return;
    }

    const [payment] = await db.select().from(payments).where(eq(payments.id, orderId)).limit(1);
    if (!payment) {
      res.json({ error: { code: -31050, message: { uz: 'Buyurtma topilmadi' } }, id });
      return;
    }

    if (method === 'CheckPerformTransaction') {
      const amountMatches = Number(params?.amount) === payment.amountUzs * 100;
      if (!amountMatches) {
        res.json({ error: { code: -31001, message: { uz: 'Summa mos kelmadi' } }, id });
        return;
      }
      res.json({ result: { allow: true }, id });
      return;
    }

    if (method === 'PerformTransaction') {
      await db
        .update(payments)
        .set({ status: 'paid', verifiedSignature: true, externalTxId: String(params?.id ?? ''), updatedAt: new Date() })
        .where(eq(payments.id, payment.id));

      // Activate subscription ONLY after verified server webhook
      const expiresAt = new Date(Date.now() + 30 * 86400000);
      await db
        .update(subscriptions)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(and(eq(subscriptions.profileId, payment.profileId), eq(subscriptions.status, 'active')));
      await db.insert(subscriptions).values({
        profileId: payment.profileId,
        planId: payment.planId,
        status: 'active',
        expiresAt,
      });

      await logAudit({
        action: 'payme_payment_verified',
        targetType: 'payment',
        targetId: payment.id,
        details: { amountUzs: payment.amountUzs },
      });

      res.json({ result: { transaction: payment.id, perform_time: Date.now(), state: 2 }, id });
      return;
    }

    if (method === 'CancelTransaction') {
      await db
        .update(payments)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
      res.json({ result: { transaction: payment.id, cancel_time: Date.now(), state: -1 }, id });
      return;
    }

    res.json({ error: { code: -32601, message: { uz: 'Metod topilmadi' } }, id });
  } catch (error) {
    console.error('Payme webhook error:', error);
    res.status(500).json({ error: 'Webhook processing error' });
  }
});

// Click prepare/complete webhook with strict MD5 signature verification
integrationRouter.post('/payments/click/webhook', async (req, res) => {
  const b = req.body ?? {};
  const valid = verifyClickSignature(
    {
      click_trans_id: String(b.click_trans_id ?? ''),
      service_id: String(b.service_id ?? ''),
      merchant_trans_id: String(b.merchant_trans_id ?? ''),
      merchant_prepare_id: b.merchant_prepare_id ? String(b.merchant_prepare_id) : undefined,
      amount: String(b.amount ?? ''),
      action: String(b.action ?? ''),
      sign_time: String(b.sign_time ?? ''),
      sign_string: String(b.sign_string ?? ''),
    },
    process.env['CLICK_SECRET_KEY'],
  );

  if (!valid) {
    res.status(401).json({ error: -1, error_note: 'SIGN CHECK FAILED!' });
    return;
  }

  try {
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, String(b.merchant_trans_id)))
      .limit(1);

    if (!payment) {
      res.json({ error: -5, error_note: 'Order not found' });
      return;
    }
    if (Number(b.amount) !== payment.amountUzs) {
      res.json({ error: -2, error_note: 'Incorrect parameter amount' });
      return;
    }

    if (String(b.action) === '0') {
      res.json({
        click_trans_id: b.click_trans_id,
        merchant_trans_id: payment.id,
        merchant_prepare_id: payment.id,
        error: 0,
        error_note: 'Success',
      });
      return;
    }

    if (String(b.action) === '1' && Number(b.error) === 0) {
      await db
        .update(payments)
        .set({ status: 'paid', verifiedSignature: true, externalTxId: String(b.click_trans_id), updatedAt: new Date() })
        .where(eq(payments.id, payment.id));

      const expiresAt = new Date(Date.now() + 30 * 86400000);
      await db
        .update(subscriptions)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(and(eq(subscriptions.profileId, payment.profileId), eq(subscriptions.status, 'active')));
      await db.insert(subscriptions).values({
        profileId: payment.profileId,
        planId: payment.planId,
        status: 'active',
        expiresAt,
      });

      await logAudit({
        action: 'click_payment_verified',
        targetType: 'payment',
        targetId: payment.id,
      });

      res.json({
        click_trans_id: b.click_trans_id,
        merchant_trans_id: payment.id,
        merchant_confirm_id: payment.id,
        error: 0,
        error_note: 'Success',
      });
      return;
    }

    res.json({ error: -9, error_note: 'Transaction cancelled' });
  } catch (error) {
    console.error('Click webhook error:', error);
    res.status(500).json({ error: -7, error_note: 'Internal error' });
  }
});
