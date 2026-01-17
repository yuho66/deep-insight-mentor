const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";

export type GeminiResult =
  | { type: "question"; question: string }
  | {
      type: "report";
      report: {
        report_date: string;
        achievements: string;
        deep_insight: string;
        todo: string;
        proverb: string;
      };
    };

export function buildInstruction() {
  return `あなたは日報コーチです。
入力内容を評価し、気づきが浅ければ「質問を1つだけ」生成してください。
十分に深ければ最終的な日報を作成してください。

質問は学びの抽出を重視してください。焦点は以下のいずれか1つに絞ること:
1) 何が再現可能な学びか
2) どの判断や行動が結果に最も影響したか
3) 次に活かせる要素は何か
質問は具体的に掘り下げること。抽象語だけで終わらせず、次のうち最低1つを含める:
- 具体的な場面/行動/判断
- 数値や時間などの定量情報
- 迷い/前提/制約のどれか

最終日報の「格言」は、学びと関連度の高いものを1つ引用してください。
出典は偉人の言葉、論語、著名な経営者・思想家・科学者など幅広いジャンルから選ぶこと。
引用は短く、人物名も含めること。引用の後に簡単な解説を一文で添えてください。
例: "学びて時にこれを習う、また説ばしからずや（孔子）- 学びは反復して身につくことを示す。"

必ず日本語で返答してください。
返答はJSONのみ。文章やコードブロックは絶対に出力しないでください。
形式は次のどちらかのみ:

{"type":"question","question":"..."}
{"type":"report","report":{"report_date":"YYYY-MM-DD","achievements":"...","deep_insight":"...","todo":"...","proverb":"..."}}`;
}

export async function callGemini(
  parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>
) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      }),
    }
  );

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Gemini error: ${msg}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  return text;
}
