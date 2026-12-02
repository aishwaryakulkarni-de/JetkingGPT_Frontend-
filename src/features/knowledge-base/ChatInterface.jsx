import { useState, useRef, useEffect } from "react";
import axios from "axios";
import ReactMarkdown from "react-markdown";
import ChartDisplay from "./ChartDisplay";
import DataTable from "../../shared/DataTable";
import { API_BASE as API } from "../../config";

const WELCOME_MSG = {
  role: "assistant",
  content:
    "Hello! I'm your **Jetking Policy Assistant**  -  ask me anything about HR policies, SOPs, leave, travel, claims, attendance, FCT, LMS, and more.\n\n" +
    "You can ask in plain language, for example:\n" +
    "- I'm a J4 employee travelling to Gujarat  -  what travel am I eligible for?\n" +
    "- What is the maternity leave policy?\n" +
    "- Explain the exit process step by step\n" +
    "- Who is the POSH committee chairperson?\n" +
    "- List all policy documents",
  time: "",
};

function isValidTable(t) {
  return t && Array.isArray(t.columns) && t.columns.length > 0 && Array.isArray(t.rows) && t.rows.length > 0;
}

function MarkdownAnswer({ content }) {
  return (
    <ReactMarkdown
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-relaxed text-gray-800">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-emerald-700">{children}</strong>,
        em: ({ children }) => <em className="italic text-gray-700">{children}</em>,
        ul: ({ children }) => (
          <ul className="list-disc pl-5 mb-3 space-y-2 text-gray-800 marker:text-emerald-600">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal pl-5 mb-3 space-y-2 text-gray-800 marker:text-emerald-600">{children}</ol>
        ),
        li: ({ children }) => <li className="leading-relaxed pl-1">{children}</li>,
        h1: ({ children }) => <h1 className="text-lg font-bold mb-2 mt-1 text-gray-900">{children}</h1>,
        h2: ({ children }) => <h2 className="text-base font-bold mb-2 mt-2 text-gray-900">{children}</h2>,
        h3: ({ children }) => (
          <h3 className="text-sm font-bold mb-2 mt-3 text-emerald-700 uppercase tracking-wide">{children}</h3>
        ),
        hr: () => <hr className="border-gray-200 my-3" />,
        code: ({ children }) => (
          <code className="bg-gray-100 px-1.5 py-0.5 rounded text-emerald-700 text-xs font-mono">{children}</code>
        ),
        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-emerald-600 pl-3 my-2 text-gray-600">{children}</blockquote>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button onClick={copy} title="Copy" className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors">
      {copied ? (
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      )}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

function MessageBubble({ msg, onEdit }) {
  const isUser = msg.role === "user";
  const time = msg.time || "";
  return (
    <div className={`flex gap-3 group/msg ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white ${isUser ? "bg-blue-600" : "bg-emerald-700"}`}>
        {isUser ? "U" : "AI"}
      </div>
      <div className={`${isUser ? "max-w-[80%] items-end" : "flex-1 min-w-0 items-start"} flex flex-col gap-1.5`}>
        <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${isUser ? "bg-blue-600 text-white rounded-tr-sm whitespace-pre-wrap" : "bg-gray-100 text-gray-800 rounded-tl-sm"}`}>
          {isUser ? msg.content : <MarkdownAnswer content={msg.content} />}
        </div>

        {/* Action bar  -  appears on hover */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover/msg:opacity-100 transition-opacity">
          <CopyButton text={msg.content} />
          {isUser && (
            <button
              onClick={() => onEdit(msg.content)}
              title="Edit & resend"
              className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              Edit
            </button>
          )}
        </div>

        {msg.chart && <ChartDisplay chart={msg.chart} />}
        {isValidTable(msg.table) && <DataTable table={msg.table} />}
        {time && <span className="text-gray-400 text-xs px-1">{time}</span>}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3 items-center">
      <div className="w-8 h-8 rounded-full bg-emerald-700 flex items-center justify-center text-xs font-bold text-white">AI</div>
      <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1 items-center">
        {[0, 1, 2].map((i) => (
          <span key={i} className="w-2 h-2 bg-gray-400 rounded-full" style={{ animation: `blink 1.2s ease-in-out ${i * 0.2}s infinite` }} />
        ))}
      </div>
    </div>
  );
}

export default function ChatInterface({ conversation, onUpdate, backendStatus = "ready" }) {
  const initMessages = conversation.messages.length > 0
    ? conversation.messages
    : [{ ...WELCOME_MSG, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }];

  const [messages, setMessages] = useState(initMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Persist messages to parent whenever they change
  useEffect(() => {
    onUpdate(conversation.id, messages);
  }, [messages]);

  const send = async () => {
    const q = input.trim();
    if (!q || loading || backendStatus !== "ready") return;

    const userMsg = {
      role: "user",
      content: q,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const { data } = await axios.post(`${API}/chat`, {
        question: q,
        session_id: conversation.id,
      });
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: data.answer || "I couldn't find a relevant answer.",
        chart: data.chart || null,
        table: isValidTable(data.table) ? data.table : null,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      }]);
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail || "";
      let content;
      if (status === 503 || detail.toLowerCase().includes("loading") || detail.toLowerCase().includes("initialized")) {
        content = "? The agent is still loading documents from S3. Please wait a few seconds and try again  -  the status indicator in the sidebar will turn green when it's ready.";
      } else if (!err.response) {
        content = "?? Cannot reach the backend. Make sure `start.bat` is running and the backend window is open on port 8000.";
      } else {
        content = "Sorry, I could not answer that right now. Please try again.";
      }
      setMessages((prev) => [...prev, {
        role: "assistant",
        content,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const handleEdit = (text) => {
    setInput(text);
    inputRef.current?.focus();
  };

  const isBackendReady = backendStatus === "ready";
  const placeholderText = isBackendReady
    ? "Ask about policies, SOPs, HR rules... (Enter to send, Shift+Enter for newline)"
    : "Please wait  -  loading documents from S3...";

  return (
    <div className="flex flex-col h-full">
      {/* Chat title bar */}
      <div className="px-5 py-3 border-b border-gray-200 bg-gray-50/50 flex-shrink-0">
        <p className="text-gray-600 text-sm font-medium truncate">{conversation.title}</p>
      </div>

      {/* Backend loading banner */}
      {!isBackendReady && (
        <div className={`flex items-center gap-2 px-4 py-2 text-xs font-medium flex-shrink-0 ${
          backendStatus === "offline"
            ? "bg-red-50 text-red-600 border-b border-red-200"
            : "bg-yellow-50 text-yellow-700 border-b border-yellow-200"
        }`}>
          {backendStatus === "offline" ? (
            <>
              <span className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0" />
              Backend is offline  -  run <code className="bg-gray-200/50 px-1 rounded">start.bat</code> to restart
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse flex-shrink-0" />
              Loading policy documents from S3... this takes ~30 seconds on first start. Please wait before asking questions.
            </>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {messages.map((msg, i) => <MessageBubble key={i} msg={msg} onEdit={handleEdit} />)}
        {loading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-200 px-4 py-4 bg-gray-50/80 backdrop-blur flex-shrink-0">
        <div className="flex gap-3 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder={placeholderText}
            rows={2}
            disabled={!isBackendReady}
            className={`flex-1 bg-white border rounded-xl px-4 py-3 text-sm text-gray-800 placeholder-gray-400 resize-none focus:outline-none transition-colors ${
              isBackendReady
                ? "border-gray-300 focus:border-blue-500"
                : "border-gray-200 opacity-50 cursor-not-allowed"
            }`}
          />
          <button
            onClick={send}
            disabled={loading || !input.trim() || !isBackendReady}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-200 disabled:text-gray-400 text-white rounded-xl px-5 py-3 text-sm font-semibold transition-colors flex-shrink-0"
          >
            {loading ? "..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
