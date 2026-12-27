import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const grades = pgTable('grades', {
  id: uuid('id').defaultRandom().primaryKey(),
  number: integer('number').notNull().unique(),
  labelUz: text('label_uz').notNull(),
  labelRu: text('label_ru').notNull(),
  labelEn: text('label_en').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  nameUz: text('name_uz').notNull(),
  nameRu: text('name_ru').notNull(),
  nameEn: text('name_en').notNull(),
  descriptionUz: text('description_uz').notNull(),
  descriptionRu: text('description_ru').notNull(),
  descriptionEn: text('description_en').notNull().default(''),
  category: text('category').notNull().default('stem'), // stem | humanities | language
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    email: text('email').notNull(),
    role: text('role').notNull().default('student'), // student | parent | admin | super_admin
    fullName: text('full_name').notNull().default(''),
    phone: text('phone'),
    gradeId: uuid('grade_id').references(() => grades.id),
    preferredLang: text('preferred_lang').notNull().default('uz'), // uz | ru | en
    region: text('region'),
    school: text('school'),
    selectedSubjectIds: jsonb('selected_subject_ids').$type<string[]>().default([]),
    dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(30),
    xp: integer('xp').notNull().default(0),
    level: integer('level').notNull().default(1),
    streakDays: integer('streak_days').notNull().default(0),
    lastActiveDate: text('last_active_date'),
    onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
    isMinor: boolean('is_minor').notNull().default(true),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('profiles_role_idx').on(table.role),
    index('profiles_grade_idx').on(table.gradeId),
  ],
);

export const parentLinks = pgTable(
  'parent_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentProfileId: uuid('parent_profile_id').references(() => profiles.id),
    studentProfileId: uuid('student_profile_id')
      .references(() => profiles.id)
      .notNull(),
    inviteCode: text('invite_code').notNull().unique(),
    status: text('status').notNull().default('pending'), // pending | verified | revoked
    notifyWeekly: boolean('notify_weekly').notNull().default(true),
    notifyWeakTopics: boolean('notify_weak_topics').notNull().default(true),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('parent_links_parent_idx').on(table.parentProfileId),
    index('parent_links_student_idx').on(table.studentProfileId),
  ],
);

export const consents = pgTable('consents', {
  id: uuid('id').defaultRandom().primaryKey(),
  studentProfileId: uuid('student_profile_id')
    .references(() => profiles.id)
    .notNull(),
  parentProfileId: uuid('parent_profile_id').references(() => profiles.id),
  consentType: text('consent_type').notNull(), // privacy | parental_minor | ai_tutor
  accepted: boolean('accepted').notNull().default(false),
  acceptedAt: timestamp('accepted_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const topics = pgTable(
  'topics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gradeId: uuid('grade_id')
      .references(() => grades.id)
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id)
      .notNull(),
    slug: text('slug').notNull(),
    titleUz: text('title_uz').notNull(),
    titleRu: text('title_ru').notNull(),
    titleEn: text('title_en').notNull().default(''),
    descriptionUz: text('description_uz').notNull(),
    descriptionRu: text('description_ru').notNull(),
    difficulty: text('difficulty').notNull().default('beginner'), // beginner | intermediate | advanced
    prerequisiteTopicId: uuid('prerequisite_topic_id'),
    isCurriculumVerified: boolean('is_curriculum_verified').notNull().default(false),
    sourceNote: text('source_note'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('topics_grade_subject_slug_idx').on(table.gradeId, table.subjectId, table.slug),
    index('topics_subject_idx').on(table.subjectId),
  ],
);

export const learningObjectives = pgTable('learning_objectives', {
  id: uuid('id').defaultRandom().primaryKey(),
  topicId: uuid('topic_id')
    .references(() => topics.id)
    .notNull(),
  textUz: text('text_uz').notNull(),
  textRu: text('text_ru').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const lessons = pgTable('lessons', {
  id: uuid('id').defaultRandom().primaryKey(),
  topicId: uuid('topic_id')
    .references(() => topics.id)
    .notNull(),
  titleUz: text('title_uz').notNull(),
  titleRu: text('title_ru').notNull(),
  contentUz: text('content_uz').notNull(),
  contentRu: text('content_ru').notNull(),
  examplesJson: jsonb('examples_json').$type<Array<{ title: string; body: string }>>().default([]),
  practiceJson: jsonb('practice_json').$type<Array<{ prompt: string; hint: string }>>().default([]),
  durationMinutes: integer('duration_minutes').notNull().default(15),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    subjectId: uuid('subject_id').references(() => subjects.id),
    topicId: uuid('topic_id').references(() => topics.id),
    mode: text('mode').notNull().default('explain'), // explain | solve | examples | practice | mistakes | exam | summary
    title: text('title').notNull().default('Yangi suhbat'),
    previousInteractionId: text('previous_interaction_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('conversations_profile_idx').on(table.profileId)],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => conversations.id)
      .notNull(),
    role: text('role').notNull(), // user | assistant
    content: text('content').notNull(),
    hasImage: boolean('has_image').notNull().default(false),
    feedback: text('feedback'), // up | down | null
    tokensUsed: integer('tokens_used').notNull().default(0),
    model: text('model'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('messages_conversation_idx').on(table.conversationId)],
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gradeId: uuid('grade_id')
      .references(() => grades.id)
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id)
      .notNull(),
    topicId: uuid('topic_id')
      .references(() => topics.id)
      .notNull(),
    questionType: text('question_type').notNull().default('single'), // single | multiple | boolean | short
    promptUz: text('prompt_uz').notNull(),
    promptRu: text('prompt_ru').notNull(),
    explanationUz: text('explanation_uz').notNull(),
    explanationRu: text('explanation_ru').notNull(),
    correctAnswerText: text('correct_answer_text'),
    difficulty: text('difficulty').notNull().default('beginner'),
    isVerified: boolean('is_verified').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('questions_topic_idx').on(table.topicId),
    index('questions_subject_grade_idx').on(table.subjectId, table.gradeId),
  ],
);

export const questionOptions = pgTable('question_options', {
  id: uuid('id').defaultRandom().primaryKey(),
  questionId: uuid('question_id')
    .references(() => questions.id)
    .notNull(),
  labelUz: text('label_uz').notNull(),
  labelRu: text('label_ru').notNull(),
  isCorrect: boolean('is_correct').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const quizzes = pgTable('quizzes', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  gradeId: uuid('grade_id')
    .references(() => grades.id)
    .notNull(),
  subjectId: uuid('subject_id')
    .references(() => subjects.id)
    .notNull(),
  topicId: uuid('topic_id').references(() => topics.id),
  title: text('title').notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(15),
  questionCount: integer('question_count').notNull().default(5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const quizQuestions = pgTable('quiz_questions', {
  id: uuid('id').defaultRandom().primaryKey(),
  quizId: uuid('quiz_id')
    .references(() => quizzes.id)
    .notNull(),
  questionId: uuid('question_id')
    .references(() => questions.id)
    .notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    quizId: uuid('quiz_id')
      .references(() => quizzes.id)
      .notNull(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    scorePercent: integer('score_percent').notNull().default(0),
    correctCount: integer('correct_count').notNull().default(0),
    totalCount: integer('total_count').notNull().default(0),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    xpEarned: integer('xp_earned').notNull().default(0),
    status: text('status').notNull().default('in_progress'), // in_progress | completed
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('quiz_attempts_profile_idx').on(table.profileId)],
);

export const quizAnswers = pgTable('quiz_answers', {
  id: uuid('id').defaultRandom().primaryKey(),
  attemptId: uuid('attempt_id')
    .references(() => quizAttempts.id)
    .notNull(),
  questionId: uuid('question_id')
    .references(() => questions.id)
    .notNull(),
  selectedOptionIdsJson: jsonb('selected_option_ids_json').$type<string[]>().default([]),
  shortAnswer: text('short_answer'),
  isCorrect: boolean('is_correct').notNull().default(false),
});

export const masteryRecords = pgTable(
  'mastery_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    topicId: uuid('topic_id')
      .references(() => topics.id)
      .notNull(),
    masteryScore: integer('mastery_score').notNull().default(0), // 0..100
    attemptsCount: integer('attempts_count').notNull().default(0),
    correctCount: integer('correct_count').notNull().default(0),
    totalAnswered: integer('total_answered').notNull().default(0),
    studyMinutes: integer('study_minutes').notNull().default(0),
    repeatedMistakesCount: integer('repeated_mistakes_count').notNull().default(0),
    lastPracticedAt: timestamp('last_practiced_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('mastery_profile_topic_idx').on(table.profileId, table.topicId)],
);

export const learningPlans = pgTable('learning_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  summaryUz: text('summary_uz').notNull(),
  summaryRu: text('summary_ru').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const learningTasks = pgTable(
  'learning_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    planId: uuid('plan_id')
      .references(() => learningPlans.id)
      .notNull(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    topicId: uuid('topic_id').references(() => topics.id),
    titleUz: text('title_uz').notNull(),
    titleRu: text('title_ru').notNull(),
    taskType: text('task_type').notNull().default('lesson'), // lesson | tutor | test
    dueDate: text('due_date'),
    isCompleted: boolean('is_completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('learning_tasks_profile_idx').on(table.profileId)],
);

export const achievements = pgTable('achievements', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  titleUz: text('title_uz').notNull(),
  titleRu: text('title_ru').notNull(),
  descriptionUz: text('description_uz').notNull(),
  descriptionRu: text('description_ru').notNull(),
  xpReward: integer('xp_reward').notNull().default(50),
  ruleKey: text('rule_key').notNull(), // tests_completed | tutor_messages | streak_days | xp_total | mastery_strong
  threshold: integer('threshold').notNull().default(1),
});

export const studentAchievements = pgTable(
  'student_achievements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    achievementId: uuid('achievement_id')
      .references(() => achievements.id)
      .notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('student_ach_unique_idx').on(table.profileId, table.achievementId)],
);

export const subscriptionPlans = pgTable('subscription_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(), // free | pro | premium
  nameUz: text('name_uz').notNull(),
  nameRu: text('name_ru').notNull(),
  priceUzsMonthly: integer('price_uzs_monthly').notNull().default(0),
  aiQuotaPerDay: integer('ai_quota_per_day').notNull().default(5),
  testQuotaPerDay: integer('test_quota_per_day').notNull().default(2),
  featuresJson: jsonb('features_json').$type<string[]>().default([]),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  planId: uuid('plan_id')
    .references(() => subscriptionPlans.id)
    .notNull(),
  status: text('status').notNull().default('active'), // active | cancelled | expired
  startedAt: timestamp('started_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  planId: uuid('plan_id')
    .references(() => subscriptionPlans.id)
    .notNull(),
  provider: text('provider').notNull(), // payme | click
  externalTxId: text('external_tx_id'),
  amountUzs: integer('amount_uzs').notNull(),
  status: text('status').notNull().default('pending'), // pending | paid | cancelled | refunded
  verifiedSignature: boolean('verified_signature').notNull().default(false),
  metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .references(() => profiles.id)
      .notNull(),
    conversationId: uuid('conversation_id').references(() => conversations.id),
    model: text('model').notNull(),
    promptChars: integer('prompt_chars').notNull().default(0),
    outputChars: integer('output_chars').notNull().default(0),
    estimatedTokens: integer('estimated_tokens').notNull().default(0),
    estimatedCostUsd: doublePrecision('estimated_cost_usd').notNull().default(0),
    usageDate: text('usage_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ai_usage_profile_date_idx').on(table.profileId, table.usageDate)],
);

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  titleUz: text('title_uz').notNull(),
  titleRu: text('title_ru').notNull(),
  bodyUz: text('body_uz').notNull(),
  bodyRu: text('body_ru').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const telegramAccounts = pgTable('telegram_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  telegramUserId: text('telegram_user_id').unique(),
  username: text('username'),
  firstName: text('first_name'),
  linkCode: text('link_code').unique(),
  linkedAt: timestamp('linked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id)
    .notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'), // open | resolved
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorProfileId: uuid('actor_profile_id').references(() => profiles.id),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  detailsJson: jsonb('details_json').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: text('key').notNull().unique(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
