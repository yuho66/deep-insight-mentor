"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, List, Mic, Search, Send, Square, Trash2 } from "lucide-react";

type Report = {
  id?: string;
  report_date: string;
  achievements: string;
  deep_insight: string;
  todo: string;
  proverb: string;
  created_at?: string;
};

type ApiResponse =
  | { type: "question"; question: string }
  | { type: "report"; report: Report }
  | { error: string };

const weekdayLabels = ["日", "月", "火", "水", "木", "金", "土"];

function parseYmd(ymd: string) {
  const [year, month, day] = ymd.split("-").map((part) => Number(part));
  return new Date(year, month - 1, day);
}

function toYmdLocal(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMonthTitle(date: Date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

function buildCalendar(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const startDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [];

  for (let i = 0; i < 42; i += 1) {
    const dayNumber = i - startDay + 1;
    if (dayNumber < 1 || dayNumber > daysInMonth) {
      cells.push(null);
    } else {
      cells.push(new Date(year, month, dayNumber));
    }
  }

  return cells;
}

export default function Home() {
  const [tab, setTab] = useState<"create" | "review">("create");
  const [recording, setRecording] = useState(false);
  const recordingModeRef = useRef<"initial" | "followup" | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [followupBlob, setFollowupBlob] = useState<Blob | null>(null);
  const [question, setQuestion] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    if (tab !== "review") return;
    (async () => {
      const res = await fetch("/api/report");
      const data = await res.json();
      setReports(data.reports ?? []);
      if (data.reports?.length) {
        setCurrentMonth(parseYmd(data.reports[0].report_date));
      }
    })();
  }, [tab]);

  const startRecording = async () => {
    if (question) {
      setFollowupBlob(null);
      recordingModeRef.current = "followup";
    } else {
      setQuestion("");
      setReport(null);
      setAudioBlob(null);
      setFollowupBlob(null);
      recordingModeRef.current = "initial";
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];

    recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      if (recordingModeRef.current === "followup") {
        setFollowupBlob(blob);
      } else {
        setAudioBlob(blob);
      }
      recordingModeRef.current = null;
      stream.getTracks().forEach((t) => t.stop());
    };

    recorder.start();
    mediaRecorderRef.current = recorder;
    setRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const submitAudio = async () => {
    const isFollowup = Boolean(question);
    const blob = isFollowup ? followupBlob : audioBlob;
    if (!blob) return;
    setLoading(true);
    setError("");

    const form = new FormData();
    form.append("audio", blob, isFollowup ? "followup.webm" : "recording.webm");
    if (isFollowup) {
      form.append("question", question);
    }

    const res = await fetch("/api/report", { method: "POST", body: form });
    const data: ApiResponse = await res.json();

    if ("error" in data) {
      setError(data.error);
    } else if ("type" in data && data.type === "question") {
      setQuestion(data.question);
    } else if ("type" in data && data.type === "report") {
      setReport(data.report);
      setQuestion("");
      setFollowupBlob(null);
    }

    setLoading(false);
  };

  const pillBase =
    "rounded-full border px-4 py-2 text-xs uppercase tracking-[0.2em] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40";

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const isFollowup = Boolean(question);
  const filteredReports = reports.filter((report) => {
    const matchesDate = selectedDate ? report.report_date === selectedDate : true;
    if (!normalizedSearch) return matchesDate;
    const haystack = [
      report.achievements,
      report.deep_insight,
      report.todo,
      report.proverb,
    ]
      .join(" ")
      .toLowerCase();
    return matchesDate && haystack.includes(normalizedSearch);
  });

  const groupedReports = filteredReports.reduce<Record<string, Report[]>>((acc, report) => {
    acc[report.report_date] = acc[report.report_date] ?? [];
    acc[report.report_date].push(report);
    return acc;
  }, {});

  const groupedDates = Object.keys(groupedReports).sort((a, b) => b.localeCompare(a));
  const reportDates = new Set(reports.map((report) => report.report_date));
  const calendarCells = buildCalendar(currentMonth);
  const selectedReports = selectedDate
    ? reports.filter((report) => report.report_date === selectedDate)
    : [];

  const goPrevMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleDelete = async (id: string) => {
    const ok = window.confirm("この日報を削除します。よろしいですか？");
    if (!ok) return;
    setDeletingId(id);
    setError("");
    const res = await fetch(`/api/report?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "削除に失敗しました");
      setDeletingId(null);
      return;
    }

    setReports((prev) => prev.filter((report) => report.id !== id));
    setMenuOpenId(null);
    setDeletingId(null);
  };

  return (
    <main className="min-h-screen text-neutral-900">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12">
        <header className="flex flex-wrap items-center justify-between gap-6 animate-soft">
          <div>
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.3em] text-neutral-500">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-700" />
              Deep Insight Mentor
            </div>
            <h1 className="mt-4 font-serif text-4xl font-semibold leading-tight">
              声で今日をほどく。
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-neutral-600">
              静かに振り返るための、音声日報アプリ。
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                className={`${pillBase} ${
                  tab === "create"
                    ? "border-emerald-800 bg-emerald-800 text-white"
                    : "border-neutral-300 bg-white/80 text-neutral-700"
                }`}
                onClick={() => setTab("create")}
              >
                作成
              </button>
              <button
                className={`${pillBase} ${
                  tab === "review"
                    ? "border-emerald-800 bg-emerald-800 text-white"
                    : "border-neutral-300 bg-white/80 text-neutral-700"
                }`}
                onClick={() => setTab("review")}
              >
                振り返り
              </button>
            </div>
            <div
              className={`flex items-center gap-2 rounded-full border border-neutral-300 bg-white/80 px-3 py-2 text-xs text-neutral-600 shadow-sm transition ${
                tab === "review" ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <Search size={14} />
              <input
                className="w-40 bg-transparent text-xs text-neutral-700 placeholder:text-neutral-400 focus:outline-none"
                placeholder="全体検索"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </header>

        {tab === "create" && (
          <section className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr] animate-fade-up">
            <div className="rounded-3xl border border-[color:var(--line)] bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium shadow-sm transition active:scale-95 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                    recording
                      ? "bg-rose-600 text-white"
                      : "bg-neutral-900 text-white"
                  }`}
                  onClick={recording ? stopRecording : startRecording}
                >
                  {recording ? <Square size={18} /> : <Mic size={18} />}
                  {recording ? "入力停止" : "音声入力開始"}
                </button>
                <button
                  className="flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 py-3 text-sm font-medium transition active:scale-95 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 disabled:opacity-50"
                  onClick={submitAudio}
                  disabled={isFollowup ? !followupBlob || loading : !audioBlob || loading}
                >
                  {loading ? (
                    <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-neutral-400 border-t-transparent" />
                  ) : (
                    <Send size={18} />
                  )}
                  解析開始
                </button>
                <div className="text-xs text-neutral-500" aria-live="polite">
                  {loading
                    ? "解析中…少しお待ちください"
                    : recording
                      ? "音声入力中…"
                      : isFollowup
                        ? followupBlob
                          ? "回答音声を準備できました"
                          : "質問への回答を録音してください"
                        : audioBlob
                          ? "音声を準備できました"
                        : "まず録音してください"}
                </div>
              </div>

              <div className="mt-6 grid gap-4">
                {error && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {error}
                  </div>
                )}
                <div className="rounded-2xl border border-neutral-200/80 bg-white/70 p-4 text-sm text-neutral-600">
                  1往復の壁打ちで十分な深さに到達したら、即座に日報を生成します。
                </div>

                {question && (
                  <div className="rounded-2xl border border-neutral-200/80 bg-white/80 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                      追加の問いかけ
                    </p>
                    <p className="mt-2 text-lg font-medium text-neutral-900">{question}</p>
                    <p className="mt-3 text-xs text-neutral-500">
                      上の「音声入力開始」と「解析開始」で回答を送信できます。
                    </p>
                  </div>
                )}

                {report && (
                  <div className="rounded-2xl border border-neutral-200/80 bg-white/90 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                      最終レポート
                    </p>
                    <div className="mt-3 space-y-2 text-sm text-neutral-700">
                      <div>
                        <span className="text-neutral-500">日付:</span> {report.report_date}
                      </div>
                      <div>
                        <span className="text-neutral-500">実績:</span> {report.achievements}
                      </div>
                      <div>
                        <span className="text-neutral-500">気づき:</span> {report.deep_insight}
                      </div>
                      <div>
                        <span className="text-neutral-500">Todo:</span> {report.todo}
                      </div>
                      <div>
                        <span className="text-neutral-500">格言:</span> {report.proverb}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <aside className="rounded-3xl border border-[color:var(--line)] bg-white/70 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.06)] backdrop-blur">
              <div className="text-xs uppercase tracking-[0.2em] text-neutral-500">流れ</div>
              <ol className="mt-4 space-y-4 text-sm text-neutral-700">
                <li className="flex items-start gap-3">
                  <span className="mt-1 h-2 w-2 rounded-full bg-emerald-700" />
                  音声で今日の実績・気づきを話す
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-1 h-2 w-2 rounded-full bg-emerald-700" />
                  深さが足りなければ質問が1つ届く
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-1 h-2 w-2 rounded-full bg-emerald-700" />
                  回答で深まり、日報が確定する
                </li>
              </ol>
            </aside>
          </section>
        )}

        {tab === "review" && (
          <section className="grid gap-6 animate-fade-up lg:grid-cols-[1.4fr_0.6fr]">
            <div className="grid gap-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-neutral-600">
                  <List size={16} />
                  直近のレポート
                </div>
                <span className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                  {filteredReports.length} 件
                </span>
              </div>
              {error && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <button
                  className="rounded-full border border-neutral-300 bg-white/70 px-3 py-1 text-xs transition hover:-translate-y-0.5 hover:shadow-sm"
                  onClick={() => setSelectedDate(null)}
                >
                  すべて表示
                </button>
                {selectedDate && <span>選択中: {selectedDate}</span>}
              </div>

              {filteredReports.length === 0 && (
                <div className="rounded-2xl border border-dashed border-neutral-300 bg-white/70 p-8 text-center text-sm text-neutral-500">
                  条件に一致する日報がありません。
                </div>
              )}

              <div className="grid gap-4">
                {groupedDates.map((dateKey) => (
                  <div key={dateKey} className="space-y-3">
                    <div className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                      {dateKey}
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      {groupedReports[dateKey].map((report, index) => (
                        <div
                          key={report.id ?? `${dateKey}-${index}`}
                          className="relative rounded-2xl border border-neutral-200/80 bg-white/80 p-4 text-sm text-neutral-700 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                          onClick={() =>
                            setMenuOpenId((prev) =>
                              prev === report.id ? null : report.id ?? null
                            )
                          }
                          role="button"
                          tabIndex={0}
                        >
                          <div className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                            {report.report_date}
                          </div>
                          <div className="mt-3 font-medium">{report.deep_insight}</div>
                          <div className="mt-2 text-xs text-neutral-500">Todo</div>
                          <div className="text-sm">{report.todo}</div>
                          {menuOpenId === report.id && (
                            <div className="absolute right-3 top-3 rounded-xl border border-neutral-200 bg-white p-2 text-xs shadow-lg">
                              <button
                                className="flex items-center gap-2 rounded-lg px-2 py-1 text-rose-600 transition hover:bg-rose-50"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (report.id) {
                                    handleDelete(report.id);
                                  }
                                }}
                                disabled={deletingId === report.id}
                              >
                                <Trash2 size={12} />
                                {deletingId === report.id ? "削除中..." : "削除"}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <aside className="rounded-3xl border border-[color:var(--line)] bg-white/70 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.06)] backdrop-blur">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-neutral-500">
                <div className="flex items-center gap-2">
                  <Calendar size={14} />
                  カレンダー
                </div>
                <div className="flex items-center gap-2">
                  <button
                    className="rounded-full border border-neutral-200 bg-white px-2 py-1 text-xs transition hover:-translate-y-0.5 hover:shadow-sm"
                    onClick={goPrevMonth}
                  >
                    前月
                  </button>
                  <button
                    className="rounded-full border border-neutral-200 bg-white px-2 py-1 text-xs transition hover:-translate-y-0.5 hover:shadow-sm"
                    onClick={goNextMonth}
                  >
                    次月
                  </button>
                </div>
              </div>
              <div className="mt-4 text-sm font-medium text-neutral-700">
                {formatMonthTitle(currentMonth)}
              </div>
              <div className="mt-4 grid grid-cols-7 gap-2 text-center text-[11px] text-neutral-500">
                {weekdayLabels.map((label) => (
                  <div key={label}>{label}</div>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-2 text-center text-xs">
                {calendarCells.map((cell, index) => {
                  if (!cell) {
                    return <div key={`empty-${index}`} className="h-8" />;
                  }
                  const ymd = toYmdLocal(cell);
                  const hasReport = reportDates.has(ymd);
                  const isSelected = selectedDate === ymd;
                  return (
                    <button
                      key={ymd}
                      className={`h-8 rounded-lg border text-xs transition hover:-translate-y-0.5 hover:shadow-sm ${
                        isSelected
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : hasReport
                            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                            : "border-neutral-200 bg-white text-neutral-500"
                      }`}
                      onClick={() => setSelectedDate(ymd)}
                    >
                      {cell.getDate()}
                    </button>
                  );
                })}
              </div>
              <div className="mt-6 rounded-2xl border border-neutral-200/80 bg-white p-4 text-xs text-neutral-500">
                {selectedDate ? (
                  <div className="space-y-3">
                    <div className="text-xs uppercase tracking-[0.2em] text-neutral-400">
                      {selectedDate} のメモ
                    </div>
                    {selectedReports.length === 0 ? (
                      <div>この日のメモはありません。</div>
                    ) : (
                      <ul className="space-y-2 text-xs text-neutral-600">
                        {selectedReports.map((report, index) => (
                          <li key={report.id ?? `${selectedDate}-${index}`}>
                            {report.deep_insight}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  "日付を選ぶと、その日のメモを表示します。"
                )}
              </div>
            </aside>
          </section>
        )}
      </div>
    </main>
  );
}
