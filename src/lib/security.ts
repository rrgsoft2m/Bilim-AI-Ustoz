import crypto from 'node:crypto';
import { z } from 'zod';

/**
 * Cryptographically verifies Telegram WebApp initData using HMAC-SHA256
 * per Telegram Bot API specification. Never trust raw user IDs from client.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string | undefined,
): { valid: boolean; user?: { id: number; username?: string; first_name?: string }; authDate?: number; reason?: string } {
  if (!botToken) {
    return { valid: false, reason: 'TELEGRAM_BOT_TOKEN is not configured on the server.' };
  }
  if (!initData || typeof initData !== 'string') {
    return { valid: false, reason: 'Missing initData string.' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return { valid: false, reason: 'Invalid or missing signature hash.' };
  }

  const dataCheckParts: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      dataCheckParts.push(`${key}=${value}`);
    }
  });
  dataCheckParts.sort();
  const dataCheckString = dataCheckParts.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const a = Buffer.from(calculatedHash, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Signature mismatch.' };
  }

  const authDate = Number(params.get('auth_date') || 0);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authDate || nowSec - authDate > 86400) {
    return { valid: false, reason: 'initData expired.' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { valid: false, reason: 'Missing Telegram user payload.' };
  }

  try {
    const parsed = JSON.parse(userRaw) as { id?: number; username?: string; first_name?: string };
    if (typeof parsed.id !== 'number') {
      return { valid: false, reason: 'Invalid Telegram user id.' };
    }
    return {
      valid: true,
      user: {
        id: parsed.id,
        username: parsed.username,
        first_name: parsed.first_name,
      },
      authDate,
    };
  } catch {
    return { valid: false, reason: 'Malformed user payload.' };
  }
}

/**
 * Verifies Payme Merchant API Basic Authorization header.
 */
export function verifyPaymeBasicAuth(authHeader: string | undefined, secretKey: string | undefined): boolean {
  if (!secretKey || !authHeader || !authHeader.startsWith('Basic ')) {
    return false;
  }
  const encoded = authHeader.slice('Basic '.length).trim();
  let decoded = '';
  try {
    decoded = Buffer.from(encoded, 'base64').toString('utf8');
  } catch {
    return false;
  }
  const expected = `Paycom:${secretKey}`;
  const a = Buffer.from(decoded, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Computes and verifies Click Merchant API MD5 sign_string.
 */
export function verifyClickSignature(
  params: {
    click_trans_id: string;
    service_id: string;
    merchant_trans_id: string;
    merchant_prepare_id?: string;
    amount: string;
    action: string;
    sign_time: string;
    sign_string: string;
  },
  secretKey: string | undefined,
): boolean {
  if (!secretKey || !params.sign_string) return false;
  const raw =
    params.action === '1'
      ? `${params.click_trans_id}${params.service_id}${secretKey}${params.merchant_trans_id}${params.merchant_prepare_id ?? ''}${params.amount}${params.action}${params.sign_time}`
      : `${params.click_trans_id}${params.service_id}${secretKey}${params.merchant_trans_id}${params.amount}${params.action}${params.sign_time}`;
  const expected = crypto.createHash('md5').update(raw).digest('hex');
  const a = Buffer.from(expected.toLowerCase(), 'utf8');
  const b = Buffer.from(params.sign_string.toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Formula-injection safe CSV cell escaping.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function generateInviteCode(prefix = 'BLM'): string {
  const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  role: z.enum(['student', 'parent']).default('student'),
  gradeId: z.string().uuid().optional().nullable(),
  preferredLang: z.enum(['uz', 'ru', 'en']).default('uz'),
  region: z.string().trim().max(80).optional().nullable(),
  school: z.string().trim().max(120).optional().nullable(),
  selectedSubjectIds: z.array(z.string().uuid()).max(12).optional().default([]),
  dailyGoalMinutes: z.number().int().min(10).max(180).default(30),
  parentalConsentAccepted: z.boolean().default(false),
  privacyAccepted: z.boolean().default(true),
});

export const tutorMessageSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  subjectId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  mode: z
    .enum(['explain', 'solve', 'examples', 'practice', 'mistakes', 'exam', 'summary'])
    .default('explain'),
  message: z.string().trim().min(1).max(3000),
  imageBase64: z.string().max(4_500_000).optional().nullable(),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional().nullable(),
});

export const createQuizSchema = z.object({
  gradeId: z.string().uuid(),
  subjectId: z.string().uuid(),
  topicId: z.string().uuid().optional().nullable(),
  questionCount: z.number().int().min(1).max(20).default(5),
  durationMinutes: z.number().int().min(3).max(60).default(15),
});

export const submitQuizSchema = z.object({
  durationSeconds: z.number().int().min(1).max(7200).default(60),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        selectedOptionIds: z.array(z.string().uuid()).optional().default([]),
        shortAnswer: z.string().trim().max(500).optional().nullable(),
      }),
    )
    .max(50),
});
