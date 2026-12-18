import { useEffect, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch, clearAuthSession, getStoredUser, getToken } from "../lib/api";
import "./AppShell.css";

type NavItem = {
  path: string;
  label: string;
  icon: string;
};

const NAV_ITEMS: NavItem[] = [
  { path: "/dashboard", label: "Dashboard", icon: "📊" },
  { path: "/academic-planner", label: "Academic Planner", icon: "📚" },
  { path: "/timetable", label: "Timetable", icon: "🗓️" },
  { path: "/exams-calendar", label: "Exams & Calendar", icon: "📅" },
  { path: "/focus-mode", label: "Focus Mode", icon: "⏱️" },
  { path: "/ai-assistant", label: "AI Assistant", icon: "✨" },
  { path: "/study-buddy", label: "Study Buddy", icon: "🐼" },
  { path: "/profile", label: "Profile", icon: "👤" },
  { path: "/settings", label: "Settings", icon: "⚙️" },
];

type AppShellProps = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  children: ReactNode;
};

type StoredUser = {
  name?: string;
  email?: string;
  studyBuddy?: string;
};

type LiveNotification = {
  id: string;
  icon: string;
  title: string;
  body: string;
  urgent?: boolean;
};

async function fireBrowserNotification(title: string, body: string, tag?: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js").catch(() => null);
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/favicon.svg",
          badge: "/favicon.svg",
          tag: tag || `aven-${Date.now()}`,
        });
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor
  }
  try {
    new Notification(title, { body, icon: "/favicon.svg", tag });
    return true;
  } catch {
    return false;
  }
}

export default function AppShell({
  title,
  subtitle,
  eyebrow = "AVEN WORKSPACE",
  actions,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveNotifications, setLiveNotifications] = useState<LiveNotification[]>([]);
  const [notifFeedback, setNotifFeedback] = useState("");
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );
  const currentPath = window.location.pathname;
  const user = getStoredUser<StoredUser>();
  const personalAvatar = localStorage.getItem("personalAvatar");
  const pushEnabled =
    localStorage.getItem("pushNotificationsEnabled") === "true";

  const initials = (user?.name || "A")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;

    const loadAlerts = async () => {
      try {
        const [summary, tasks, examRes] = await Promise.all([
          apiFetch<{
            todaysClasses?: Array<{
              _id: string;
              subject: string;
              startTime: string;
              endTime: string;
              room?: string;
            }>;
          }>("/api/dashboard/summary").catch(() => ({ todaysClasses: [] })),
          apiFetch<
            Array<{
              _id: string;
              title: string;
              deadline: string;
              status?: string;
            }>
          >("/api/tasks").catch(() => []),
          apiFetch<{
            exams?: Array<{
              _id: string;
              subject: string;
              examType?: string;
              examDate: string;
              startTime: string;
              status?: string;
            }>;
          }>("/api/academic/exams").catch(() => ({ exams: [] })),
        ]);

        if (cancelled) return;

        const alerts: LiveNotification[] = [];
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        for (const ex of examRes.exams || []) {
          if (ex.status === "completed") continue;
          const [y, m, d] = ex.examDate.split("-").map(Number);
          if (!y || !m || !d) continue;
          const dayStart = new Date(y, m - 1, d);
          const diffDays = Math.round((dayStart.getTime() - todayStart.getTime()) / 86400000);
          if (diffDays >= 0 && diffDays <= 3) {
            alerts.push({
              id: `exam-${ex._id}`,
              icon: diffDays === 0 ? "🔴" : "📝",
              title: diffDays === 0 ? `Exam Today: ${ex.subject}` : `Upcoming Exam (${diffDays}d): ${ex.subject}`,
              body: `${ex.examType || "Exam"} · ${ex.examDate} at ${ex.startTime}`,
              urgent: diffDays <= 1,
            });
          }
        }

        for (const t of tasks) {
          if (t.status === "completed") continue;
          const d = new Date(t.deadline);
          if (Number.isNaN(d.getTime())) continue;
          const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          const diffDays = Math.round((dayStart.getTime() - todayStart.getTime()) / 86400000);
          if (diffDays <= 1) {
            alerts.push({
              id: `task-${t._id}`,
              icon: diffDays <= 0 ? "🔴" : "🟠",
              title: diffDays < 0 ? `Overdue: ${t.title}` : diffDays === 0 ? `Due Today: ${t.title}` : `Due Tomorrow: ${t.title}`,
              body: `Task deadline: ${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`,
              urgent: diffDays <= 0,
            });
          }
        }

        const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        for (const cls of summary.todaysClasses || []) {
          if (cls.endTime >= nowHHMM) {
            alerts.push({
              id: `cls-${cls._id}`,
              icon: "🗓️",
              title: `Today's Class: ${cls.subject}`,
              body: `${cls.startTime}–${cls.endTime}${cls.room ? ` · ${cls.room}` : ""}`,
              urgent: false,
            });
          }
        }

        setLiveNotifications(alerts);

        // Fire browser notification once per day for urgent alerts when permitted
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          const urgentAlerts = alerts.filter((a) => a.urgent);
          for (const alert of urgentAlerts.slice(0, 2)) {
            const seenKey = `aven_notified_${alert.id}_${now.toISOString().slice(0, 10)}`;
            if (!sessionStorage.getItem(seenKey)) {
              sessionStorage.setItem(seenKey, "1");
              void fireBrowserNotification(alert.title, alert.body, seenKey);
            }
          }
        }
      } catch {
        // Non-blocking
      }
    };

    void loadAlerts();
    return () => {
      cancelled = true;
    };
  }, [currentPath]);

  // Live 30-second Class Reminder Engine (1 hr before first class + 10-min intervals + 10m before each class)
  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    let todaysClasses: Array<{
      _id: string;
      subject: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      room?: string;
    }> = [];

    const readTimingPrefs = () => {
      try {
        const rawPrefs = localStorage.getItem("appPreferences");
        const parsed = rawPrefs ? JSON.parse(rawPrefs) : {};
        const n = parsed?.notifications || {};
        const userRaw = localStorage.getItem("user");
        const userObj = userRaw ? JSON.parse(userRaw) : {};
        const ns = userObj?.notificationSettings || {};
        return {
          enabled: n.classRemindersEnabled ?? ns.enabled ?? true,
          firstLead: Number(n.firstClassLeadMinutes ?? ns.firstClassLeadMinutes ?? 60),
          classLead: Number(n.classLeadMinutes ?? ns.classLeadMinutes ?? 10),
          repeat10: n.repeatEvery10MinFirstClass ?? ns.repeatEvery10MinFirstClass ?? true,
        };
      } catch {
        return { enabled: true, firstLead: 60, classLead: 10, repeat10: true };
      }
    };

    const checkClassReminders = () => {
      if (cancelled || !todaysClasses.length) return;
      const prefs = readTimingPrefs();
      if (!prefs.enabled) return;

      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      for (let i = 0; i < todaysClasses.length; i++) {
        const cls = todaysClasses[i];
        const isFirst = i === 0;
        const [sh, sm] = cls.startTime.split(":").map(Number);
        if (!Number.isFinite(sh) || !Number.isFinite(sm)) continue;
        const diff = sh * 60 + sm - nowMinutes;
        if (diff <= 0) continue;

        let trigger = false;
        if (isFirst) {
          if (prefs.firstLead > 0 && diff === prefs.firstLead) trigger = true;
          else if (
            prefs.repeat10 &&
            prefs.firstLead > 0 &&
            diff < prefs.firstLead &&
            diff >= prefs.classLead &&
            diff % 10 === 0
          ) {
            trigger = true;
          } else if (prefs.classLead > 0 && diff === prefs.classLead) {
            trigger = true;
          }
        } else if (prefs.classLead > 0 && diff === prefs.classLead) {
          trigger = true;
        }

        if (!trigger) continue;
        const dedupeKey = `aven_cls_${todayKey}_${cls._id}_${diff}m`;
        if (localStorage.getItem(dedupeKey)) continue;
        localStorage.setItem(dedupeKey, "1");

        const label = diff >= 60 ? `${Math.round(diff / 60)} hr` : `${diff} min`;
        void fireBrowserNotification(
          `${isFirst ? "First Class" : "Next Class"} in ${label}: ${cls.subject}`,
          `${cls.startTime}–${cls.endTime}${cls.room ? ` · Room ${cls.room}` : ""}`,
          dedupeKey
        );
      }
    };

    const initClasses = async () => {
      try {
        const data = await apiFetch<{
          classes?: Array<{
            _id: string;
            subject: string;
            dayOfWeek: number;
            startTime: string;
            endTime: string;
            room?: string;
          }>;
        }>("/api/timetable");
        if (cancelled) return;
        const day = new Date().getDay();
        todaysClasses = (data.classes || [])
          .filter((c) => c.dayOfWeek === day)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        checkClassReminders();
      } catch {
        // Non-blocking
      }
    };

    void initClasses();
    const timer = window.setInterval(checkClassReminders, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [currentPath]);

  const subscribeWebPush = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const keyData = await apiFetch<{ publicKey?: string }>("/api/timetable/push/public-key");
    if (!keyData.publicKey) return false;

    const padding = "=".repeat((4 - (keyData.publicKey.length % 4)) % 4);
    const base64 = (keyData.publicKey + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = window.atob(base64);
    const applicationServerKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));

    // Re-subscribe cleanly so old VAPID subscriptions are replaced
    const existing = await registration.pushManager.getSubscription();
    if (existing) {
      await existing.unsubscribe().catch(() => {});
    }
    const sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
    await apiFetch("/api/timetable/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    return true;
  };

  const enableQuickNotifications = async () => {
    setNotifFeedback("");
    try {
      if (!("Notification" in window)) {
        setNotifFeedback("Browser notifications are not supported here.");
        return;
      }
      const perm = await Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === "granted") {
        localStorage.setItem("pushNotificationsEnabled", "true");
        await subscribeWebPush().catch(() => false);
        new Notification("AVEN Notifications Enabled", {
          body: "You will now receive class, exam, and deadline reminders!",
          icon: "/favicon.svg",
        });
        setNotifFeedback("Notifications enabled and synced!");
      } else {
        setNotifFeedback("Permission blocked. Allow notifications in browser site settings.");
      }
    } catch {
      setNotifFeedback("Could not enable notifications.");
    }
  };

  const sendTestNotification = async () => {
    setNotifFeedback("");
    try {
      if (!("Notification" in window)) {
        setNotifFeedback("Notifications are not supported in this browser.");
        return;
      }
      if (Notification.permission !== "granted") {
        await enableQuickNotifications();
        return;
      }
      const shown = await fireBrowserNotification(
        "AVEN Test Notification 🔔",
        liveNotifications[0]
          ? `${liveNotifications[0].title} — ${liveNotifications[0].body}`
          : "Notifications are working properly on your browser!",
        `aven-test-${Date.now()}`
      );
      await subscribeWebPush().catch(() => false);
      await apiFetch("/api/timetable/push/test", { method: "POST" }).catch(() => null);
      setNotifFeedback(
        shown
          ? "Test notification sent! Check your system notification tray."
          : "Browser blocked popup — check Site Settings → Notifications → Allow."
      );
    } catch {
      setNotifFeedback("Test notification sent locally.");
    }
  };

  const navigate = (path: string) => {
    setMobileMenuOpen(false);
    window.location.href = path;
  };

  const handleLogout = () => {
    clearAuthSession();
    window.location.href = "/";
  };

  return (
    <div className="aven-shell">
      {/* Desktop / Mobile Sidebar */}
      <aside
        className={`aven-sidebar ${mobileMenuOpen ? "open" : ""}`}
        aria-label="Primary navigation"
      >
        <div className="aven-sidebar-top">
          <button
            type="button"
            className="aven-brand"
            onClick={() => navigate("/dashboard")}
          >
            <span className="aven-brand-mark">A</span>
            <span className="aven-brand-text">
              <strong>AVEN</strong>
              <small>Student Platform</small>
            </span>
          </button>

          <button
            type="button"
            className="aven-mobile-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>

        <nav className="aven-nav">
          {NAV_ITEMS.map((item) => {
            const isActive = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                className={`aven-nav-item ${isActive ? "active" : ""}`}
                onClick={() => navigate(item.path)}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="aven-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="aven-sidebar-footer">
          <div className="aven-user-chip">
            <div className="aven-user-avatar">
              {personalAvatar ? (
                <img src={personalAvatar} alt={user?.name || "Student"} />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="aven-user-meta">
              <strong>{user?.name || "Student"}</strong>
              <small>{user?.email || "AVEN Member"}</small>
            </div>
          </div>

          <button
            type="button"
            className="aven-logout-btn"
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div
          className="aven-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Content Area */}
      <div className="aven-main-wrap">
        <header className="aven-topbar">
          <div className="aven-topbar-left">
            <button
              type="button"
              className="aven-hamburger"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>

            <div>
              <span className="aven-eyebrow">{eyebrow}</span>
              <h1 className="aven-page-title">{title}</h1>
              {subtitle && <p className="aven-page-subtitle">{subtitle}</p>}
            </div>
          </div>

          <div className="aven-topbar-right">
            {actions}

            <div className="aven-notif-wrap">
              <button
                type="button"
                className="aven-notif-btn"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <span>🔔</span>
                {liveNotifications.length > 0 ? (
                  <span
                    style={{
                      position: "absolute",
                      top: "-4px",
                      right: "-4px",
                      minWidth: "18px",
                      height: "18px",
                      padding: "0 5px",
                      borderRadius: "999px",
                      background: "#D8221F",
                      color: "#FFFFFF",
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {liveNotifications.length}
                  </span>
                ) : (
                  <span
                    className={`aven-notif-dot ${
                      pushEnabled ? "active" : ""
                    }`}
                  />
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    className="aven-notif-popover"
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                    role="dialog"
                    aria-label="Notifications"
                  >
                    <div className="aven-notif-header">
                      <strong>Notifications</strong>
                      <span
                        className={
                          pushEnabled ? "aven-badge-green" : "aven-badge-gold"
                        }
                      >
                        {pushEnabled ? "Push Active" : "Push Off"}
                      </span>
                    </div>

                    <div className="aven-notif-list">
                      {liveNotifications.length > 0 ? (
                        liveNotifications.slice(0, 6).map((item) => (
                          <div
                            className="aven-notif-item"
                            key={item.id}
                            style={
                              item.urgent
                                ? { borderLeft: "3px solid #D8221F", paddingLeft: "8px" }
                                : undefined
                            }
                          >
                            <span className="aven-notif-icon">{item.icon}</span>
                            <div>
                              <strong style={item.urgent ? { color: "#D8221F" } : undefined}>
                                {item.title}
                              </strong>
                              <p>{item.body}</p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="aven-notif-item">
                          <span className="aven-notif-icon">✅</span>
                          <div>
                            <strong>All caught up</strong>
                            <p>No urgent deadlines or remaining classes today.</p>
                          </div>
                        </div>
                      )}

                      {browserPermission !== "granted" ? (
                        <button
                          type="button"
                          className="aven-btn-secondary"
                          style={{ width: "100%", marginTop: "6px", fontSize: "0.82rem" }}
                          onClick={() => void enableQuickNotifications()}
                        >
                          🔔 Allow Browser Notifications
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="aven-btn-secondary"
                          style={{ width: "100%", marginTop: "6px", fontSize: "0.82rem" }}
                          onClick={() => void sendTestNotification()}
                        >
                          🔔 Send Test Notification
                        </button>
                      )}
                      {notifFeedback && (
                        <p style={{ margin: "6px 0 0", fontSize: "0.78rem", color: "var(--aven-blue)" }}>
                          {notifFeedback}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="aven-notif-footer-btn"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate("/settings");
                      }}
                    >
                      Manage Notification Settings →
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="aven-content">{children}</main>
      </div>
    </div>
  );
}
