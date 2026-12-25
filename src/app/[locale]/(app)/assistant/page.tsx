"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Send, Sparkles, MessageCircleQuestion, FileText } from "lucide-react";
import { askChat, askExplain } from "@/adapters/llm/ask";
import type { AiResponse, SkinMetric } from "@/contracts";
import { loadSkinSnapshot, type SkinSnapshot } from "@/lib/skin-snapshot";
import { useDemoStore } from "@/store/demo-store";
import { useSensorStore } from "@/store/sensor-store";
import { useVisionStore } from "@/store/vision-store";

interface Msg {
  role: "user" | "ai";
  content: string;
  source?: AiResponse["source"];
  reason?: AiResponse["reason"];
}

const METRICS = ["hydration", "barrierStress", "oiliness", "sensitivity", "pigmentation", "acneLoad"] as const;
const LEVEL_STYLE = {
  low: "bg-amber-light text-amber-dark",
  normal: "bg-teal-50 text-teal-700",
  elevated: "bg-coral-light text-coral-dark",
} as const;

export default function AssistantPage() {
  const t = useTranslations("assistant");
  const tr = useTranslations();
  const [messages, setMessages] = useState<Msg[]>([{ role: "ai", content: t("greeting") }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [snap, setSnap] = useState<SkinSnapshot | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // refresh the snapshot when new probe/scan data arrives
  const sensorCount = useSensorStore((s) => s.measurements.length);
  const visionCount = useVisionStore((s) => s.results.length);
  useEffect(() => {
    let live = true;
    loadSkinSnapshot().then((s) => live && setSnap(s));
    return () => {
      live = false;
    };
  }, [sensorCount, visionCount]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const finish = (res: AiResponse) => {
    useDemoStore.getState().setAiMode(res.source === "claude" ? "live" : "template");
    setMessages((m) => [...m, { role: "ai", content: res.text, source: res.source, reason: res.reason }]);
    setBusy(false);
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const current = snap ?? (await loadSkinSnapshot());
    setInput("");
    setBusy(true);
    const next: Msg[] = [...messages, { role: "user", content: q }];
    setMessages(next);
    // API needs the conversation to start with a user turn: drop the leading greeting, keep the last 11 turns
    const turns = next
      .filter((m, i) => !(i === 0 && m.role === "ai"))
      .slice(-11)
      .map((m) => ({ role: m.role === "ai" ? ("assistant" as const) : ("user" as const), content: m.content.slice(0, 500) }));
    finish(await askChat({ messages: turns, context: current.aiContext }, { forceOffline: useDemoStore.getState().isForceOffline }));
  };

  const explain = async () => {
    if (busy) return;
    const current = snap ?? (await loadSkinSnapshot());
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: t("explainUser") }]);
    finish(await askExplain(current.aiContext, { forceOffline: useDemoStore.getState().isForceOffline }));
  };

  const chips = snap ? METRICS.map((k) => [k, snap.skin[k]] as const).filter((e): e is [(typeof METRICS)[number], SkinMetric] => !!e[1]) : [];

  return (
    <div className="flex flex-col h-[calc(100vh-72px)] bg-surface-50">
      <header className="px-6 py-4 bg-white border-b border-surface-200 flex items-center gap-3 shrink-0">
        <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center text-teal-600">
          <Sparkles size={20} />
        </div>
        <div>
          <h1 className="font-display font-bold text-navy-900">{t("title")}</h1>
          <p className="text-xs text-navy-400">{t("statusTitle")}</p>
        </div>
      </header>

      {/* What the assistant can see, with where each number came from */}
      <div className="px-6 py-3 bg-white border-b border-surface-200 shrink-0">
        {chips.length === 0 ? (
          <p className="text-xs text-navy-400">{t("noData")}</p>
        ) : (
          <div className="flex gap-2 overflow-x-auto scroll-no-bar" aria-label={t("statusTitle")}>
            {chips.map(([k, m]) => (
              <span key={k} className={`shrink-0 whitespace-nowrap rounded-chip px-3 py-1 text-[11px] font-medium ${LEVEL_STYLE[m.level]}`}>
                {t(`metrics.${k}`)} · {tr(`sensor.levels.${m.level}`)}
                <span className="opacity-60"> ({t(`sources.${m.source}`)})</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4" aria-live="polite">
        <div className="bg-amber-light text-amber-dark text-xs p-3 rounded-xl mb-4 text-center">{t("disclaimer")}</div>

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-navy-900 text-white rounded-tr-sm"
                  : "bg-white text-navy-800 shadow-sm border border-surface-200 rounded-tl-sm"
              }`}
            >
              {msg.content}
              {msg.role === "ai" && msg.source && (
                <p className="mt-2 text-[10px] text-navy-400">
                  {msg.source === "claude"
                    ? t("sourceClaude")
                    : msg.reason === "red_flag"
                      ? t("sourceRedFlag")
                      : `${t("sourceTemplate")} · ${t("templateNote")}`}
                </p>
              )}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start" role="status" aria-label={t("thinking")}>
            <div className="bg-white border border-surface-200 rounded-2xl rounded-tl-sm p-4 flex gap-1 items-center">
              {[0, 150, 300].map((d) => (
                <span key={d} className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Suggested Questions */}
      {messages.length === 1 && (
        <div className="px-6 pb-2 flex gap-2 overflow-x-auto scroll-no-bar shrink-0">
          <button
            onClick={explain}
            className="min-h-12 shrink-0 whitespace-nowrap px-4 py-2 bg-teal-600 text-white rounded-full text-xs font-semibold"
          >
            <FileText size={12} className="inline mr-1" />
            {t("explainCta")}
          </button>
          {(t.raw("suggest") as string[]).map((q) => (
            <button
              key={q}
              onClick={() => send(q)}
              className="min-h-12 shrink-0 whitespace-nowrap px-4 py-2 bg-white border border-surface-200 rounded-full text-xs font-medium text-navy-600 hover:border-teal-300 transition-colors"
            >
              <MessageCircleQuestion size={12} className="inline mr-1 opacity-50" />
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-surface-200 shrink-0 pb-safe">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            maxLength={500}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(input)}
            placeholder={t("placeholder")}
            className="flex-1 bg-surface-100 border-none rounded-full px-5 py-3 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
          />
          <button
            onClick={() => send(input)}
            disabled={!input.trim() || busy}
            aria-label="পাঠান"
            className="w-12 h-12 rounded-full bg-teal-500 text-white flex items-center justify-center disabled:opacity-50 shrink-0"
          >
            <Send size={18} className="ml-1" />
          </button>
        </div>
      </div>
    </div>
  );
}
