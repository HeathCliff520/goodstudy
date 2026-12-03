import { NextRequest, NextResponse } from "next/server";
import {
  type AiActionType,
  type AiChatMessage,
  type AiContextPayload,
  streamAiChat,
} from "@/lib/ai";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: AiActionType;
      messages?: AiChatMessage[];
      context?: AiContextPayload;
      modelOverride?: string;
    };

    const action: AiActionType = body.action ?? "chat";
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      return NextResponse.json({ error: "对话消息不能为空" }, { status: 400 });
    }

    const stream = await streamAiChat({
      action,
      messages,
      context: body.context,
      modelOverride: body.modelOverride,
      signal: request.signal,
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI 请求处理失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
