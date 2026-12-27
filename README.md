# BILIM AI

**“Bilim olishning yangi avlodi.”** — O‘zbekistonlik 5–11-sinf o‘quvchilari uchun shaxsiy AI ustoz, adaptiv testlar, bilim xaritasi va ota-ona nazorati platformasi.

## Texnologik stek

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, KaTeX + ReactMarkdown
- **Backend**: Node.js + Express (`server.ts`), Zod validatsiya, Drizzle ORM
- **Ma’lumotlar bazasi**: PostgreSQL (Cloud SQL, 30 ta normalizatsiyalangan jadval)
- **Autentifikatsiya**: Firebase Authentication (Google Sign-In) + server-side ID token tekshiruvi
- **AI Ustoz**: Server-side `@google/genai` Interactions API (`gemini-helium`) oqimli (SSE) javoblar bilan
- **Telegram**: Aiogram 3 bot (`telegram-bot/bot.py`) + HMAC-SHA256 `initData` tekshiruvi + Mini App (`/mini-app?tg=1`)
- **To‘lovlar**: Payme JSON-RPC va Click MD5 webhook tekshiruvi (merchant kalitlari `.env` orqali ulanadi)

## Asosiy imkoniyatlar

- **Bilingual UI**: O‘zbek (Lotin) asosiy, Rus va Ingliz tillari qo‘llab-quvvatlanadi.
- **BILIM AI Ustoz**: 7 ta o‘qitish rejimi, fan/sinf/mavzu konteksti, LaTeX formulalar, rasm yuklash, suhbatlar tarixi, fikr-mulohaza (`thumbs up/down`), kunlik limit va xarajat nazorati.
- **Test markazi**: `single`, `multiple`, `boolean`, `short` savol turlari, savol va variantlarni aralashtirish, serverda o‘zgarmas kalit bilan tekshirish.
- **Bilim xaritasi**: Shaffof o‘zlashtirish formulasi (`0–39%`, `40–59%`, `60–79%`, `80–100%`).
- **Ota-ona paneli**: Taklif kodi (`OTA-XXXX-XXXX`) orqali faqat tasdiqlangan farzand natijalarini ko‘rish va maxfiylik so‘rovlari.
- **Admin panel**: Foydalanuvchilar, rollar (RBAC), tasdiqlangan mavzular qo‘shish, tarif limitlarini sozlash, to‘lovlar, yordam so‘rovlari, xavfsiz CSV eksport va audit jurnali.

## Mahalliy ishga tushirish

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
npx tsx src/db/seed.ts
npx tsx tests/verify-core.ts
npm run dev
```

## Muhim eslatmalar (pending tashqi kalitlar)

- **SMS OTP**: `SMS_PROVIDER_URL` va `SMS_PROVIDER_TOKEN` sozlanmaguncha kirish Firebase Google Sign-In orqali ishlaydi.
- **Payme / Click**: Merchant kalitlari kiritilmaguncha to‘lov buyurtmalari `pending` holatda saqlanadi; obuna hech qachon mijoz tomonidan faollashtirilmaydi.
- **Telegram Bot**: `TELEGRAM_BOT_TOKEN` o‘rnatilgach `python telegram-bot/bot.py` orqali ishga tushiriladi.
- **O‘quv dasturi**: Boshlang‘ich mavzular namuna sifatida belgilangan (`is_curriculum_verified = false`) va administrator tasdiqlashi uchun ochiq.
