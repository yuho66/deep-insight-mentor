import { callGemini, buildInstruction, type GeminiResult } from "../../../lib/gemini";
import { supabaseAdmin } from "../../../lib/supabase";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type Part = { text?: string; inlineData?: { mimeType: string; data: string } };
type Report = {
  report_date: string;
  achievements: string;
  deep_insight: string;
  todo: string;
  proverb: string;
};

function toYmd(date: Date) {
  return date.toISOString().slice(0, 10);
}

function normalizeReportDate(report: Report): Report {
  return { ...report, report_date: toYmd(new Date()) };
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    const parts: Part[] = [{ text: buildInstruction() }];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const audio = form.get("audio") as File | null;
      const question = (form.get("question") as string | null) ?? "";
      const answer = (form.get("answer") as string | null) ?? "";
      const answerText = answer || (question ? "（音声で回答）" : "");

      if (question || answer) {
        parts.push({
          text: "これは追加質問への回答です。必ず最終日報を作成してください。追加の質問は作成しないでください。",
        });
      }

      if (audio) {
        const arrayBuffer = await audio.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString("base64");
        parts.push({
          inlineData: {
            mimeType: audio.type || "audio/webm",
            data: base64,
          },
        });
      }

      if (question || answerText) {
        parts.push({ text: `Q: ${question}\nA: ${answerText}` });
      }
    } else {
      const body = await req.json();
      if (body?.question || body?.answer) {
        parts.push({
          text: "これは追加質問への回答です。必ず最終日報を作成してください。追加の質問は作成しないでください。",
        });
        const answerText = body.answer ?? "（音声で回答）";
        parts.push({ text: `Q: ${body.question ?? ""}\nA: ${answerText}` });
      }
    }

    const text = await callGemini(parts);

    let parsed: GeminiResult;
    try {
      parsed = JSON.parse(text);
    } catch {
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      if (start >= 0 && end > start) {
        try {
          parsed = JSON.parse(text.slice(start, end + 1));
        } catch {
          return NextResponse.json({ error: "Gemini returned non-JSON", raw: text }, { status: 502 });
        }
      } else {
        return NextResponse.json({ error: "Gemini returned non-JSON", raw: text }, { status: 502 });
      }
    }

    if (parsed.type === "question") {
      return NextResponse.json({ type: "question", question: parsed.question });
    }

    const report = normalizeReportDate(parsed.report);
    const { error } = await supabaseAdmin().from("reports").insert([report]);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ type: "report", report });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin()
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ reports: data ?? [] });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const { error } = await supabaseAdmin().from("reports").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
