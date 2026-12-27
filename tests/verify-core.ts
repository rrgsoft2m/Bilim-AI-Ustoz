import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { computeUpdatedMastery, computeLevelFromXp, computeStreakUpdate } from '../src/lib/mastery.ts';
import {
  verifyTelegramInitData,
  verifyPaymeBasicAuth,
  verifyClickSignature,
  escapeCsvCell,
} from '../src/lib/security.ts';
import { maskStudentName } from '../src/server/helpers.ts';

console.log('Running BILIM AI core unit & security tests...');

// 1. Adaptive mastery must NOT report 100% after 1 short attempt
const firstTry = computeUpdatedMastery({
  previousScore: 0,
  previousAttempts: 0,
  previousCorrect: 0,
  previousTotalAnswered: 0,
  previousRepeatedMistakes: 0,
  sessionCorrect: 2,
  sessionTotal: 2,
});
assert.ok(firstTry.masteryScore < 100, `Expected dampened score on first attempt, got ${firstTry.masteryScore}`);
assert.ok(firstTry.masteryScore >= 60, `Expected positive score on 2/2, got ${firstTry.masteryScore}`);

// Multiple strong attempts converge toward high mastery
const multiTry = computeUpdatedMastery({
  previousScore: 75,
  previousAttempts: 3,
  previousCorrect: 9,
  previousTotalAnswered: 10,
  previousRepeatedMistakes: 1,
  sessionCorrect: 5,
  sessionTotal: 5,
});
assert.ok(multiTry.masteryScore >= 85 && multiTry.levelKey === 'strong');

// 2. XP level & streak determinism
assert.equal(computeLevelFromXp(0), 1);
assert.equal(computeLevelFromXp(200), 3);
assert.equal(computeStreakUpdate('2026-12-26', 4, '2026-12-27'), 5);
assert.equal(computeStreakUpdate('2026-12-20', 4, '2026-12-27'), 1);

// 3. Telegram initData HMAC verification accepts valid & rejects forged identity
const botToken = '123456:TEST_BOT_TOKEN_SECRET';
const authDate = String(Math.floor(Date.now() / 1000));
const userPayload = JSON.stringify({ id: 987654321, username: 'test_student', first_name: 'Aziz' });
const checkStr = [`auth_date=${authDate}`, `user=${userPayload}`].sort().join('\n');
const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
const validHash = crypto.createHmac('sha256', secret).update(checkStr).digest('hex');
const validInitData = new URLSearchParams({ auth_date: authDate, user: userPayload, hash: validHash }).toString();

const okTg = verifyTelegramInitData(validInitData, botToken);
assert.equal(okTg.valid, true);
assert.equal(okTg.user?.id, 987654321);

const forgedPayload = JSON.stringify({ id: 111111111, username: 'attacker' });
const forgedInitData = new URLSearchParams({ auth_date: authDate, user: forgedPayload, hash: validHash }).toString();
const badTg = verifyTelegramInitData(forgedInitData, botToken);
assert.equal(badTg.valid, false);

// 4. Payme Basic Auth verification rejects forged callback
const paymeSecret = 'TEST_PAYME_KEY';
const validBasic = `Basic ${Buffer.from(`Paycom:${paymeSecret}`).toString('base64')}`;
assert.equal(verifyPaymeBasicAuth(validBasic, paymeSecret), true);
assert.equal(verifyPaymeBasicAuth('Basic ZmFrZTpmYWtl', paymeSecret), false);
assert.equal(verifyPaymeBasicAuth(validBasic, undefined), false);

// 5. Click MD5 signature verification rejects forged callback
const clickSecret = 'TEST_CLICK_KEY';
const clickParams = {
  click_trans_id: '100',
  service_id: '200',
  merchant_trans_id: 'order-1',
  amount: '29000',
  action: '0',
  sign_time: '2026-12-27 12:00:00',
};
const validClickSign = crypto
  .createHash('md5')
  .update(`${clickParams.click_trans_id}${clickParams.service_id}${clickSecret}${clickParams.merchant_trans_id}${clickParams.amount}${clickParams.action}${clickParams.sign_time}`)
  .digest('hex');
assert.equal(verifyClickSignature({ ...clickParams, sign_string: validClickSign }, clickSecret), true);
assert.equal(verifyClickSignature({ ...clickParams, sign_string: 'deadbeef' }, clickSecret), false);

// 6. CSV formula injection mitigation
assert.equal(escapeCsvCell('=CMD|"/c calc"!A0'), `"'=CMD|""/c calc""!A0"`);

// 7. Privacy-safe minor leaderboard name masking
assert.equal(maskStudentName('Sardor Karimov'), 'Sardor K.');

console.log('All BILIM AI core unit & security assertions passed!');
