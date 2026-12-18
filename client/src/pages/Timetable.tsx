
import { useEffect, useState, type ChangeEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import AppShell from "../components/AppShell";
import { apiFetch } from "../lib/api";
import "./timetable.css";

type ClassItem = {
  _id?: string;
  clientKey?: string;
  subject: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  faculty: string;
};

const dayNames = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday",
];

function base64ToBytes(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);

  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export default function Timetable() {
  const prefersReducedMotion = useReducedMotion();
  const [file, setFile] = useState<File | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void loadTimetable();
    // Load the student's saved timetable whenever this page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function request(
    path: string,
    options: RequestInit = {}
  ) {
    return apiFetch<{
      classes?: ClassItem[];
      totalClasses?: number;
      message?: string;
      publicKey?: string;
      deliveredToPushService?: number;
    }>(`/api/timetable${path}`, {
      ...options,
      timeoutMs: 60000,
    });
  }

  async function loadTimetable() {
    try {
      const data = await request("");
      setClasses(data.classes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load timetable.");
    }
  }

  async function uploadTimetable() {
    if (!file) {
      setError("Choose a timetable file first.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const form = new FormData();
      form.append("document", file);

      const data = await request("/upload", {
        method: "POST",
        body: form,
      });

      setClasses(data.classes || []);
      setMessage(
  `Successfully processed and saved ${data.totalClasses ?? data.classes?.length ?? 0} classes.`
);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }
 function addClass() {
  setClasses((previous) => [
    ...previous,
    {
      clientKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      subject: "",
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "10:00",
      room: "",
      faculty: "",
    },
  ]);

  setError("");
  setMessage("New class added. Fill in the details and save.");
}
  function updateClass(
    index: number,
    field: keyof ClassItem,
    value: string
  ) {
    setClasses((previous) =>
      previous.map((item, i) =>
        i === index
          ? {
              ...item,
              [field]: field === "dayOfWeek" ? Number(value) : value,
            }
          : item
      )
    );
  }

  async function saveTimetable() {
    const invalidClass = classes.some((item) => {
  return (
    !item.subject.trim() ||
    !item.startTime ||
    !item.endTime ||
    item.startTime >= item.endTime
  );
});

if (invalidClass) {
  setError(
    "Please enter each subject and valid start/end times. End time must be after start time."
  );
  return;
}
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const data = await request("", {
        method: "PUT",
        body: JSON.stringify({ classes }),
      });

      setClasses(data.classes || []);
      setMessage("Timetable saved. Class reminders are scheduled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save timetable.");
    } finally {
      setLoading(false);
    }
  }

  async function enableNotifications() {
    setError("");
    setMessage("");

    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error("Push notifications are not supported in this browser.");
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Allow notifications in browser settings to continue.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const keyData = await request("/push/public-key");
      if (!keyData.publicKey) {
        throw new Error("Push public key is missing.");
      }

      let subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe().catch(() => {});
      }

      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64ToBytes(keyData.publicKey),
      });

      await request("/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });

      setMessage("Class push notifications enabled on this browser.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable notifications.");
    }
  }

  async function testNotification() {
    try {
      const data = await request("/push/test", { method: "POST" });
      setMessage(
        `Test push request sent. Push service accepted: ${data.deliveredToPushService}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test notification failed.");
    }
  }

  return (
    <AppShell
      title="Timetable & Reminders"
      eyebrow="WEEKLY CLASS SCHEDULE"
      subtitle="Upload your college timetable, verify each class, and get reminders 15 minutes before it starts."
    >
      <div className="timetable-layout">
        <motion.section
          className="aven-card timetable-section"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <span className="timetable-eyebrow">STEP 01</span>
          <h2>Upload timetable file</h2>
          <p className="timetable-sub">
            Supported formats: PDF, PPTX, DOCX, TXT, CSV, PNG, JPG, JPEG, or WEBP (up to 10 MB).
          </p>
          <div className="timetable-upload-row">
            <input
              type="file"
              accept=".pdf,.pptx,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/csv,image/png,image/jpeg,image/webp"
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setFile(event.target.files?.[0] || null)
              }
            />
            <button
              type="button"
              className="aven-btn-primary"
              disabled={loading || !file}
              onClick={uploadTimetable}
            >
              {loading ? "Processing..." : "Extract Classes"}
            </button>
          </div>
          {file && <p className="timetable-file-name">Selected: {file.name}</p>}
        </motion.section>

        <motion.section
          className="aven-card timetable-section"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06 }}
        >
          <div className="timetable-section-heading">
            <div>
              <span className="timetable-eyebrow">STEP 02</span>
              <h2>Review your weekly classes</h2>
              <p className="timetable-sub">
                Check your subjects, timings, rooms, and faculty before saving.
              </p>
            </div>
            <span className="aven-badge-gold">
              {classes.length} {classes.length === 1 ? "class" : "classes"}
            </span>
          </div>

          <div className="timetable-toolbar">
            <button
              type="button"
              className="aven-btn-secondary"
              onClick={() => {
                addClass();
                setViewMode("list");
              }}
              disabled={loading}
            >
              <span>＋</span> Add Class Manually
            </button>

            <button
              type="button"
              className="aven-btn-secondary"
              onClick={loadTimetable}
              disabled={loading}
            >
              {loading ? "Loading..." : "↻ Load Saved Timetable"}
            </button>

            {classes.length > 0 && (
              <div className="timetable-view-toggle" role="group" aria-label="Timetable view mode">
                <button
                  type="button"
                  className={viewMode === "grid" ? "active" : ""}
                  onClick={() => setViewMode("grid")}
                >
                  📅 Weekly Grid
                </button>
                <button
                  type="button"
                  className={viewMode === "list" ? "active" : ""}
                  onClick={() => setViewMode("list")}
                >
                  ✏️ Edit List
                </button>
              </div>
            )}
          </div>

          {classes.length === 0 ? (
            <div className="timetable-empty">
              <span className="timetable-empty-icon">🗓️</span>
              <h3>No classes added yet</h3>
              <p>
                Upload a timetable above, add a class manually, or load your
                previously saved timetable.
              </p>
            </div>
          ) : viewMode === "grid" ? (
            <div className="timetable-weekly-grid">
              {[1, 2, 3, 4, 5, 6, 0]
                .filter((day) => day !== 0 || classes.some((c) => c.dayOfWeek === 0))
                .map((dayNum) => {
                  const dayClasses = classes
                    .filter((c) => c.dayOfWeek === dayNum)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));

                  return (
                    <div className="timetable-day-column" key={dayNum}>
                      <div className="timetable-day-header">
                        <strong>{dayNames[dayNum]}</strong>
                        <span>{dayClasses.length}</span>
                      </div>

                      {dayClasses.length === 0 ? (
                        <p className="timetable-day-empty">No classes</p>
                      ) : (
                        <div className="timetable-day-slots">
                          {dayClasses.map((cls, idx) => (
                            <div
                              className="timetable-slot-card"
                              key={cls._id || cls.clientKey || `${dayNum}-${idx}`}
                            >
                              <div className="timetable-slot-time">
                                {cls.startTime} – {cls.endTime}
                              </div>
                              <strong className="timetable-slot-subject">
                                {cls.subject || "Untitled"}
                              </strong>
                              <div className="timetable-slot-meta">
                                {cls.room && <span>📍 {cls.room}</span>}
                                {cls.faculty && <span>👤 {cls.faculty}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="timetable-class-list">
              {classes.map((item, index) => (
                <article
                  className="timetable-class-card"
                  key={item._id || item.clientKey || `class-${index}`}
                >
                  <div className="timetable-card-top">
                    <span className="timetable-class-number">
                      CLASS {String(index + 1).padStart(2, "0")}
                    </span>
                    <button
                      type="button"
                      className="timetable-remove-button"
                      onClick={() =>
                        setClasses((previous) =>
                          previous.filter((_, i) => i !== index)
                        )
                      }
                      aria-label={`Remove ${item.subject || "class"}`}
                    >
                      Remove class
                    </button>
                  </div>

                  <div className="timetable-fields-grid">
                    <label className="timetable-field timetable-subject-field">
                      <span>Subject</span>
                      <input
                        value={item.subject}
                        placeholder="e.g. Data Structures"
                        onChange={(e) =>
                          updateClass(index, "subject", e.target.value)
                        }
                      />
                    </label>

                    <label className="timetable-field">
                      <span>Day</span>
                      <select
                        value={item.dayOfWeek}
                        onChange={(e) =>
                          updateClass(index, "dayOfWeek", e.target.value)
                        }
                      >
                        {dayNames.map((day, number) => (
                          <option value={number} key={day}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="timetable-field">
                      <span>Start time</span>
                      <input
                        type="time"
                        value={item.startTime}
                        onChange={(e) =>
                          updateClass(index, "startTime", e.target.value)
                        }
                      />
                    </label>

                    <label className="timetable-field">
                      <span>End time</span>
                      <input
                        type="time"
                        value={item.endTime}
                        onChange={(e) =>
                          updateClass(index, "endTime", e.target.value)
                        }
                      />
                    </label>

                    <label className="timetable-field">
                      <span>Room</span>
                      <input
                        value={item.room || ""}
                        placeholder="Room / lab"
                        onChange={(e) =>
                          updateClass(index, "room", e.target.value)
                        }
                      />
                    </label>

                    <label className="timetable-field">
                      <span>Faculty</span>
                      <input
                        value={item.faculty || ""}
                        placeholder="Faculty name"
                        onChange={(e) =>
                          updateClass(index, "faculty", e.target.value)
                        }
                      />
                    </label>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="timetable-save-row">
            <span className="timetable-save-hint">
              Review every class before saving.
            </span>
            <button
              type="button"
              className="aven-btn-primary"
              disabled={loading || classes.length === 0}
              onClick={saveTimetable}
            >
              ✓ Save Verified Timetable
            </button>
          </div>
        </motion.section>

        <motion.section
          className="aven-card timetable-section"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12 }}
        >
          <div className="timetable-section-heading">
            <div>
              <span className="timetable-eyebrow">STEP 03</span>
              <h2>Enable 15-minute reminders</h2>
              <p className="timetable-sub">
                Receive a browser notification before each scheduled class.
              </p>
            </div>
            <span className="aven-badge-green">Web Push</span>
          </div>

          <div className="timetable-reminder-note">
            <strong>Stay on schedule</strong>
            <p>
              Allow browser notifications and keep the backend server running for
              scheduled reminders.
            </p>
          </div>

          <div className="timetable-reminder-actions">
            <button
              type="button"
              className="aven-btn-primary"
              onClick={enableNotifications}
            >
              Enable Push Notifications
            </button>
            <button
              type="button"
              className="aven-btn-secondary"
              onClick={testNotification}
            >
              Send Test Notification
            </button>
          </div>
        </motion.section>

        {message && (
          <p className="aven-alert-success" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="aven-alert-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </AppShell>
  );
}
