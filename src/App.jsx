import { useState, useEffect, useRef } from "react";
import axios from "axios";
import ChatInterface from "./features/knowledge-base/ChatInterface";
import AnalyticsDashboard from "./features/analytics/AnalyticsDashboard";
import StaffAccounts from "./features/auth/StaffAccounts";
import { API_BASE as API } from "./config";
import jetkingLogo from "./assets/jetking-logo.png";

const APP_ROLES = ["superadmin", "admin", "centre_manager", "staff"];

function roleLabel(role) {
  if (role === "admin") return "Admin";
  if (role === "centre_manager") return "Centre Manager";
  if (role === "staff") return "Staff";
  return "Superadmin";
}

function rememberCentre(data) {
  if (data?.centre_id) {
    sessionStorage.setItem("jk_centre_id", String(data.centre_id));
    sessionStorage.setItem("jk_centre_name", data.centre_name || "");
  } else {
    sessionStorage.removeItem("jk_centre_id");
    sessionStorage.removeItem("jk_centre_name");
  }
}

axios.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("jk_token");
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = String(error.config?.url || "");
    if (
      error.response?.status === 401 &&
      sessionStorage.getItem("jk_token") &&
      !url.includes("/auth/login")
    ) {
      clearSession();
      window.location.reload();
    }
    return Promise.reject(error);
  },
);

// ─── Login Page ───────────────────────────────────────────────────────────────
function LoginPage({ onLogin }) {
  const [role, setRole] = useState("superadmin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd]   = useState(false);
  const [error, setError]       = useState("");
  const [shaking, setShaking]   = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await axios.post(`${API}/auth/login`, { username, password });
      if (!APP_ROLES.includes(data.role) || !data.token) {
        setError("This account cannot sign in.");
        setShaking(true);
        setTimeout(() => setShaking(false), 500);
        return;
      }
      if (data.role !== role) {
        setError(`This account is not a ${roleLabel(role)}.`);
        setShaking(true);
        setTimeout(() => setShaking(false), 500);
        return;
      }
      onLogin(data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Invalid username or password.");
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
    }
  };

  return (
    <div className="min-h-screen overflow-y-auto bg-gray-50 py-8 px-4">
      <div className={`mx-auto bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-sm px-8 py-10 ${shaking ? "animate-shake" : ""}`}>
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-blue-200">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h1 className="text-gray-900 font-bold text-xl">Jetking AI Agent</h1>
          <p className="text-gray-400 text-sm mt-0.5">Sign in to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Role</label>
            <select
              value={role}
              onChange={e => { setRole(e.target.value); setError(""); }}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors"
            >
              {APP_ROLES.map((item) => (
                <option key={item} value={item}>{roleLabel(item)}</option>
              ))}
            </select>
          </div>

          {/* Username */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Username</label>
            <input
              type="text"
              value={username}
              onChange={e => { setUsername(e.target.value); setError(""); }}
              placeholder="Enter username"
              autoComplete="username"
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors"
            />
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Password</label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                value={password}
                onChange={e => { setPassword(e.target.value); setError(""); }}
                placeholder="Enter password"
                autoComplete="current-password"
                className="w-full bg-gray-50 border border-gray-300 rounded-lg px-4 py-2.5 pr-10 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPwd(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                tabIndex={-1}
              >
                {showPwd ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <p className="text-red-500 text-xs font-medium flex items-center gap-1.5">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg px-4 py-2.5 text-sm transition-colors mt-2"
          >
            Sign In
          </button>
        </form>
      </div>

      {/* shake keyframe */}
      <style>{`
        @keyframes shake {
          0%,100%{transform:translateX(0)}
          20%{transform:translateX(-8px)}
          40%{transform:translateX(8px)}
          60%{transform:translateX(-6px)}
          80%{transform:translateX(6px)}
        }
        .animate-shake { animation: shake 0.5s ease; }
      `}</style>
    </div>
  );
}

function generateId() {
  return `session_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

function loadConversations() {
  try { return JSON.parse(localStorage.getItem("baa_conversations") || "[]"); }
  catch { return []; }
}

function saveConversations(convs) {
  localStorage.setItem("baa_conversations", JSON.stringify(convs));
}

// ─── Main App (only rendered after login) ────────────────────────────────────
function MainApp({ onLogout, role }) {
  const isStaff = role === "staff";
  const canUpload = role === "superadmin" || role === "admin";
  const canManageAccounts = canUpload;
  const [activeTab, setActiveTab] = useState("knowledge"); // knowledge | analytics
  const [files, setFiles] = useState([]);
  const [status, setStatus] = useState("initializing"); // initializing | ready | offline
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);
  const [csvOpen, setCsvOpen] = useState(true);
  const [chatSearch, setChatSearch] = useState("");
  const [conversations, setConversations] = useState(loadConversations);
  const [activeId, setActiveId] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const fileRef = useRef(null);
  const renameRef = useRef(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchFiles = async () => {
    try {
      const { data } = await axios.get(`${API}/files`);
      setFiles(data.files || []);
    } catch {}
  };

  const checkStatus = async () => {
    try {
      const { data } = await axios.get(`${API}/health`);
      if (data.tables_loaded > 0) setStatus("ready");
      else setStatus("initializing");
    } catch {
      // Backend not yet reachable — keep as "initializing" (not "offline")
      // so the UI shows a friendly loading state instead of error
      setStatus(prev => prev === "ready" ? "offline" : "initializing");
    }
  };

  useEffect(() => {
    if (status === "ready") return; // backend is up — no polling needed

    // Exponential backoff polling:
    //   attempt 1 → wait 3s, attempt 2 → 5s, attempt 3 → 8s, then cap at 12s
    // This prevents flooding the terminal with ECONNREFUSED while S3 loads.
    let attempt = 0;
    let timer;

    const poll = async () => {
      await checkStatus();
      await fetchFiles();
    };

    const schedule = () => {
      const delays = [3000, 5000, 8000, 12000];
      const delay = delays[Math.min(attempt, delays.length - 1)];
      attempt += 1;
      timer = setTimeout(async () => {
        await poll();
        // checkStatus sets status → if now "ready", the useEffect dependency
        // change will kill this effect via cleanup and not reschedule.
        schedule();
      }, delay);
    };

    // First poll after a 3s initial delay (backend needs time to spin up)
    timer = setTimeout(async () => {
      await poll();
      schedule();
    }, 3000);

    return () => clearTimeout(timer);
  }, [status]);

  // Active conversation object
  const activeConv = conversations.find((c) => c.id === activeId) || null;

  const handleNewChat = () => {
    const id = generateId();
    const newConv = { id, title: "New conversation", messages: [], createdAt: Date.now() };
    const updated = [newConv, ...conversations];
    setConversations(updated);
    saveConversations(updated);
    setActiveId(id);
  };

  const handleSelectConv = (id) => setActiveId(id);

  const handleDeleteConv = (id, e) => {
    e.stopPropagation();
    const updated = conversations.filter((c) => c.id !== id);
    setConversations(updated);
    saveConversations(updated);
    if (activeId === id) setActiveId(updated[0]?.id || null);
  };

  const startRename = (id, currentTitle, e) => {
    e.stopPropagation();
    setRenamingId(id);
    setRenameValue(currentTitle);
    setTimeout(() => renameRef.current?.focus(), 50);
  };

  const commitRename = () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (trimmed) {
      const updated = conversations.map((c) =>
        c.id === renamingId ? { ...c, title: trimmed } : c
      );
      setConversations(updated);
      saveConversations(updated);
    }
    setRenamingId(null);
    setRenameValue("");
  };

  const handleRenameKey = (e) => {
    if (e.key === "Enter") commitRename();
    if (e.key === "Escape") { setRenamingId(null); setRenameValue(""); }
  };

  const handleConvUpdate = (id, messages) => {
    setConversations((prev) => {
      const updated = prev.map((c) => {
        if (c.id !== id) return c;
        const firstUserMsg = messages.find((m) => m.role === "user");
        const title = firstUserMsg ? firstUserMsg.content.slice(0, 45) + (firstUserMsg.content.length > 45 ? "…" : "") : c.title;
        return { ...c, title, messages };
      });
      saveConversations(updated);
      return updated;
    });
  };

  const handleUpload = async (file) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await axios.post(`${API}/upload`, form);
      showToast(data.message);
      await fetchFiles();
    } catch (err) {
      showToast(err.response?.data?.detail || "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const filteredConvs = conversations.filter((c) =>
    c.title.toLowerCase().includes(chatSearch.toLowerCase())
  );

  // Auto-create a conversation on first load
  useEffect(() => {
    if (conversations.length === 0) {
      handleNewChat();
    } else if (!activeId) {
      setActiveId(conversations[0].id);
    }
  }, []);

  return (
    <div className="h-screen flex overflow-hidden bg-gray-50 relative">
      {/* ── Sidebar — only for Knowledge Base Agent ── */}
      {activeTab === "knowledge" && <aside className="w-64 h-full min-h-0 flex-shrink-0 bg-white border-r border-gray-200 flex flex-col overflow-hidden">

        {/* Logo */}
        <div className="px-4 py-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <img src={jetkingLogo} alt="Jetking" className="h-10 w-auto flex-shrink-0 object-contain" />
            <div>
              <h1 className="text-gray-900 font-bold text-sm leading-tight">JetkingGPT</h1>
            </div>
          </div>
          {/* Status */}
          <div className={`flex items-center gap-2 text-xs mt-3 ${
            status === "ready" ? "text-emerald-600" : status === "offline" ? "text-red-500" : "text-yellow-600"
          }`}>
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
              status === "ready" ? "bg-emerald-400" : status === "offline" ? "bg-red-400" : "bg-yellow-400 animate-pulse"
            }`} />
            {status === "ready" ? "Agent ready" : status === "offline" ? "Backend offline — run start.bat to restart" : "Loading documents, please wait…"}
          </div>
        </div>

        {/* New Chat button */}
        <div className="px-3 pt-3 pb-2">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg px-3 py-2 text-sm font-semibold transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Chat
          </button>
        </div>

        {/* Search chats */}
        <div className="px-3 pb-2">
          <div className="relative">
            <svg xmlns="http://www.w3.org/2000/svg" className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
            </svg>
            <input
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chats…"
              className="w-full bg-gray-100 border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-gray-700 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        {/* Recent chats list */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
          <p className="text-gray-400 text-xs font-semibold uppercase tracking-wider px-2 mb-1">Recent Chats</p>
          {filteredConvs.length === 0 ? (
            <p className="text-gray-400 text-xs px-2 py-2">No chats yet</p>
          ) : (
            <ul className="space-y-0.5">
              {filteredConvs.map((conv) => (
                <li key={conv.id}>
                  {renamingId === conv.id ? (
                    /* ── Inline rename input ── */
                    <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-gray-200">
                      <input
                        ref={renameRef}
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={handleRenameKey}
                        onBlur={commitRename}
                        className="flex-1 bg-gray-100 border border-blue-500 rounded px-2 py-0.5 text-xs text-gray-900 focus:outline-none"
                      />
                      <button onClick={commitRename} className="text-emerald-600 hover:text-emerald-500 text-xs px-1">✓</button>
                    </div>
                  ) : (
                    <div
                      onClick={() => handleSelectConv(conv.id)}
                      className={`w-full text-left flex items-center gap-2 rounded-lg px-2 py-2 group transition-colors cursor-pointer ${
                        conv.id === activeId ? "bg-blue-100 text-blue-800" : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 flex-shrink-0 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M21 16c0 1.1-.9 2-2 2H7l-4 4V6a2 2 0 012-2h14a2 2 0 012 2v10z" />
                      </svg>
                      <span className="flex-1 text-xs truncate">{conv.title}</span>
                      {/* Action icons — visible on hover */}
                      <span className="hidden group-hover:flex items-center gap-0.5 flex-shrink-0">
                        {/* Rename */}
                        <span
                          onClick={(e) => startRename(conv.id, conv.title, e)}
                          className="flex items-center justify-center w-5 h-5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-900 cursor-pointer"
                          title="Rename"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </span>
                        {/* Delete */}
                        <span
                          onClick={(e) => handleDeleteConv(conv.id, e)}
                          className="flex items-center justify-center w-5 h-5 rounded hover:bg-red-100 text-gray-500 hover:text-red-600 cursor-pointer"
                          title="Delete"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </span>
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex-shrink-0 max-h-[22rem] overflow-y-auto border-t border-gray-200">
        {role === "superadmin" && (
          <StaffAccounts
            title="Admin accounts"
            resource="admins"
            addLabel="Add admin"
            emptyLabel="No admin accounts yet"
            addError="Could not add this admin account."
            refreshError="Admin account was added, but the list could not be refreshed."
            removeError="Could not remove this admin account."
          />
        )}
        {canManageAccounts && (
          <StaffAccounts
            title="Centre managers"
            resource="centre-managers"
            addLabel="Add centre manager"
            emptyLabel="No centre managers yet"
            addError="Could not add this centre manager."
            refreshError="Centre manager was added, but the list could not be refreshed."
            removeError="Could not remove this centre manager."
            needsCentre
          />
        )}
        {canManageAccounts && <StaffAccounts />}
        {/* Files — collapsible */}
        <div>
          <button
            onClick={() => setCsvOpen((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-2.5 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            <span className="font-semibold uppercase tracking-wider">Files ({files.length})</span>
            <svg xmlns="http://www.w3.org/2000/svg" className={`w-3.5 h-3.5 transition-transform ${csvOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {csvOpen && (
            <div className="px-3 pb-2 max-h-48 overflow-y-auto">
              {files.length === 0 ? (
                <p className="text-gray-400 text-xs px-1">No files loaded</p>
              ) : (
                <ul className="space-y-0.5">
                  {files.map((f, i) => {
                    const ext = f.split(".").pop().toLowerCase();
                    const icon = ext === "pdf" ? "🔴" : ext === "docx" ? "🔵" : "📄";
                    const label = ext === "pdf" ? "PDF" : ext === "docx" ? "DOCX" : "CSV";
                    return (
                      <li key={i} className="flex items-center gap-2 text-xs text-gray-600 py-1 px-1 rounded hover:bg-gray-100/50 transition-colors">
                        <span className="flex-shrink-0">{icon}</span>
                        <span className="truncate flex-1">{f}</span>
                        <span className={`flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          ext === "pdf" ? "bg-red-100 text-red-700" :
                          ext === "docx" ? "bg-blue-100 text-blue-700" :
                          "bg-gray-200 text-gray-600"
                        }`}>{label}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Upload button — Superadmin only */}
        {canUpload && <div className="px-3 py-3 border-t border-gray-200">
          <input type="file" ref={fileRef} onChange={async (e) => { const f = e.target.files[0]; if (f) { await handleUpload(f); e.target.value = ""; } }} accept=".csv,.pdf,.docx" className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-900 rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            {uploading ? (
              <><span className="w-3 h-3 border-2 border-gray-400/30 border-t-gray-600 rounded-full animate-spin" />Uploading…</>
            ) : (
              <><span className="text-base">+</span> Upload File</>
            )}
          </button>
          <p className="text-gray-400 text-[10px] text-center mt-1.5">CSV · PDF · DOCX</p>
        </div>}
        </div>
      </aside>}

      {/* ── Main area ── */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top navigation tabs */}
        <nav className="flex-shrink-0 flex items-center gap-1 px-4 py-2 bg-white border-b border-gray-200">
          <button
            onClick={() => setActiveTab("knowledge")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === "knowledge"
                ? "bg-blue-600 text-white"
                : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            Knowledge Base Agent
          </button>
          {!isStaff && <button
            onClick={() => setActiveTab("analytics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === "analytics"
                ? "bg-blue-600 text-white"
                : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Analytics Dashboard
          </button>}
          <span className="ml-auto text-xs font-semibold uppercase tracking-wide text-blue-700 bg-blue-50 border border-blue-100 rounded-full px-3 py-1">
            {roleLabel(role)}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="text-xs font-medium text-gray-500 hover:text-gray-800 px-2 py-1"
          >
            Sign out
          </button>
        </nav>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {(activeTab === "knowledge" || isStaff) ? (
            activeConv ? (
              <ChatInterface
                key={activeConv.id}
                conversation={activeConv}
                onUpdate={handleConvUpdate}
                backendStatus={status}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                Click "New Chat" to start
              </div>
            )
          ) : !isStaff ? (
            <AnalyticsDashboard />
          ) : null}
        </div>
      </main>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-xl shadow-2xl text-sm font-medium transition-all z-50 ${toast.type === "error" ? "bg-red-600 text-white" : "bg-emerald-600 text-white"}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ─── Root — login gate ────────────────────────────────────────────────────────
function readSession() {
  const role = sessionStorage.getItem("jk_role");
  const token = sessionStorage.getItem("jk_token");
  if (APP_ROLES.includes(role) && token) return { role, token };
  return null;
}

function clearSession() {
  sessionStorage.removeItem("jk_authed");
  sessionStorage.removeItem("jk_role");
  sessionStorage.removeItem("jk_token");
  sessionStorage.removeItem("jk_username");
  sessionStorage.removeItem("jk_centre_id");
  sessionStorage.removeItem("jk_centre_name");
}

export default function App() {
  const [session, setSession] = useState(readSession);

  useEffect(() => {
    const token = sessionStorage.getItem("jk_token");
    if (!token) return;
    axios.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => {
        if (!APP_ROLES.includes(data.role)) {
          clearSession();
          setSession(null);
        } else {
          sessionStorage.setItem("jk_role", data.role);
          rememberCentre(data);
          setSession({ role: data.role, token });
        }
      })
      .catch((err) => {
        if (err.response?.status === 401) {
          clearSession();
          setSession(null);
        }
      });
  }, []);

  const handleLogin = (next) => {
    sessionStorage.setItem("jk_authed", "1");
    sessionStorage.setItem("jk_role", next.role);
    sessionStorage.setItem("jk_token", next.token);
    sessionStorage.setItem("jk_username", next.username);
    rememberCentre(next);
    setSession({ role: next.role, token: next.token });
  };

  const handleLogout = () => {
    clearSession();
    setSession(null);
  };

  if (!session) return <LoginPage onLogin={handleLogin} />;
  return <MainApp onLogout={handleLogout} role={session.role} />;
}
