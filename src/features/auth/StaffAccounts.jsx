import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { API_BASE as API } from "../../config";
import { branchDropdownLabel } from "../analytics/utils/branches";

function authHeaders() {
  const token = sessionStorage.getItem("jk_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function errorMessage(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const message = detail.map((item) => item?.msg).find(Boolean);
    if (message) return message;
  }
  return fallback;
}

export default function StaffAccounts({
  title = "Staff accounts",
  resource = "staff",
  addLabel = "Add staff",
  emptyLabel = "No staff accounts yet",
  addError = "Could not add this staff account.",
  refreshError = "Staff account was added, but the list could not be refreshed.",
  removeError = "Could not remove this staff account.",
  needsCentre = false,
  prepareAuth,
  authHint = 0,
}) {
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [centres, setCentres] = useState([]);
  const [centreId, setCentreId] = useState("");
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const formRef = useRef(null);

  const load = async (headers = authHeaders()) => {
    const { data } = await axios.get(`${API}/auth/${resource}`, { headers });
    setUsers(data.users || []);
  };

  const runAuthorized = async (action) => {
    if (!prepareAuth) {
      await action(authHeaders());
      return;
    }
    const token = await prepareAuth();
    await action({ Authorization: `Bearer ${token}` });
  };

  useEffect(() => {
    if (prepareAuth) return;
    load().catch(() => setUsers([]));
  }, []);

  useEffect(() => {
    if (prepareAuth || !needsCentre) return;
    let cancelled = false;
    axios.get(`${API}/analytics/collection/filters`, { headers: authHeaders() })
      .then(({ data }) => { if (!cancelled) setCentres(data.branches || []); })
      .catch(() => { if (!cancelled) setError("Could not load the centre list."); });
    return () => { cancelled = true; };
  }, [needsCentre, prepareAuth]);

  useEffect(() => {
    if (open) formRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  useEffect(() => {
    if (!open || !prepareAuth) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await prepareAuth();
        if (cancelled || !token) return;
        const headers = { Authorization: `Bearer ${token}` };
        const jobs = [
          load(headers).catch((err) => {
            if (!cancelled) setError(err.response ? errorMessage(err, "Could not load accounts.") : (err.message || "Could not load accounts."));
          }),
        ];
        if (needsCentre) {
          jobs.push(
            axios.get(`${API}/analytics/collection/filters`, { headers }).then(({ data }) => {
              if (!cancelled) setCentres(data.branches || []);
            }).catch((err) => {
              if (!cancelled) setError(err.response ? errorMessage(err, "Could not load the centre list.") : (err.message || "Could not load the centre list."));
            }),
          );
        }
        await Promise.all(jobs);
      } catch (err) {
        if (cancelled || err.code === "NEED_CREDENTIALS") return;
        setError(err.response ? errorMessage(err, "Could not load accounts.") : (err.message || "Could not load accounts."));
      }
    })();
    return () => { cancelled = true; };
  }, [open, authHint]);

  const createUser = async (e) => {
    e.preventDefault();
    const nextUsername = username.trim();
    const nextPassword = password;
    setError("");
    const centre = centres.find((item) => String(item.id) === String(centreId));
    if (!nextUsername || !nextPassword || (needsCentre && !centre)) {
      setError(needsCentre
        ? "Enter a username, a password of at least 8 characters, and a centre."
        : "Enter a username and a password of at least 8 characters.");
      return;
    }
    const body = { username: nextUsername, password: nextPassword };
    if (needsCentre) {
      body.centre_id = centre.id;
      body.centre_name = centre.name;
    }
    setSaving(true);
    try {
      await runAuthorized(async (headers) => {
      await axios.post(
        `${API}/auth/${resource}`,
        body,
        { headers },
      );
      setUsername("");
      setPassword("");
      setCentreId("");
      try {
        await load(headers);
      } catch {
        setError(refreshError);
      }
      });
    } catch (err) {
      setError(err.response ? errorMessage(err, addError) : (err.message || addError));
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (name) => {
    setError("");
    try {
      await runAuthorized(async (headers) => {
        await axios.delete(`${API}/auth/${resource}/${encodeURIComponent(name)}`, { headers });
        await load(headers);
      });
    } catch (err) {
      setError(err.response ? errorMessage(err, removeError) : (err.message || removeError));
    }
  };

  return (
    <div className="px-3 py-3 border-b border-gray-200">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-gray-700"
      >
        {title}
        <span>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <form ref={formRef} onSubmit={createUser} className="space-y-2" autoComplete="off">
            <input
              name="new-account-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              autoComplete="off"
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-gray-900 caret-gray-900"
            />
            <div className="relative">
              <input
                name="new-account-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (8+ characters)"
                autoComplete="off"
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-1.5 pr-12 text-sm text-gray-900 caret-gray-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-blue-600"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {needsCentre && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-300 bg-white">
                {centres.length === 0 && (
                  <p className="px-3 py-2 text-xs text-gray-400">Loading centres…</p>
                )}
                {centres.map((centre) => {
                  const id = String(centre.id);
                  const selected = centreId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCentreId(id)}
                      className={`block w-full px-3 py-1.5 text-left text-sm ${selected ? "bg-blue-600 text-white" : "text-gray-900 hover:bg-blue-50"}`}
                    >
                      {branchDropdownLabel(centre.name)}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              {saving ? "Adding…" : addLabel}
            </button>
          </form>
          {error && <p className="text-red-500 text-[11px]">{error}</p>}
          <ul className="space-y-1">
            {users.length === 0 && <li className="text-gray-400 text-[11px]">{emptyLabel}</li>}
            {users.map((user) => (
              <li key={user.username} className="flex items-center justify-between gap-2 text-xs text-gray-700">
                <span className="truncate">{user.username}{user.centre_name ? ` · ${branchDropdownLabel(user.centre_name)}` : ""}</span>
                <button type="button" onClick={() => removeUser(user.username)} className="text-red-500 hover:text-red-700">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
