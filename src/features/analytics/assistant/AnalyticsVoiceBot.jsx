import { useState, useRef, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE as API } from "../../../config";
import { useAnalyticsFilters } from "../context/AnalyticsFilterContext";

// ── Speech helpers ────────────────────────────────────────────────────────────
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang = "en-IN";
  utt.rate = 1.0;
  utt.pitch = 1.0;
  window.speechSynthesis.speak(utt);
}

function stopSpeaking() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

const VOICE_SILENCE_MS = 1500;

/** Fix common speech-to-text mistakes for Jetking analytics terms. */
function applyVoiceCorrections(text) {
  let t = text;
  t = t.replace(/\b(\d+(?:\.\d+)?)\s+lacks\b/gi, "$1 lakhs");
  t = t.replace(/\bin\s+lacks\b/gi, "in lakhs");
  t = t.replace(/\bbrunch(es)?\b/gi, "branch$1");
  t = t.replace(/\b(enrollment|enrolment)\s+trend\b/gi, "enrollment trend");
  t = t.replace(/\bdrop\s+outs?\b/gi, "dropouts");
  t = t.replace(/\b(k\s*p\s*i|okay\s*pi)\b/gi, "KPI");
  return t.trim();
}

// ── Inline markdown renderer (bold, bullets, line breaks) ────────────────────
function renderMarkdown(text) {
  return text.split("\n").map((line, i) => {
    const trimmed = line.trim();

    // Bullet point lines: -, *, •
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)/);
    if (bulletMatch) {
      return (
        <div key={i} className="flex gap-1.5 my-0.5">
          <span className="mt-1 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
          <span>{inlineBold(bulletMatch[1])}</span>
        </div>
      );
    }

    // Numbered list: 1. 2. etc.
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      return (
        <div key={i} className="flex gap-1.5 my-0.5">
          <span className="text-blue-500 font-semibold flex-shrink-0 w-4">{numMatch[1]}.</span>
          <span>{inlineBold(numMatch[2])}</span>
        </div>
      );
    }

    // Heading lines: ## or **text**-only lines
    if (trimmed.startsWith("##")) {
      return <p key={i} className="font-bold text-gray-900 mt-2 mb-0.5">{trimmed.replace(/^#+\s*/, "")}</p>;
    }

    // Empty line → small spacer
    if (!trimmed) return <div key={i} className="h-1" />;

    // Normal line
    return <p key={i} className="my-0.5">{inlineBold(trimmed)}</p>;
  });
}

function inlineBold(text) {
  // Replace **text** with <strong>
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const m = part.match(/^\*\*(.+)\*\*$/);
    return m ? <strong key={i} className="font-semibold text-gray-900">{m[1]}</strong> : part;
  });
}

// ── Dashboard parity audit (dev) ─────────────────────────────────────────────
function ParityAudit({ debug }) {
  if (!debug) return null;
  const parityLabel =
    debug.parity_ok === true
      ? "✓ Matches dashboard"
      : debug.parity_ok === false
      ? "✗ Mismatch"
      : "- Not verified";

  const fmt = (v) => {
    if (v == null) return "-";
    if (typeof v === "object") return JSON.stringify(v, null, 0);
    return String(v);
  };

  const rows = [
    ["Question", debug.question_asked],
    ["Intent", debug.intent],
    ["Pipeline", debug.pipeline],
    ["Arbitration winner", debug.arbitration_winner],
    ["Arbitration reason", debug.arbitration_reason],
    ["OKF metric", debug.okf_suggested_metric],
    ["SQL / source", debug.sql || debug.sql_source],
    ["Database", debug.database_target || debug.db],
    ["Assistant value", fmt(debug.assistant_value)],
    ["Dashboard API value", fmt(debug.dashboard_api_value)],
    ["Parity", parityLabel],
  ];
  if (debug.parity_required != null) {
    rows.push(["Parity required", debug.parity_required ? "yes" : "no"]);
  }
  if (debug.arbitration_votes?.length) {
    rows.push([
      "Arbitration votes",
      debug.arbitration_votes
        .map((v) => `${v.metric_id} (${v.source}, ${v.score})`)
        .join(" · "),
    ]);
  }
  if (debug.arbitration_totals && Object.keys(debug.arbitration_totals).length) {
    rows.push(["Arbitration totals", fmt(debug.arbitration_totals)]);
  }
  if (debug.coherence_corrected_from) {
    rows.push(["Coherence fix", `${debug.coherence_corrected_from} -> ${debug.intent_after_coherence}`]);
  }
  if (debug.parity_note) rows.push(["Note", debug.parity_note]);
  if (debug.failure_collect_cmd) {
    rows.push(["Record failure", debug.failure_collect_cmd]);
  }

  return (
    <details className="mt-2 text-[10px] text-gray-500 border-t border-gray-100 pt-1.5">
      <summary className="cursor-pointer hover:text-blue-600 font-medium">
        Audit trail
      </summary>
      <table className="mt-1 w-full">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td className="pr-2 align-top text-gray-400 whitespace-nowrap">{k}</td>
              <td className="break-all text-gray-600">{v ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────────
function Bubble({ msg }) {
  const isUser = msg.role === "user";
  const showAudit = import.meta.env.DEV && !isUser && msg.debug;
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-2`}>
      {!isUser && (
        <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0 mr-2 mt-0.5">
          <span className="text-white text-xs">AI</span>
        </div>
      )}
      <div
        className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
          isUser
            ? "bg-blue-600 text-white rounded-br-sm"
            : "bg-white border border-gray-200 text-gray-800 rounded-bl-sm shadow-sm"
        }`}
      >
        {isUser ? msg.content : renderMarkdown(msg.content)}
        {showAudit && <ParityAudit debug={msg.debug} />}
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
function newSessionId() {
  return `analytics_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export default function AnalyticsVoiceBot({ activeDashboard = "all" }) {
  const { filters: dashboardFilters } = useAnalyticsFilters();
  const [sessionId, setSessionId] = useState(newSessionId);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! I'm your Analytics Assistant. Ask about dashboard KPIs or specific LMS/CRM data — students, collection, leads, courses, branches, and time ranges. You can type or use the mic",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceDraft, setVoiceDraft] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const transcriptRef = useRef("");
  const silenceTimerRef = useRef(null);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Focus input when opened
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimeout(silenceTimerRef.current);
      stopSpeaking();
      recognitionRef.current?.abort();
    };
  }, []);

  const addMessage = (role, content, debug = null) => {
    setMessages((prev) => [...prev, { role, content, ...(debug ? { debug } : {}) }]);
  };

  const sendQuestion = useCallback(
    async (question) => {
      const q = question.trim();
      if (!q || loading) return;

      setError("");
      setVoiceDraft(false);
      addMessage("user", q);
      setInput("");
      setLoading(true);
      stopSpeaking();

      try {
        const { data } = await axios.post(`${API}/analytics/chat`, {
          question: q,
          dashboard: activeDashboard,
          session_id: sessionId,
          filters: {
            branches: dashboardFilters.branches || [],
            months: dashboardFilters.months || [],
          },
        });

        if (import.meta.env.DEV && data.debug) {
          console.debug("[analytics/chat]", data.debug);
        }

        const answer = data.answer || "Sorry, I couldn't get an answer.";
        addMessage("assistant", answer, data.debug);

        if (autoSpeak) {
          setIsSpeaking(true);
          speak(answer);
          // Estimate speak duration and reset flag
          const dur = Math.max(2000, (answer.split(" ").length / 2.5) * 1000);
          setTimeout(() => setIsSpeaking(false), dur);
        }
      } catch (err) {
        const msg = err.response
          ? "Sorry, I could not answer that right now. Please try again."
          : "Could not reach the analytics service. Make sure the backend is running.";
        setError(msg);
        addMessage("assistant", `⚠️ ${msg}`);
      } finally {
        setLoading(false);
      }
    },
    [loading, activeDashboard, autoSpeak, dashboardFilters, sessionId]
  );

  // ── Voice input ──────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    if (!SpeechRecognition) {
      setError("Your browser doesn't support voice input. Please type instead.");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    stopSpeaking();
    setVoiceDraft(false);
    transcriptRef.current = "";
    clearTimeout(silenceTimerRef.current);

    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    const scheduleFinalize = () => {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        recognitionRef.current?.stop();
      }, VOICE_SILENCE_MS);
    };

    rec.onstart = () => setListening(true);

    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) {
          transcriptRef.current += `${result[0].transcript} `;
        } else {
          interim += result[0].transcript;
        }
      }
      setInput((transcriptRef.current + interim).trim());
      scheduleFinalize();
    };

    rec.onerror = (e) => {
      clearTimeout(silenceTimerRef.current);
      transcriptRef.current = "";
      setListening(false);
      if (e.error !== "no-speech") {
        setError(`Mic error: ${e.error}. Please try again or type.`);
      }
    };

    rec.onend = () => {
      clearTimeout(silenceTimerRef.current);
      const transcript = applyVoiceCorrections(transcriptRef.current.trim());
      transcriptRef.current = "";
      setListening(false);
      if (transcript) {
        setInput(transcript);
        setVoiceDraft(true);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    };

    recognitionRef.current = rec;
    rec.start();
  }, [listening]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuestion(input);
    }
  };

  const handleClose = () => {
    clearTimeout(silenceTimerRef.current);
    stopSpeaking();
    recognitionRef.current?.abort();
    transcriptRef.current = "";
    setListening(false);
    setVoiceDraft(false);
    setOpen(false);
  };

  const handleClear = () => {
    stopSpeaking();
    setSessionId(newSessionId());
    setMessages([
      {
        role: "assistant",
        content:
          "Chat cleared. Ask me anything about the analytics dashboards!",
      },
    ]);
    setError("");
    setVoiceDraft(false);
  };

  return (
    <>
      {/* ── Floating trigger button ── */}
      <button
        onClick={() => (open ? handleClose() : setOpen(true))}
        title="Analytics Voice Assistant"
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-200 ${
          open
            ? "bg-gray-700 hover:bg-gray-600"
            : "bg-blue-600 hover:bg-blue-500 animate-pulse-slow"
        }`}
        style={{ boxShadow: "0 4px 24px rgba(37,99,235,0.45)" }}
      >
        {open ? (
          // X icon
          <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          // Assistant / chat-bot icon
          <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 3h4.5A6.75 6.75 0 0121 9.75v.5A6.75 6.75 0 0114.25 17H13l-3 3v-3H9.75A6.75 6.75 0 013 10.25v-.5A6.75 6.75 0 019.75 3z" />
            <circle cx="9" cy="10" r="1" fill="currentColor" />
            <circle cx="12" cy="10" r="1" fill="currentColor" />
            <circle cx="15" cy="10" r="1" fill="currentColor" />
          </svg>
        )}
      </button>

      {/* ── Chat panel ── */}
      {open && (
        <div
          className="fixed bottom-24 right-6 z-50 w-96 bg-gray-50 rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden"
          style={{ height: "520px", maxHeight: "calc(100vh - 120px)" }}
        >
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 bg-blue-600 flex-shrink-0">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm leading-tight">Analytics Assistant</p>
              <p className="text-blue-200 text-xs truncate">
                {isSpeaking
                  ? "Speaking…"
                  : listening
                  ? "Listening…"
                  : voiceDraft
                  ? "Review your question, then press Send"
                  : "Ask about any dashboard"}
              </p>
            </div>
            {/* Auto-speak toggle */}
            <button
              onClick={() => { setAutoSpeak(v => !v); stopSpeaking(); setIsSpeaking(false); }}
              title={autoSpeak ? "Mute voice replies" : "Enable voice replies"}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                autoSpeak ? "bg-white/20 hover:bg-white/30" : "bg-white/10 hover:bg-white/20"
              }`}
            >
              {autoSpeak ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M12 6v12m-3.536-9.536a5 5 0 000 7.072" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                </svg>
              )}
            </button>
            {/* Clear */}
            <button
              onClick={handleClear}
              title="Clear chat"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            {messages.map((msg, i) => (
              <Bubble key={i} msg={msg} />
            ))}

            {loading && (
              <div className="flex justify-start mb-2">
                <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0 mr-2 mt-0.5">
                  <span className="text-white text-xs">AI</span>
                </div>
                <div className="bg-white border border-gray-200 rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm">
                  <div className="flex gap-1 items-center">
                    <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </div>
            )}

            {error && !loading && (
              <p className="text-xs text-red-500 text-center mt-1 mb-2">{error}</p>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick suggestion chips */}
          {messages.length <= 2 && !loading && (
            <div className="px-3 pb-2 flex gap-1.5 flex-wrap flex-shrink-0">
              {[
                "Total collections this month",
                "Top performing branch",
                "Student enrollment trend",
                "Marketing leads vs conversions",
              ].map((q) => (
                <button
                  key={q}
                  onClick={() => sendQuestion(q)}
                  className="text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-full px-2.5 py-1 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input row */}
          <div className="flex-shrink-0 px-3 py-2.5 border-t border-gray-200 bg-white flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (voiceDraft) setVoiceDraft(false);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask a KPI or database question…"
              rows={1}
              disabled={loading || listening}
              className="flex-1 bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-blue-500 resize-none leading-relaxed disabled:opacity-50"
              style={{ maxHeight: "80px", overflowY: "auto" }}
            />

            {/* Mic button */}
            <button
              onClick={startListening}
              disabled={loading}
              title={listening ? "Stop listening" : "Speak your question (review before sending)"}
              className={`flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                listening
                  ? "bg-red-500 hover:bg-red-600 animate-pulse"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-600"
              } disabled:opacity-40`}
            >
              {listening ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 016 0v6a3 3 0 01-3 3z" />
                </svg>
              )}
            </button>

            {/* Send button */}
            <button
              onClick={() => sendQuestion(input)}
              disabled={!input.trim() || loading || listening}
              className="flex-shrink-0 w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes pulse-slow {
          0%, 100% { box-shadow: 0 4px 24px rgba(37,99,235,0.45); }
          50% { box-shadow: 0 4px 32px rgba(37,99,235,0.75); }
        }
        .animate-pulse-slow { animation: pulse-slow 2.5s ease-in-out infinite; }
      `}</style>
    </>
  );
}
