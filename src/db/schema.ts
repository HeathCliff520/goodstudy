import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type QuestionOption = {
  key: string;
  text: string;
};

export type RubricStep = {
  step: string;
  score: number;
};

export const courses = pgTable(
  "courses",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    subject: text("subject").notNull(),
    stage: text("stage").notNull().default("基础"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("courses_subject_stage_idx").on(table.subject, table.stage),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    courseId: integer("course_id").references(() => courses.id, { onDelete: "set null" }),
    chapter: text("chapter").notNull().default(""),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    contentMd: text("content_md").notNull(),
    frontmatter: jsonb("frontmatter").$type<Record<string, unknown>>().notNull().default({}),
    tags: text("tags").array().notNull().default([]),
    difficulty: text("difficulty").notNull().default("medium"),
    sortOrder: integer("sort_order").notNull().default(0),
    contentHash: text("content_hash").notNull(),
    isCompleted: boolean("is_completed").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("articles_course_idx").on(table.courseId),
    index("articles_difficulty_idx").on(table.difficulty),
    index("articles_tags_gin_idx").using("gin", table.tags),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    courseId: integer("course_id").references(() => courses.id, { onDelete: "set null" }),
    parentQuestionId: integer("parent_question_id"),
    derivationType: text("derivation_type").notNull().default(""),
    questionType: text("question_type").notNull(),
    subject: text("subject").notNull(),
    source: text("source").notNull().default(""),
    year: integer("year"),
    stemMd: text("stem_md").notNull(),
    optionsJson: jsonb("options_json").$type<QuestionOption[] | null>(),
    answerJson: jsonb("answer_json").$type<unknown>(),
    solutionsMd: text("solutions_md").notNull().default(""),
    rubricJson: jsonb("rubric_json").$type<RubricStep[] | null>(),
    pitfallsMd: text("pitfalls_md").notNull().default(""),
    difficulty: text("difficulty").notNull().default("medium"),
    tags: text("tags").array().notNull().default([]),
    relatedArticleSlugs: text("related_article_slugs").array().notNull().default([]),
    relatedPoint: text("related_point").notNull().default(""),
    contentHash: text("content_hash").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("questions_course_idx").on(table.courseId),
    index("questions_parent_idx").on(table.parentQuestionId),
    index("questions_subject_idx").on(table.subject),
    index("questions_type_idx").on(table.questionType),
    index("questions_difficulty_idx").on(table.difficulty),
    index("questions_tags_gin_idx").using("gin", table.tags),
  ],
);

export const studyRecords = pgTable(
  "study_records",
  {
    id: serial("id").primaryKey(),
    targetType: text("target_type").notNull(),
    targetId: integer("target_id").notNull(),
    isCorrect: boolean("is_correct"),
    selfScore: integer("self_score"),
    mistakeReason: text("mistake_reason"),
    isBookmarked: boolean("is_bookmarked").notNull().default(false),
    wrongCount: integer("wrong_count").notNull().default(0),
    resolvedMistake: boolean("resolved_mistake").notNull().default(false),
    reviewStage: integer("review_stage").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }),
    notesMd: text("notes_md").notNull().default(""),
  },
  (table) => [
    uniqueIndex("study_records_target_uidx").on(table.targetType, table.targetId),
    index("study_records_next_review_idx").on(table.nextReviewAt),
  ],
);
