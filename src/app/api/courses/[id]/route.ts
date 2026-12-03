import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { courses } from "@/db/schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const courseId = Number(id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return NextResponse.json({ error: "无效的课程 ID" }, { status: 400 });
    }

    const body = (await request.json()) as {
      subject?: string;
      stage?: string;
      title?: string;
      description?: string;
      sortOrder?: number;
    };

    const updates: Partial<typeof courses.$inferInsert> = {};
    if (typeof body.subject === "string" && body.subject.trim()) {
      updates.subject = body.subject.trim();
    }
    if (typeof body.stage === "string" && body.stage.trim()) {
      updates.stage = body.stage.trim();
    }
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim();
    }
    if (typeof body.description === "string") {
      updates.description = body.description.trim();
    }
    if (typeof body.sortOrder === "number") {
      updates.sortOrder = body.sortOrder;
    }

    const db = getDb();
    const [updated] = await db
      .update(courses)
      .set(updates)
      .where(eq(courses.id, courseId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "课程不存在" }, { status: 404 });
    }

    return NextResponse.json({ course: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update course";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const courseId = Number(id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return NextResponse.json({ error: "无效的课程 ID" }, { status: 400 });
    }

    const db = getDb();
    const [deleted] = await db
      .delete(courses)
      .where(eq(courses.id, courseId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "课程不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: courseId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete course";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
