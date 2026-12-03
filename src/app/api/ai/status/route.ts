import { NextResponse } from "next/server";
import { getAiConfig } from "@/lib/ai";

export async function GET() {
  const { apiKey, baseUrl, model } = getAiConfig();
  return NextResponse.json({
    configured: Boolean(apiKey),
    baseUrl,
    model,
  });
}
