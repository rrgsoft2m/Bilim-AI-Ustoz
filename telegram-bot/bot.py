"""
BILIM AI Telegram Bot (Aiogram 3)
Connects to the shared BILIM AI Express + PostgreSQL backend.
Commands: /start, /help, /profile, /subjects, /tutor, /test, /results, /progress, /daily, /subscribe, /settings
"""
import asyncio
import os
import logging
import aiohttp
from aiogram import Bot, Dispatcher, types
from aiogram.filters import Command
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo

logging.basicConfig(level=logging.INFO)

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
APP_URL = os.getenv("APP_URL", "http://localhost:3000").rstrip("/")
MINI_APP_URL = f"{APP_URL}/mini-app?tg=1"

dp = Dispatcher()


def webapp_keyboard(label: str = "BILIM AI Mini App", path: str = "/mini-app?tg=1") -> InlineKeyboardMarkup:
    url = f"{APP_URL}{path}"
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=label, web_app=WebAppInfo(url=url))]]
    )


async def fetch_catalog_subjects() -> list[dict]:
    async with aiohttp.ClientSession() as session:
        async with session.get(f"{APP_URL}/api/subjects", timeout=aiohttp.ClientTimeout(total=10)) as resp:
            if resp.status == 200:
                data = await resp.json()
                return data.get("subjects", [])
    return []


@dp.message(Command("start"))
async def cmd_start(message: types.Message):
    text = (
        "Assalomu alaykum! BILIM AI — bilim olishning yangi avlodi.\n\n"
        "Bu bot orqali:\n"
        "• BILIM AI Ustoz bilan darslarni o‘rganish\n"
        "• Adaptiv testlar topshirish\n"
        "• Bilim xaritasini kuzatish\n"
        "mumkin. Quyidagi tugma orqali Mini App ni oching."
    )
    await message.answer(text, reply_markup=webapp_keyboard("BILIM AI ni ochish"))


@dp.message(Command("help"))
async def cmd_help(message: types.Message):
    await message.answer(
        "Mavjud buyruqlar:\n"
        "/start — Boshlash\n"
        "/profile — Shaxsiy profil\n"
        "/subjects — Fanlar ro‘yxati\n"
        "/tutor — AI Ustozni ochish\n"
        "/test — Test markazi\n"
        "/results — Test natijalari\n"
        "/progress — Bilim xaritasi\n"
        "/daily — Kunlik vazifalar\n"
        "/subscribe — Tarif rejalari\n"
        "/settings — Sozlamalar"
    )


@dp.message(Command("subjects"))
async def cmd_subjects(message: types.Message):
    subjects = await fetch_catalog_subjects()
    if not subjects:
        await message.answer("Fanlar ro‘yxatini yuklab bo‘lmadi. Mini App orqali ko‘ring.", reply_markup=webapp_keyboard("Fanlarni ochish", "/subjects?tg=1"))
        return
    lines = ["BILIM AI — Asosiy fanlar:"]
    for s in subjects:
        lines.append(f"• {s.get('nameUz')} ({s.get('topicCount', 0)} mavzu)")
    await message.answer("\n".join(lines), reply_markup=webapp_keyboard("Fanlarga o‘tish", "/subjects?tg=1"))


@dp.message(Command("tutor"))
async def cmd_tutor(message: types.Message):
    await message.answer("BILIM AI Ustoz bilan bosqichma-bosqich o‘rganishni boshlang:", reply_markup=webapp_keyboard("AI Ustozni ochish", "/tutor?tg=1"))


@dp.message(Command("test"))
async def cmd_test(message: types.Message):
    await message.answer("Test markazida bilimingizni sinab ko‘ring:", reply_markup=webapp_keyboard("Testni boshlash", "/tests?tg=1"))


@dp.message(Command("results"))
async def cmd_results(message: types.Message):
    await message.answer("So‘nggi test natijalaringiz Mini App da:", reply_markup=webapp_keyboard("Natijalar", "/tests?tg=1"))


@dp.message(Command("progress"))
async def cmd_progress(message: types.Message):
    await message.answer("Shaxsiy bilim xaritasi va o‘zlashtirish ko‘rsatkichlari:", reply_markup=webapp_keyboard("Bilim xaritasi", "/knowledge-map?tg=1"))


@dp.message(Command("daily"))
async def cmd_daily(message: types.Message):
    await message.answer("Bugungi o‘quv reja va vazifalaringiz:", reply_markup=webapp_keyboard("Kunlik reja", "/learning-plan?tg=1"))


@dp.message(Command("subscribe"))
async def cmd_subscribe(message: types.Message):
    await message.answer("Tariflar: Bepul (0 UZS) · Pro (29,000 UZS/oy) · Premium (59,000 UZS/oy).", reply_markup=webapp_keyboard("Tariflarni ko‘rish", "/subscription?tg=1"))


@dp.message(Command("profile"))
@dp.message(Command("settings"))
async def cmd_profile(message: types.Message):
    await message.answer("Profil, ota-ona ulash va til sozlamalari:", reply_markup=webapp_keyboard("Profilni ochish", "/profile?tg=1"))


async def main():
    if not BOT_TOKEN:
        raise RuntimeError("TELEGRAM_BOT_TOKEN environment variable is required to start the bot.")
    bot = Bot(token=BOT_TOKEN)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
