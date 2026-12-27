import 'dotenv/config';
import { eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import {
  grades,
  subjects,
  topics,
  lessons,
  learningObjectives,
  questions,
  questionOptions,
  achievements,
  subscriptionPlans,
  platformSettings,
} from './schema.ts';

async function upsertGrade(number: number, labelUz: string, labelRu: string, labelEn: string) {
  await db
    .insert(grades)
    .values({ number, labelUz, labelRu, labelEn })
    .onConflictDoNothing({ target: grades.number });
  const rows = await db.select().from(grades).where(eq(grades.number, number)).limit(1);
  return rows[0];
}

async function upsertSubject(data: {
  slug: string;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  descriptionUz: string;
  descriptionRu: string;
  descriptionEn: string;
  category: string;
  sortOrder: number;
}) {
  await db.insert(subjects).values(data).onConflictDoNothing({ target: subjects.slug });
  const rows = await db.select().from(subjects).where(eq(subjects.slug, data.slug)).limit(1);
  return rows[0];
}

async function ensureTopicWithContent(params: {
  gradeId: string;
  subjectId: string;
  slug: string;
  titleUz: string;
  titleRu: string;
  titleEn: string;
  descriptionUz: string;
  descriptionRu: string;
  difficulty: string;
  sortOrder: number;
  objectives: Array<{ uz: string; ru: string }>;
  lesson: {
    titleUz: string;
    titleRu: string;
    contentUz: string;
    contentRu: string;
    examples: Array<{ title: string; body: string }>;
    practice: Array<{ prompt: string; hint: string }>;
    durationMinutes: number;
  };
  questions: Array<{
    type: 'single' | 'multiple' | 'boolean' | 'short';
    promptUz: string;
    promptRu: string;
    explanationUz: string;
    explanationRu: string;
    difficulty: string;
    correctAnswerText?: string;
    options?: Array<{ uz: string; ru: string; isCorrect: boolean }>;
  }>;
}) {
  const existing = await db
    .select()
    .from(topics)
    .where(
      and(
        eq(topics.gradeId, params.gradeId),
        eq(topics.subjectId, params.subjectId),
        eq(topics.slug, params.slug),
      ),
    )
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const inserted = await db
    .insert(topics)
    .values({
      gradeId: params.gradeId,
      subjectId: params.subjectId,
      slug: params.slug,
      titleUz: params.titleUz,
      titleRu: params.titleRu,
      titleEn: params.titleEn,
      descriptionUz: params.descriptionUz,
      descriptionRu: params.descriptionRu,
      difficulty: params.difficulty,
      isCurriculumVerified: false,
      sourceNote: "Boshlang'ich namunaviy kontent — administrator tasdiqlashi kutilmoqda",
      sortOrder: params.sortOrder,
    })
    .returning();
  const topic = inserted[0];

  for (let i = 0; i < params.objectives.length; i++) {
    await db.insert(learningObjectives).values({
      topicId: topic.id,
      textUz: params.objectives[i].uz,
      textRu: params.objectives[i].ru,
      sortOrder: i,
    });
  }

  await db.insert(lessons).values({
    topicId: topic.id,
    titleUz: params.lesson.titleUz,
    titleRu: params.lesson.titleRu,
    contentUz: params.lesson.contentUz,
    contentRu: params.lesson.contentRu,
    examplesJson: params.lesson.examples,
    practiceJson: params.lesson.practice,
    durationMinutes: params.lesson.durationMinutes,
    isPublished: true,
  });

  for (const q of params.questions) {
    const qRows = await db
      .insert(questions)
      .values({
        gradeId: params.gradeId,
        subjectId: params.subjectId,
        topicId: topic.id,
        questionType: q.type,
        promptUz: q.promptUz,
        promptRu: q.promptRu,
        explanationUz: q.explanationUz,
        explanationRu: q.explanationRu,
        correctAnswerText: q.correctAnswerText ?? null,
        difficulty: q.difficulty,
        isVerified: true,
      })
      .returning();
    const createdQ = qRows[0];
    if (q.options && q.options.length > 0) {
      for (let i = 0; i < q.options.length; i++) {
        await db.insert(questionOptions).values({
          questionId: createdQ.id,
          labelUz: q.options[i].uz,
          labelRu: q.options[i].ru,
          isCorrect: q.options[i].isCorrect,
          sortOrder: i,
        });
      }
    }
  }

  return topic;
}

export async function runSeed() {
  console.log('Seeding BILIM AI database...');

  // Grades 5-11
  const gradeMap = new Map<number, string>();
  for (let n = 5; n <= 11; n++) {
    const g = await upsertGrade(n, `${n}-sinf`, `${n} класс`, `Grade ${n}`);
    gradeMap.set(n, g.id);
  }

  // 9 Core Subjects
  const subjectDefs = [
    {
      slug: 'matematika',
      nameUz: 'Matematika',
      nameRu: 'Математика',
      nameEn: 'Mathematics',
      descriptionUz: 'Algebra, geometriya, tenglamalar va mantiqiy masalalarni chuqur o‘rganish.',
      descriptionRu: 'Глубокое изучение алгебры, геометрии, уравнений и логических задач.',
      descriptionEn: 'Algebra, geometry, equations, and structured problem solving.',
      category: 'stem',
      sortOrder: 1,
    },
    {
      slug: 'informatika',
      nameUz: 'Informatika',
      nameRu: 'Информатика',
      nameEn: 'Computer Science',
      descriptionUz: 'Algoritmlar, dasturlash asoslari, sanoq sistemalari va ma’lumotlar tuzilmalari.',
      descriptionRu: 'Алгоритмы, основы программирования, системы счисления и структуры данных.',
      descriptionEn: 'Algorithms, programming fundamentals, number systems, and data.',
      category: 'stem',
      sortOrder: 2,
    },
    {
      slug: 'ona-tili',
      nameUz: 'Ona tili',
      nameRu: 'Родной язык',
      nameEn: 'Native Language',
      descriptionUz: 'Grammatika, imlo qoidalari, so‘z turkumlari va tahlil ko‘nikmalari.',
      descriptionRu: 'Грамматика, орфография, части речи и навыки анализа текста.',
      descriptionEn: 'Grammar, spelling, syntax, and academic writing skills.',
      category: 'language',
      sortOrder: 3,
    },
    {
      slug: 'ingliz-tili',
      nameUz: 'Ingliz tili',
      nameRu: 'Английский язык',
      nameEn: 'English',
      descriptionUz: 'Zamonlar, so‘z boyligi, o‘qib tushunish va imtihon mashqlari.',
      descriptionRu: 'Времена, лексика, чтение с пониманием и подготовка к экзаменам.',
      descriptionEn: 'Tenses, vocabulary, reading comprehension, and exam readiness.',
      category: 'language',
      sortOrder: 4,
    },
    {
      slug: 'fizika',
      nameUz: 'Fizika',
      nameRu: 'Физика',
      nameEn: 'Physics',
      descriptionUz: 'Mexanika, elektr, optika va termodinamika qonuniyatlari.',
      descriptionRu: 'Законы механики, электричества, оптики и термодинамики.',
      descriptionEn: 'Mechanics, electricity, optics, and thermodynamics.',
      category: 'stem',
      sortOrder: 5,
    },
    {
      slug: 'kimyo',
      nameUz: 'Kimyo',
      nameRu: 'Химия',
      nameEn: 'Chemistry',
      descriptionUz: 'Atom tuzilishi, davriy jadval, reaksiyalar va eritmalar.',
      descriptionRu: 'Строение атома, периодическая система, реакции и растворы.',
      descriptionEn: 'Atomic structure, periodic trends, reactions, and stoichiometry.',
      category: 'stem',
      sortOrder: 6,
    },
    {
      slug: 'biologiya',
      nameUz: 'Biologiya',
      nameRu: 'Биология',
      nameEn: 'Biology',
      descriptionUz: 'Hujayra, tirik organizmlar, odam anatomiyasi va genetika.',
      descriptionRu: 'Клетка, живые организмы, анатомия человека и генетика.',
      descriptionEn: 'Cells, living organisms, human anatomy, and genetics.',
      category: 'stem',
      sortOrder: 7,
    },
    {
      slug: 'tarix',
      nameUz: 'Tarix',
      nameRu: 'История',
      nameEn: 'History',
      descriptionUz: 'O‘zbekiston va jahon tarixining muhim davrlari hamda saboqlari.',
      descriptionRu: 'Ключевые периоды истории Узбекистана и мировой истории.',
      descriptionEn: 'Key eras and turning points of Uzbekistan and world history.',
      category: 'humanities',
      sortOrder: 8,
    },
    {
      slug: 'geografiya',
      nameUz: 'Geografiya',
      nameRu: 'География',
      nameEn: 'Geography',
      descriptionUz: 'Materiklar, iqlim, xarita bilan ishlash va iqtisodiy geografiya.',
      descriptionRu: 'Материки, климат, работа с картой и экономическая география.',
      descriptionEn: 'Continents, climate, cartography, and economic geography.',
      category: 'humanities',
      sortOrder: 9,
    },
  ];

  const subjectMap = new Map<string, string>();
  for (const s of subjectDefs) {
    const row = await upsertSubject(s);
    subjectMap.set(s.slug, row.id);
  }

  // Subscription plans (Free, Pro 29,000 UZS, Premium 59,000 UZS)
  const plans = [
    {
      slug: 'free',
      nameUz: 'Bepul',
      nameRu: 'Бесплатный',
      priceUzsMonthly: 0,
      aiQuotaPerDay: 5,
      testQuotaPerDay: 2,
      featuresJson: [
        'Kuniga 5 ta AI ustoz savoli',
        'Kuniga 2 ta test urinishi',
        'Asosiy bilim xaritasi',
        'Darslar va konspektlar',
      ],
      isActive: true,
    },
    {
      slug: 'pro',
      nameUz: 'Pro',
      nameRu: 'Pro',
      priceUzsMonthly: 29000,
      aiQuotaPerDay: 40,
      testQuotaPerDay: 20,
      featuresJson: [
        'Kuniga 40 ta AI ustoz savoli',
        'Kengaytirilgan test tahlili',
        'Shaxsiy o‘quv reja',
        'Batafsil yechim tushuntirishlari',
      ],
      isActive: true,
    },
    {
      slug: 'premium',
      nameUz: 'Premium',
      nameRu: 'Premium',
      priceUzsMonthly: 59000,
      aiQuotaPerDay: 100,
      testQuotaPerDay: 100,
      featuresJson: [
        'Kuniga 100 ta AI ustoz savoli',
        'Chuqur bilim tahlili va prognoz',
        'Imtihonga tayyorgarlik rejimi',
        'Ustuvor AI javob tezligi',
      ],
      isActive: true,
    },
  ];

  for (const p of plans) {
    await db
      .insert(subscriptionPlans)
      .values(p)
      .onConflictDoNothing({ target: subscriptionPlans.slug });
  }

  // Achievements
  const achList = [
    {
      slug: 'first_test',
      titleUz: 'Ilk qadam',
      titleRu: 'Первый шаг',
      descriptionUz: 'Birinchi testni muvaffaqiyatli yakunlang.',
      descriptionRu: 'Успешно завершите свой первый тест.',
      xpReward: 40,
      ruleKey: 'tests_completed',
      threshold: 1,
    },
    {
      slug: 'test_5',
      titleUz: 'Qat’iyatli sinovchi',
      titleRu: 'Настойчивый практик',
      descriptionUz: '5 ta testni yakunlang.',
      descriptionRu: 'Завершите 5 тестов.',
      xpReward: 100,
      ruleKey: 'tests_completed',
      threshold: 5,
    },
    {
      slug: 'tutor_5',
      titleUz: 'Qiziquvchan o‘quvchi',
      titleRu: 'Любознательный ученик',
      descriptionUz: 'BILIM AI Ustozga 5 ta savol bering.',
      descriptionRu: 'Задайте 5 вопросов AI-наставнику.',
      xpReward: 60,
      ruleKey: 'tutor_messages',
      threshold: 5,
    },
    {
      slug: 'streak_3',
      titleUz: '3 kunlik davomiylik',
      titleRu: 'Серия 3 дня',
      descriptionUz: 'Ketma-ket 3 kun mashg‘ulot qiling.',
      descriptionRu: 'Занимайтесь 3 дня подряд.',
      xpReward: 75,
      ruleKey: 'streak_days',
      threshold: 3,
    },
    {
      slug: 'xp_250',
      titleUz: 'Faol izlanuvchi',
      titleRu: 'Активный исследователь',
      descriptionUz: '250 XP to‘plang.',
      descriptionRu: 'Наберите 250 XP.',
      xpReward: 80,
      ruleKey: 'xp_total',
      threshold: 250,
    },
    {
      slug: 'mastery_80',
      titleUz: 'Mavzu ustasi',
      titleRu: 'Мастер темы',
      descriptionUz: 'Istalgan mavzuda 80%+ o‘zlashtirishga erishing.',
      descriptionRu: 'Достигните уровня освоения 80%+ по любой теме.',
      xpReward: 120,
      ruleKey: 'mastery_strong',
      threshold: 1,
    },
  ];

  for (const a of achList) {
    await db.insert(achievements).values(a).onConflictDoNothing({ target: achievements.slug });
  }

  // Platform settings
  const defaultSettings = [
    {
      key: 'ai_config',
      valueJson: {
        defaultModel: 'gemini-helium',
        maxPromptChars: 3000,
        streamingEnabled: true,
        safetyMode: 'strict_minor_education',
      },
    },
    {
      key: 'mastery_config',
      valueJson: {
        recentWeight: 0.6,
        cumulativeWeight: 0.4,
        strongThreshold: 80,
        developingThreshold: 60,
        beginnerThreshold: 40,
      },
    },
  ];

  for (const setting of defaultSettings) {
    await db
      .insert(platformSettings)
      .values(setting)
      .onConflictDoNothing({ target: platformSettings.key });
  }

  // Rich initial topics, lessons, and verified question bank (grades 5-11 sample)
  const g5 = gradeMap.get(5)!;
  const g6 = gradeMap.get(6)!;
  const g7 = gradeMap.get(7)!;
  const g8 = gradeMap.get(8)!;
  const g9 = gradeMap.get(9)!;
  const g10 = gradeMap.get(10)!;
  const g11 = gradeMap.get(11)!;

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('matematika')!,
    slug: 'kvadrat-tenglamalar',
    titleUz: 'Kvadrat tenglamalar',
    titleRu: 'Квадратные уравнения',
    titleEn: 'Quadratic Equations',
    descriptionUz: 'Diskriminant formulasi va Viet teoremasi yordamida kvadrat tenglamalarni yechish.',
    descriptionRu: 'Решение квадратных уравнений с помощью дискриминанта и теоремы Виета.',
    difficulty: 'intermediate',
    sortOrder: 1,
    objectives: [
      { uz: 'Kvadrat tenglamaning koeffitsiyentlari (a, b, c) ni aniqlash', ru: 'Определять коэффициенты (a, b, c) квадратного уравнения' },
      { uz: 'Diskriminant formulasidan foydalanib ildizlar sonini topish', ru: 'Находить число корней через дискриминант' },
      { uz: 'Viet teoremasi orqali ildizlarni tez tekshirish', ru: 'Быстро проверять корни по теореме Виета' },
    ],
    lesson: {
      titleUz: 'Kvadrat tenglamalar va diskriminant usuli',
      titleRu: 'Квадратные уравнения и метод дискриминанта',
      contentUz: `Kvadrat tenglama — bu $ax^2 + bx + c = 0$ ko‘rinishidagi tenglama bo‘lib, bu yerda $a \\neq 0$.

### Asosiy formula: Diskriminant
$$D = b^2 - 4ac$$

- Agar **$D > 0$** bo‘lsa, tenglamaning **2 ta** haqiqiy ildizi bor: $x_{1,2} = \\frac{-b \\pm \\sqrt{D}}{2a}$.
- Agar **$D = 0$** bo‘lsa, tenglamaning **1 ta** (takroriy) ildizi bor: $x = \\frac{-b}{2a}$.
- Agar **$D < 0$** bo‘lsa, haqiqiy ildizlar **mavjud emas**.

### Viet teoremasi ($a = 1$ bo‘lganda)
$$x_1 + x_2 = -b, \\quad x_1 \\cdot x_2 = c$$`,
      contentRu: `Квадратное уравнение имеет вид $ax^2 + bx + c = 0$, где $a \\neq 0$.

### Главная формула: Дискриминант
$$D = b^2 - 4ac$$

- Если **$D > 0$**, уравнение имеет **2** действительных корня: $x_{1,2} = \\frac{-b \\pm \\sqrt{D}}{2a}$.
- Если **$D = 0$**, уравнение имеет **1** корень: $x = \\frac{-b}{2a}$.
- Если **$D < 0$**, действительных корней **нет**.

### Теорема Виета (при $a = 1$)
$$x_1 + x_2 = -b, \\quad x_1 \\cdot x_2 = c$$`,
      examples: [
        { title: '1-misol: x² - 5x + 6 = 0', body: 'D = (-5)² - 4·1·6 = 25 - 24 = 1. Ildizlar: x₁ = (5 - 1)/2 = 2 va x₂ = (5 + 1)/2 = 3.' },
        { title: '2-misol: x² - 6x + 9 = 0', body: 'D = 36 - 36 = 0. Bitta ildiz: x = 6/2 = 3.' },
      ],
      practice: [
        { prompt: 'x² - 7x + 12 = 0 tenglamaning ildizlarini toping.', hint: 'Viet teoremasi: yig‘indisi 7, ko‘paytmasi 12 bo‘lgan sonlar.' },
        { prompt: '2x² + 3x + 5 = 0 tenglamaning nechta haqiqiy ildizi bor?', hint: 'Diskriminant ishorasini tekshiring.' },
      ],
      durationMinutes: 18,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'x² - 5x + 6 = 0 tenglamaning ildizlari qaysilar?',
        promptRu: 'Каковы корни уравнения x² - 5x + 6 = 0?',
        explanationUz: 'D = 25 - 24 = 1, shuning uchun x₁ = 2 va x₂ = 3. Tekshirish: 2+3=5, 2·3=6.',
        explanationRu: 'D = 25 - 24 = 1, поэтому x₁ = 2 и x₂ = 3. Проверка: 2+3=5, 2·3=6.',
        difficulty: 'beginner',
        options: [
          { uz: '2 va 3', ru: '2 и 3', isCorrect: true },
          { uz: '-2 va -3', ru: '-2 и -3', isCorrect: false },
          { uz: '1 va 6', ru: '1 и 6', isCorrect: false },
          { uz: '3 va 4', ru: '3 и 4', isCorrect: false },
        ],
      },
      {
        type: 'single',
        promptUz: 'x² + 4x + 4 = 0 tenglamada diskriminant nechaga teng?',
        promptRu: 'Чему равен дискриминант уравнения x² + 4x + 4 = 0?',
        explanationUz: 'D = b² - 4ac = 4² - 4·1·4 = 16 - 16 = 0.',
        explanationRu: 'D = b² - 4ac = 16 - 16 = 0.',
        difficulty: 'beginner',
        options: [
          { uz: '0', ru: '0', isCorrect: true },
          { uz: '4', ru: '4', isCorrect: false },
          { uz: '16', ru: '16', isCorrect: false },
          { uz: '-8', ru: '-8', isCorrect: false },
        ],
      },
      {
        type: 'boolean',
        promptUz: 'Agar diskriminant D < 0 bo‘lsa, kvadrat tenglamaning ikkita haqiqiy ildizi bo‘ladi.',
        promptRu: 'Если дискриминант D < 0, квадратное уравнение имеет два действительных корня.',
        explanationUz: 'Noto‘g‘ri. D < 0 bo‘lganda manfiy sondan haqiqiy kvadrat ildiz chiqarib bo‘lmaydi, demak haqiqiy ildizlar yo‘q.',
        explanationRu: 'Неверно. При D < 0 действительных корней нет.',
        difficulty: 'beginner',
        options: [
          { uz: 'To‘g‘ri', ru: 'Верно', isCorrect: false },
          { uz: 'Noto‘g‘ri', ru: 'Неверно', isCorrect: true },
        ],
      },
      {
        type: 'multiple',
        promptUz: 'Qaysi tenglamalar keltirilgan kvadrat tenglama (a = 1) hisoblanadi?',
        promptRu: 'Какие уравнения являются приведёнными квадратными (a = 1)?',
        explanationUz: 'Keltirilgan kvadrat tenglamada x² ning koeffitsiyenti a = 1 ga teng bo‘ladi.',
        explanationRu: 'В приведённом квадратном уравнении коэффициент при x² равен 1.',
        difficulty: 'intermediate',
        options: [
          { uz: 'x² - 3x + 2 = 0', ru: 'x² - 3x + 2 = 0', isCorrect: true },
          { uz: '2x² + 5x - 1 = 0', ru: '2x² + 5x - 1 = 0', isCorrect: false },
          { uz: 'x² + 7x = 0', ru: 'x² + 7x = 0', isCorrect: true },
          { uz: '3x² - 9 = 0', ru: '3x² - 9 = 0', isCorrect: false },
        ],
      },
      {
        type: 'short',
        promptUz: 'x² - 9x + 14 = 0 tenglama ildizlarining yig‘indisi nechaga teng?',
        promptRu: 'Чему равна сумма корней уравнения x² - 9x + 14 = 0?',
        explanationUz: 'Viet teoremasiga ko‘ra x₁ + x₂ = -b = -(-9) = 9.',
        explanationRu: 'По теореме Виета x₁ + x₂ = -b = 9.',
        difficulty: 'intermediate',
        correctAnswerText: '9',
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('matematika')!,
    slug: 'pifagor-teoremasi',
    titleUz: 'Pifagor teoremasi',
    titleRu: 'Теорема Пифагора',
    titleEn: 'Pythagorean Theorem',
    descriptionUz: 'To‘g‘ri burchakli uchburchak tomonlari orasidagi asosiy munosabat.',
    descriptionRu: 'Основное соотношение между сторонами прямоугольного треугольника.',
    difficulty: 'beginner',
    sortOrder: 2,
    objectives: [
      { uz: 'Katet va gipotenuzani farqlash', ru: 'Различать катеты и гипотенузу' },
      { uz: 'Noma’lum tomon uzunligini hisoblash', ru: 'Вычислять неизвестную сторону' },
    ],
    lesson: {
      titleUz: 'Pifagor teoremasi va amaliy masalalar',
      titleRu: 'Теорема Пифагора и практические задачи',
      contentUz: `To‘g‘ri burchakli uchburchakda gipotenuzaning kvadrati katetlar kvadratlarining yig‘indisiga teng:

$$a^2 + b^2 = c^2$$

bu yerda $a$ va $b$ — katetlar, $c$ — gipotenuza (to‘g‘ri burchak qarshisidagi eng uzun tomon).

Mashhur Pifagor uchliklari: **(3, 4, 5)**, **(5, 12, 13)**, **(6, 8, 10)**.`,
      contentRu: `В прямоугольном треугольнике квадрат гипотенузы равен сумме квадратов катетов:

$$a^2 + b^2 = c^2$$

где $a$ и $b$ — катеты, $c$ — гипотенуза.`,
      examples: [
        { title: 'Misolda gipotenuza', body: 'Katetlari 6 sm va 8 sm bo‘lsa: c = √(6² + 8²) = √(36 + 64) = √100 = 10 sm.' },
      ],
      practice: [
        { prompt: 'Gipotenuza 13 sm, bir katet 5 sm. Ikkinchi katetni toping.', hint: 'b² = c² - a²' },
      ],
      durationMinutes: 15,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'Katetlari 3 sm va 4 sm bo‘lgan to‘g‘ri burchakli uchburchakning gipotenuzasini toping.',
        promptRu: 'Найдите гипотенузу прямоугольного треугольника с катетами 3 см и 4 см.',
        explanationUz: 'c = √(3² + 4²) = √(9 + 16) = √25 = 5 sm.',
        explanationRu: 'c = √(9 + 16) = 5 см.',
        difficulty: 'beginner',
        options: [
          { uz: '5 sm', ru: '5 см', isCorrect: true },
          { uz: '7 sm', ru: '7 см', isCorrect: false },
          { uz: '6 sm', ru: '6 см', isCorrect: false },
          { uz: '12 sm', ru: '12 см', isCorrect: false },
        ],
      },
      {
        type: 'short',
        promptUz: 'Katetlari 5 va 12 ga teng bo‘lsa, gipotenuza uzunligi nechaga teng?',
        promptRu: 'Если катеты равны 5 и 12, чему равна гипотенуза?',
        explanationUz: '5² + 12² = 25 + 144 = 169 = 13².',
        explanationRu: '5² + 12² = 169 = 13².',
        difficulty: 'beginner',
        correctAnswerText: '13',
      },
      {
        type: 'boolean',
        promptUz: 'To‘g‘ri burchakli uchburchakda gipotenuza har doim katetlardan qisqa bo‘ladi.',
        promptRu: 'В прямоугольном треугольнике гипотенуза всегда короче катетов.',
        explanationUz: 'Noto‘g‘ri. Gipotenuzaning kvadrati katetlar kvadratlari yig‘indisiga teng, demak u eng uzun tomondir.',
        explanationRu: 'Неверно. Гипотенуза — самая длинная сторона.',
        difficulty: 'beginner',
        options: [
          { uz: 'To‘g‘ri', ru: 'Верно', isCorrect: false },
          { uz: 'Noto‘g‘ri', ru: 'Неверно', isCorrect: true },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('informatika')!,
    slug: 'sanoq-sistemalari',
    titleUz: 'Sanoq sistemalari',
    titleRu: 'Системы счисления',
    titleEn: 'Number Systems',
    descriptionUz: 'Ikkilik, sakkizlik, o‘nlik va o‘n oltilik sanoq sistemalari orasida o‘tish.',
    descriptionRu: 'Перевод между двоичной, восьмеричной, десятичной и шестнадцатеричной системами.',
    difficulty: 'intermediate',
    sortOrder: 1,
    objectives: [
      { uz: 'O‘nlik sonni ikkilik ko‘rinishga o‘tkazish', ru: 'Переводить числа из десятичной в двоичную систему' },
      { uz: 'Ikkilik sonni o‘nlik ko‘rinishga o‘tkazish', ru: 'Переводить числа из двоичной в десятичную систему' },
    ],
    lesson: {
      titleUz: 'Ikkilik va o‘nlik sanoq sistemalari',
      titleRu: 'Двоичная и десятичная системы счисления',
      contentUz: `Kompyuter barcha ma’lumotlarni **0** va **1** raqamlari yordamida — ya’ni **ikkilik (binary)** sanoq sistemasida saqlaydi.

### Ikkilikdan o‘nlikka o‘tish
Har bir raqamni $2^k$ darajaga ko‘paytirib qo‘shamiz:
$$(1011)_2 = 1\\cdot 2^3 + 0\\cdot 2^2 + 1\\cdot 2^1 + 1\\cdot 2^0 = 8 + 0 + 2 + 1 = 11_{10}$$`,
      contentRu: `Компьютер хранит данные в **двоичной системе** с помощью цифр **0** и **1**.

### Перевод из двоичной в десятичную
$$(1011)_2 = 1\\cdot 2^3 + 0\\cdot 2^2 + 1\\cdot 2^1 + 1\\cdot 2^0 = 11_{10}$$`,
      examples: [
        { title: '10 ni ikkilikka o‘tkazish', body: '10 ÷ 2 = 5 (0), 5 ÷ 2 = 2 (1), 2 ÷ 2 = 1 (0), 1 ÷ 2 = 0 (1). Pastdan yuqoriga: 1010.' },
      ],
      practice: [
        { prompt: '(1101)₂ sonini o‘nlik sanoq sistemasiga o‘tkazing.', hint: '8 + 4 + 0 + 1' },
      ],
      durationMinutes: 14,
    },
    questions: [
      {
        type: 'single',
        promptUz: '(1010)₂ ikkilik soni o‘nlik sanoq sistemasida nechaga teng?',
        promptRu: 'Чему равно двоичное число (1010)₂ в десятичной системе?',
        explanationUz: '1·8 + 0·4 + 1·2 + 0·1 = 10.',
        explanationRu: '1·8 + 0·4 + 1·2 + 0·1 = 10.',
        difficulty: 'beginner',
        options: [
          { uz: '10', ru: '10', isCorrect: true },
          { uz: '12', ru: '12', isCorrect: false },
          { uz: '8', ru: '8', isCorrect: false },
          { uz: '6', ru: '6', isCorrect: false },
        ],
      },
      {
        type: 'short',
        promptUz: '15 soni ikkilik sanoq sistemasida qanday yoziladi?',
        promptRu: 'Как записывается число 15 в двоичной системе?',
        explanationUz: '15 = 8 + 4 + 2 + 1, ya’ni 1111.',
        explanationRu: '15 = 8 + 4 + 2 + 1 = 1111.',
        difficulty: 'beginner',
        correctAnswerText: '1111',
      },
      {
        type: 'boolean',
        promptUz: 'O‘n oltilik sanoq sistemasida 10 soni "A" harfi bilan belgilanadi.',
        promptRu: 'В шестнадцатеричной системе число 10 обозначается буквой "A".',
        explanationUz: 'To‘g‘ri! A=10, B=11, C=12, D=13, E=14, F=15.',
        explanationRu: 'Верно! A=10, B=11, C=12, D=13, E=14, F=15.',
        difficulty: 'beginner',
        options: [
          { uz: 'To‘g‘ri', ru: 'Верно', isCorrect: true },
          { uz: 'Noto‘g‘ri', ru: 'Неверно', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('fizika')!,
    slug: 'om-qonuni',
    titleUz: 'Zanjir qismi uchun Om qonuni',
    titleRu: 'Закон Ома для участка цепи',
    titleEn: "Ohm's Law",
    descriptionUz: 'Tok kuchi, kuchlanish va elektr qarshilik orasidagi bog‘liqlik.',
    descriptionRu: 'Связь между силой тока, напряжением и электрическим сопротивлением.',
    difficulty: 'intermediate',
    sortOrder: 1,
    objectives: [
      { uz: 'I = U / R formulasini qo‘llash', ru: 'Применять формулу I = U / R' },
      { uz: 'Birliklarni (Amper, Volt, Om) to‘g‘ri ishlatish', ru: 'Правильно использовать единицы (А, В, Ом)' },
    ],
    lesson: {
      titleUz: 'Om qonuni va elektr zanjirlari',
      titleRu: 'Закон Ома и электрические цепи',
      contentUz: `Zanjir qismidagi tok kuchi ($I$) kuchlanishga ($U$) to‘g‘ri proporsional, qarshilikka ($R$) esa teskari proporsional:

$$I = \\frac{U}{R}$$

- **$I$** — tok kuchi, birligi **Amper (A)**
- **$U$** — kuchlanish, birligi **Volt (V)**
- **$R$** — qarshilik, birligi **Om (Ω)**`,
      contentRu: `Сила тока на участке цепи прямо пропорциональна напряжению и обратно пропорциональна сопротивлению:

$$I = \\frac{U}{R}$$`,
      examples: [
        { title: 'Tok kuchini topish', body: 'U = 12 V, R = 4 Ω bo‘lsa: I = 12 / 4 = 3 A.' },
      ],
      practice: [
        { prompt: 'Qarshiligi 10 Ω bo‘lgan rezistordan 2 A tok o‘tmoqda. Kuchlanishni toping.', hint: 'U = I · R' },
      ],
      durationMinutes: 16,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'Kuchlanish 24 V va qarshilik 6 Ω bo‘lsa, tok kuchi nechaga teng?',
        promptRu: 'При напряжении 24 В и сопротивлении 6 Ом чему равна сила тока?',
        explanationUz: 'I = U / R = 24 / 6 = 4 A.',
        explanationRu: 'I = U / R = 24 / 6 = 4 А.',
        difficulty: 'beginner',
        options: [
          { uz: '4 A', ru: '4 А', isCorrect: true },
          { uz: '3 A', ru: '3 А', isCorrect: false },
          { uz: '18 A', ru: '18 А', isCorrect: false },
          { uz: '144 A', ru: '144 А', isCorrect: false },
        ],
      },
      {
        type: 'short',
        promptUz: 'Elektr qarshilik birligi nima deb ataladi? (qisqa so‘z)',
        promptRu: 'Как называется единица электрического сопротивления?',
        explanationUz: 'Elektr qarshilik birligi — Om (Ω).',
        explanationRu: 'Единица сопротивления — Ом.',
        difficulty: 'beginner',
        correctAnswerText: 'Om',
      },
      {
        type: 'boolean',
        promptUz: 'Kuchlanish o‘zgarmas bo‘lsa, qarshilik ortishi bilan tok kuchi kamayadi.',
        promptRu: 'При постоянном напряжении с ростом сопротивления сила тока уменьшается.',
        explanationUz: 'To‘g‘ri, chunki I va R teskari proporsional.',
        explanationRu: 'Верно, I и R обратно пропорциональны.',
        difficulty: 'beginner',
        options: [
          { uz: 'To‘g‘ri', ru: 'Верно', isCorrect: true },
          { uz: 'Noto‘g‘ri', ru: 'Неверно', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('ingliz-tili')!,
    slug: 'present-perfect-tense',
    titleUz: 'Present Perfect zamoni',
    titleRu: 'Время Present Perfect',
    titleEn: 'Present Perfect Tense',
    descriptionUz: 'Have/Has + V3 tuzilishi va hozirgi zamon bilan bog‘liq natijalar.',
    descriptionRu: 'Конструкция have/has + V3 и связь действия с настоящим.',
    difficulty: 'intermediate',
    sortOrder: 1,
    objectives: [
      { uz: 'have va has yordamchi fe’llarini to‘g‘ri tanlash', ru: 'Правильно выбирать have и has' },
      { uz: 'already, yet, just, ever, never so‘zlarini qo‘llash', ru: 'Использовать маркеры already, yet, just, ever, never' },
    ],
    lesson: {
      titleUz: 'Present Perfect qoidalari va misollar',
      titleRu: 'Правила Present Perfect и примеры',
      contentUz: `**Present Perfect** o‘tmishda sodir bo‘lgan, lekin natijasi hozir ko‘rinib turgan yoki tajriba bildiruvchi harakatlar uchun ishlatiladi.

Formula: **Subject + have / has + V3 (past participle)**
- *I / You / We / They* → **have**
- *He / She / It* → **has**

Kalit so‘zlar: **just**, **already**, **yet**, **ever**, **never**, **since**, **for**.`,
      contentRu: `**Present Perfect** используется для действий, результат которых важен в настоящем.

Формула: **Subject + have / has + V3**`,
      examples: [
        { title: 'Affirmative', body: 'She has already finished her homework.' },
        { title: 'Negative', body: 'I have not visited Samarkand yet.' },
      ],
      practice: [
        { prompt: 'Bo‘sh joyni to‘ldiring: "They ___ (live) in Tashkent since 2020."', hint: 'They + have + V3' },
      ],
      durationMinutes: 12,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'To‘g‘ri variantni tanlang: "Aziza ___ already finished the project."',
        promptRu: 'Выберите правильный вариант: "Aziza ___ already finished the project."',
        explanationUz: 'Aziza (she) uchinchi shaxs birlik bo‘lgani uchun "has" ishlatiladi.',
        explanationRu: 'Для третьего лица единственного числа используется "has".',
        difficulty: 'beginner',
        options: [
          { uz: 'has', ru: 'has', isCorrect: true },
          { uz: 'have', ru: 'have', isCorrect: false },
          { uz: 'is', ru: 'is', isCorrect: false },
          { uz: 'did', ru: 'did', isCorrect: false },
        ],
      },
      {
        type: 'single',
        promptUz: 'Qaysi gap Present Perfect zamonida yozilgan?',
        promptRu: 'Какое предложение написано в Present Perfect?',
        explanationUz: 'have + V3 (read/seen) — Present Perfect tuzilishi.',
        explanationRu: 'have + V3 — структура Present Perfect.',
        difficulty: 'beginner',
        options: [
          { uz: 'We have seen this film twice.', ru: 'We have seen this film twice.', isCorrect: true },
          { uz: 'We saw this film yesterday.', ru: 'We saw this film yesterday.', isCorrect: false },
          { uz: 'We are watching this film now.', ru: 'We are watching this film now.', isCorrect: false },
          { uz: 'We will watch this film tomorrow.', ru: 'We will watch this film tomorrow.', isCorrect: false },
        ],
      },
    ],
  });

  // Additional topics for other grades & subjects so all 9 subjects and grades feel alive
  await ensureTopicWithContent({
    gradeId: g5,
    subjectId: subjectMap.get('matematika')!,
    slug: 'oddiy-kasrlar',
    titleUz: 'Oddiy kasrlar',
    titleRu: 'Обыкновенные дроби',
    titleEn: 'Common Fractions',
    descriptionUz: 'Kasrlarni taqqoslash, qo‘shish va ayirish asoslari.',
    descriptionRu: 'Сравнение, сложение и вычитание обыкновенных дробей.',
    difficulty: 'beginner',
    sortOrder: 1,
    objectives: [
      { uz: 'Surat va maxraj ma’nosini tushunish', ru: 'Понимать числитель и знаменатель' },
    ],
    lesson: {
      titleUz: 'Oddiy kasrlar ustida amallar',
      titleRu: 'Действия с обыкновенными дробями',
      contentUz: `Bir xil maxrajli kasrlarni qo‘shishda suratlar qo‘shiladi, maxraj o‘zgarmaydi:

$$\\frac{a}{c} + \\frac{b}{c} = \\frac{a + b}{c}$$`,
      contentRu: `При сложении дробей с одинаковым знаменателем складываются числители, а знаменатель остаётся прежним.`,
      examples: [{ title: 'Misol', body: '2/7 + 3/7 = 5/7.' }],
      practice: [{ prompt: '3/8 + 4/8 ni hisoblang.', hint: 'Maxraj 8 o‘zgarmaydi.' }],
      durationMinutes: 12,
    },
    questions: [
      {
        type: 'single',
        promptUz: '2/7 + 3/7 nechaga teng?',
        promptRu: 'Чему равно 2/7 + 3/7?',
        explanationUz: 'Bir xil maxrajli kasrlarda suratlar qo‘shiladi: 2+3=5, natija 5/7.',
        explanationRu: 'Складываем числители: 2+3=5, ответ 5/7.',
        difficulty: 'beginner',
        options: [
          { uz: '5/7', ru: '5/7', isCorrect: true },
          { uz: '5/14', ru: '5/14', isCorrect: false },
          { uz: '6/7', ru: '6/7', isCorrect: false },
          { uz: '1/7', ru: '1/7', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g9,
    subjectId: subjectMap.get('kimyo')!,
    slug: 'kimyoviy-reaksiyalar',
    titleUz: 'Kimyoviy reaksiya turlari',
    titleRu: 'Типы химических реакций',
    titleEn: 'Types of Chemical Reactions',
    descriptionUz: 'Birikish, parchalanish, o‘rin olish va almashinish reaksiyalari.',
    descriptionRu: 'Реакции соединения, разложения, замещения и обмена.',
    difficulty: 'intermediate',
    sortOrder: 1,
    objectives: [
      { uz: 'Tenglamani reaksiya turiga ajratish', ru: 'Определять тип химической реакции' },
    ],
    lesson: {
      titleUz: 'Asosiy kimyoviy reaksiyalar',
      titleRu: 'Основные типы химических реакций',
      contentUz: `Kimyoviy reaksiyalar 4 ta asosiy turga bo‘linadi:
1. **Birikish**: $A + B \\rightarrow AB$
2. **Parchalanish**: $AB \\rightarrow A + B$
3. **O‘rin olish**: $A + BC \\rightarrow AC + B$
4. **Almashinish**: $AB + CD \\rightarrow AD + CB$`,
      contentRu: `Выделяют 4 основных типа реакций: соединения, разложения, замещения и обмена.`,
      examples: [{ title: 'Birikish', body: '2H₂ + O₂ → 2H₂O' }],
      practice: [{ prompt: 'CaCO₃ → CaO + CO₂ qaysi reaksiya turi?', hint: 'Bitta moddadan ikkita modda hosil bo‘lmoqda.' }],
      durationMinutes: 15,
    },
    questions: [
      {
        type: 'single',
        promptUz: '2H₂ + O₂ → 2H₂O qaysi reaksiya turiga kiradi?',
        promptRu: 'К какому типу относится реакция 2H₂ + O₂ → 2H₂O?',
        explanationUz: 'Ikki moddadan bitta murakkab modda hosil bo‘lishi birikish reaksiyasidir.',
        explanationRu: 'Из двух веществ образуется одно — реакция соединения.',
        difficulty: 'beginner',
        options: [
          { uz: 'Birikish', ru: 'Соединения', isCorrect: true },
          { uz: 'Parchalanish', ru: 'Разложения', isCorrect: false },
          { uz: 'O‘rin olish', ru: 'Замещения', isCorrect: false },
          { uz: 'Almashinish', ru: 'Обмена', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('biologiya')!,
    slug: 'hujayra-tuzilishi',
    titleUz: 'Hujayra tuzilishi',
    titleRu: 'Строение клетки',
    titleEn: 'Cell Structure',
    descriptionUz: 'Yadro, sitoplazma, mitoxondriya va hujayra qobig‘ining vazifalari.',
    descriptionRu: 'Функции ядра, цитоплазмы, митохондрий и оболочки клетки.',
    difficulty: 'beginner',
    sortOrder: 1,
    objectives: [
      { uz: 'Asosiy organoidlarni va ularning vazifasini sanash', ru: 'Называть основные органоиды и их функции' },
    ],
    lesson: {
      titleUz: 'Hujayra — tiriklik birligi',
      titleRu: 'Клетка — единица живого',
      contentUz: `Hujayra barcha tirik organizmlarning tuzilish va hayotiy birlik asosidir. Asosiy qismlari: **membrana**, **sitoplazma**, **yadro** va **mitoxondriya** (energiya stansiyasi).`,
      contentRu: `Клетка — структурная и функциональная единица всех живых организмов.`,
      examples: [{ title: 'Mitoxondriya', body: 'ATF sintezlab hujayrani energiya bilan ta’minlaydi.' }],
      practice: [{ prompt: 'O‘simlik hujayrasini hayvon hujayrasidan farqlovchi organoidlarni ayting.', hint: 'Xloroplast va hujayra devori.' }],
      durationMinutes: 14,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'Qaysi organoid hujayraning "energiya stansiyasi" deb ataladi?',
        promptRu: 'Какой органоид называют «энергетической станцией» клетки?',
        explanationUz: 'Mitoxondriya hujayra nafas olishida ATF energiyasini ishlab chiqaradi.',
        explanationRu: 'Митохондрии синтезируют АТФ.',
        difficulty: 'beginner',
        options: [
          { uz: 'Mitoxondriya', ru: 'Митохондрия', isCorrect: true },
          { uz: 'Ribosoma', ru: 'Рибосома', isCorrect: false },
          { uz: 'Vakuola', ru: 'Вакуоль', isCorrect: false },
          { uz: 'Lizosoma', ru: 'Лизосома', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g8,
    subjectId: subjectMap.get('tarix')!,
    slug: 'amir-temur-davri',
    titleUz: 'Amir Temur davlati va madaniyati',
    titleRu: 'Государство и культура Амира Темура',
    titleEn: 'State and Culture of Amir Timur',
    descriptionUz: 'Markazlashgan davlat, ilm-fan va me’morchilik ravnaqi.',
    descriptionRu: 'Централизованное государство, расцвет науки и архитектуры.',
    difficulty: 'beginner',
    sortOrder: 1,
    objectives: [
      { uz: 'Davlat poytaxti va asosiy islohotlarini bilish', ru: 'Знать столицу и основные реформы государства' },
    ],
    lesson: {
      titleUz: 'Temuriylar davri uyg‘onishi',
      titleRu: 'Ренессанс эпохи Темуридов',
      contentUz: `Amir Temur XIV asr oxirida Samarqandni poytaxt qilib kuchli markazlashgan davlat barpo etdi. Bu davrda savdo, Buyuk Ipak yo‘li, me’morchilik (Registon, Shohi Zinda) va ilm-fan (Mirzo Ulug‘bek rasadxonasi) yuksak pog‘onaga ko‘tarildi.`,
      contentRu: `Амир Темур создал сильное централизованное государство со столицей в Самарканде.`,
      examples: [{ title: 'Poytaxt', body: 'Samarqand — ilm-fan va hunarmandchilik markazi.' }],
      practice: [{ prompt: 'Mirzo Ulug‘bekning astronomiya sohasidagi asosiy xizmatini tushuntiring.', hint: 'Rasadxona va yulduzlar jadvali.' }],
      durationMinutes: 15,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'Amir Temur davlatining poytaxti qaysi shahar bo‘lgan?',
        promptRu: 'Какой город был столицей государства Амира Темура?',
        explanationUz: 'Samarqand Amir Temur davlatining poytaxti sifatida rivojlantirildi.',
        explanationRu: 'Столицей государства был Самарканд.',
        difficulty: 'beginner',
        options: [
          { uz: 'Samarqand', ru: 'Самарканд', isCorrect: true },
          { uz: 'Xiva', ru: 'Хива', isCorrect: false },
          { uz: 'Qo‘qon', ru: 'Коканд', isCorrect: false },
          { uz: 'Termiz', ru: 'Термез', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g7,
    subjectId: subjectMap.get('geografiya')!,
    slug: 'ozbekiston-relyefi',
    titleUz: 'O‘zbekiston tabiati va relyefi',
    titleRu: 'Природа и рельеф Узбекистана',
    titleEn: 'Geography of Uzbekistan',
    descriptionUz: 'Tekisliklar, tog‘ tizmalari va asosiy daryolar.',
    descriptionRu: 'Равнины, горные хребты и главные реки.',
    difficulty: 'beginner',
    sortOrder: 1,
    objectives: [{ uz: 'Asosiy daryo va tog‘ tizmalarini xaritada topish', ru: 'Определять реки и горы на карте' }],
    lesson: {
      titleUz: 'O‘zbekiston geografik joylashuvi',
      titleRu: 'Географическое положение Узбекистана',
      contentUz: `O‘zbekiston Markaziy Osiyoning markaziy qismida, **Amudaryo** va **Sirdaryo** oralig‘ida joylashgan. Hududning katta qismini tekisliklar (Qizilqum cho‘li) egallaydi, sharqda esa Tyan-Shan va Hisor-Oloy tog‘ tizmalari joylashgan.`,
      contentRu: `Узбекистан расположен в центральной части Центральной Азии между Амударьёй и Сырдарьёй.`,
      examples: [{ title: 'Ikki asosiy daryo', body: 'Amudaryo va Sirdaryo.' }],
      practice: [{ prompt: 'O‘zbekiston necha mamlakat bilan chegaradosh?', hint: '5 ta qo‘shni davlatni sanang.' }],
      durationMinutes: 12,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'O‘zbekiston hududidan oqib o‘tuvchi ikki yirik daryo qaysilar?',
        promptRu: 'Какие две крупные реки протекают по территории Узбекистана?',
        explanationUz: 'Amudaryo va Sirdaryo — O‘zbekistonning asosiy daryolaridir.',
        explanationRu: 'Амударья и Сырдарья.',
        difficulty: 'beginner',
        options: [
          { uz: 'Amudaryo va Sirdaryo', ru: 'Амударья и Сырдарья', isCorrect: true },
          { uz: 'Nil va Dajla', ru: 'Нил и Тигр', isCorrect: false },
          { uz: 'Volga va Ural', ru: 'Волга и Урал', isCorrect: false },
          { uz: 'Dunay va Reyn', ru: 'Дунай и Рейн', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g6,
    subjectId: subjectMap.get('ona-tili')!,
    slug: 'soz-turkumlari',
    titleUz: 'Mustaqil so‘z turkumlari',
    titleRu: 'Самостоятельные части речи',
    titleEn: 'Parts of Speech',
    descriptionUz: 'Ot, sifat, son, olmosh, fe’l va ravishning asosiy belgilari.',
    descriptionRu: 'Существительное, прилагательное, числительное, местоимение, глагол и наречие.',
    difficulty: 'beginner',
    sortOrder: 1,
    objectives: [{ uz: 'Gapdagi so‘zlarni turkumiga ko‘ra ajratish', ru: 'Определять части речи в предложении' }],
    lesson: {
      titleUz: 'O‘zbek tilida so‘z turkumlari',
      titleRu: 'Части речи в узбекском языке',
      contentUz: `O‘zbek tilida **6 ta** mustaqil so‘z turkumi mavjud: **ot**, **sifat**, **son**, **olmosh**, **fe’l**, **ravish**.`,
      contentRu: `В узбекском языке 6 самостоятельных частей речи.`,
      examples: [{ title: 'Tahlil', body: '«Yashil barglar sekin to‘kildi» — sifat, ot, ravish, fe’l.' }],
      practice: [{ prompt: 'O‘z ismingiz qatnashgan gap tuzib, ot va fe’lni belgilang.', hint: 'Kim? Nima qildi?' }],
      durationMinutes: 12,
    },
    questions: [
      {
        type: 'single',
        promptUz: '«Qanday? Qanaqa?» so‘roqlariga javob beruvchi so‘z turkumi qaysi?',
        promptRu: 'Какая часть речи отвечает на вопросы «Какой? Какая?»?',
        explanationUz: 'Sifat narsaning belgisini bildirib, qanday/qanaqa so‘roqlariga javob beradi.',
        explanationRu: 'Прилагательное обозначает признак предмета.',
        difficulty: 'beginner',
        options: [
          { uz: 'Sifat', ru: 'Прилагательное', isCorrect: true },
          { uz: 'Ot', ru: 'Существительное', isCorrect: false },
          { uz: 'Fe’l', ru: 'Глагол', isCorrect: false },
          { uz: 'Son', ru: 'Числительное', isCorrect: false },
        ],
      },
    ],
  });

  // High-school quick topics (10 & 11) so all grades 5-11 have sample topics
  await ensureTopicWithContent({
    gradeId: g10,
    subjectId: subjectMap.get('matematika')!,
    slug: 'trigonometrik-ayniyatlar',
    titleUz: 'Asosiy trigonometrik ayniyat',
    titleRu: 'Основное тригонометрическое тождество',
    titleEn: 'Trigonometric Identities',
    descriptionUz: 'Sinus va kosinus orasidagi asosiy bog‘liqlik va oddiy ayniyatlar.',
    descriptionRu: 'Основная связь между синусом и косинусом.',
    difficulty: 'advanced',
    sortOrder: 1,
    objectives: [{ uz: 'sin²α + cos²α = 1 formulasini qo‘llash', ru: 'Применять sin²α + cos²α = 1' }],
    lesson: {
      titleUz: 'Trigonometriya asoslari',
      titleRu: 'Основы тригонометрии',
      contentUz: `Har qanday $\\alpha$ burchak uchun:

$$\\sin^2 \\alpha + \\cos^2 \\alpha = 1$$`,
      contentRu: `Для любого угла $\\alpha$ выполняется $\\sin^2 \\alpha + \\cos^2 \\alpha = 1$.`,
      examples: [{ title: 'Misol', body: 'Agar sin α = 0.6 bo‘lsa, cos²α = 1 - 0.36 = 0.64 → |cos α| = 0.8.' }],
      practice: [{ prompt: 'sin 30° + cos 60° qiymatini toping.', hint: '0.5 + 0.5' }],
      durationMinutes: 16,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'sin²α + cos²α ifodasi nechaga teng?',
        promptRu: 'Чему равно выражение sin²α + cos²α?',
        explanationUz: 'Asosiy trigonometrik ayniyatga ko‘ra bu yig‘indi har doim 1 ga teng.',
        explanationRu: 'По основному тригонометрическому тождеству равно 1.',
        difficulty: 'intermediate',
        options: [
          { uz: '1', ru: '1', isCorrect: true },
          { uz: '0', ru: '0', isCorrect: false },
          { uz: '2', ru: '2', isCorrect: false },
          { uz: 'tan α', ru: 'tan α', isCorrect: false },
        ],
      },
    ],
  });

  await ensureTopicWithContent({
    gradeId: g11,
    subjectId: subjectMap.get('matematika')!,
    slug: 'hosila-asoslari',
    titleUz: 'Funksiya hosilasi',
    titleRu: 'Производная функции',
    titleEn: 'Derivatives Basics',
    descriptionUz: 'Darajali funksiya hosilasi va o‘sish/kamayish intervallari.',
    descriptionRu: 'Производная степенной функции и интервалы монотонности.',
    difficulty: 'advanced',
    sortOrder: 1,
    objectives: [{ uz: "(xⁿ)' = n·xⁿ⁻¹ qoidasini qo‘llash", ru: "Применять правило (xⁿ)' = n·xⁿ⁻¹" }],
    lesson: {
      titleUz: 'Hosilani hisoblash qoidalari',
      titleRu: 'Правила вычисления производной',
      contentUz: `Darajali funksiya hosilasi:

$$(x^n)' = n \\cdot x^{n-1}$$

O‘zgarmas sonning hosilasi nolga teng: $(C)' = 0$.`,
      contentRu: `Производная степенной функции: $(x^n)' = n \\cdot x^{n-1}$.`,
      examples: [{ title: 'Misol', body: '(x³ + 5x)\' = 3x² + 5.' }],
      practice: [{ prompt: 'f(x) = x⁴ - 2x funksiyaning hosilasini toping.', hint: '4x³ - 2' }],
      durationMinutes: 18,
    },
    questions: [
      {
        type: 'single',
        promptUz: 'f(x) = x³ funksiyaning hosilasi f\'(x) nechaga teng?',
        promptRu: 'Чему равна производная f\'(x) функции f(x) = x³?',
        explanationUz: "(x³)' = 3·x³⁻¹ = 3x².",
        explanationRu: "(x³)' = 3x².",
        difficulty: 'intermediate',
        options: [
          { uz: '3x²', ru: '3x²', isCorrect: true },
          { uz: 'x²', ru: 'x²', isCorrect: false },
          { uz: '3x³', ru: '3x³', isCorrect: false },
          { uz: '2x³', ru: '2x³', isCorrect: false },
        ],
      },
    ],
  });

  console.log('BILIM AI seed completed successfully.');
}

// Run when invoked directly via tsx src/db/seed.ts
if (import.meta.url === `file://${process.argv[1]}`) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
