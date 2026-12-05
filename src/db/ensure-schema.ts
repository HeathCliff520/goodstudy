import { sql } from "drizzle-orm";
import { getDb } from "./index";

let ensuredPromise: Promise<void> | null = null;

/**
 * Ensures newly added question extension & mistake-graduation columns exist
 * even if the user has not run `npm run db:push` after upgrading.
 */
export async function ensureQuestionSchemaExtensions(): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      const db = getDb();
      await db.execute(sql`
        ALTER TABLE questions
        ADD COLUMN IF NOT EXISTS parent_question_id integer,
        ADD COLUMN IF NOT EXISTS derivation_type text NOT NULL DEFAULT '';
      `);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS questions_parent_idx ON questions (parent_question_id);
      `);
      await db.execute(sql`
        ALTER TABLE study_records
        ADD COLUMN IF NOT EXISTS resolved_mistake boolean NOT NULL DEFAULT false;
      `);
    })().catch((err) => {
      ensuredPromise = null;
      throw err;
    });
  }
  return ensuredPromise;
}
