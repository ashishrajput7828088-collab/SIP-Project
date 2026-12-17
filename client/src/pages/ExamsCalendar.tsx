import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import AppShell from "../components/AppShell";
import { apiFetch } from "../lib/api";
import "./ExamsCalendar.css";

type ExamItem = {
  _id: string;
  subject: string;
  examType: string;
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  notes: string;
  status: "upcoming" | "completed";
};

type CalendarEventItem = {
  _id: string;
  title: string;
  startDate: string;
  endDate: string;
  category: "holiday" | "exam" | "semester" | "event" | "deadline" | "other";
  description: string;
};

function getUrgency(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return { level: "normal", label: "" };
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { level: "critical", label: "Passed" };
  if (diff === 0) return { level: "critical", label: "Today!" };
  if (diff === 1) return { level: "high", label: "Tomorrow" };
  if (diff <= 3) return { level: "soon", label: `${diff}d left` };
  return { level: "normal", label: `${diff}d left` };
}

export default function ExamsCalendar() {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<"exams" | "calendar">("exams");

  // Exams state
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examFile, setExamFile] = useState<File | null>(null);
  const [examSubject, setExamSubject] = useState("");
  const [examType, setExamType] = useState("Mid-Sem");
  const [examDate, setExamDate] = useState("");
  const [examStart, setExamStart] = useState("10:00");
  const [examEnd, setExamEnd] = useState("13:00");
  const [examRoom, setExamRoom] = useState("");

  // Academic Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [calendarFile, setCalendarFile] = useState<File | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [eventCategory, setEventCategory] =
    useState<CalendarEventItem["category"]>("event");
  const [eventDesc, setEventDesc] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAll = async () => {
    try {
      const [exRes, evRes] = await Promise.all([
        apiFetch<{ exams?: ExamItem[] }>("/api/academic/exams"),
        apiFetch<{ events?: CalendarEventItem[] }>("/api/academic/events"),
      ]);
      setExams(exRes.exams || []);
      setEvents(evRes.events || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load academic data.");
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const uploadExamSheet = async () => {
    if (!examFile) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.append("document", examFile);
      const data = await apiFetch<{ message?: string; exams?: ExamItem[] }>(
        "/api/academic/exams/upload",
        { method: "POST", body: form, timeoutMs: 60000 }
      );
      setMessage(data.message || "Exam timetable extracted and saved.");
      setExamFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exam upload failed.");
    } finally {
      setLoading(false);
    }
  };

  const addExamManual = async (e: FormEvent) => {
    e.preventDefault();
    if (!examSubject.trim() || !examDate) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const data = await apiFetch<{ exam: ExamItem }>("/api/academic/exams", {
        method: "POST",
        body: JSON.stringify({
          subject: examSubject.trim(),
          examType,
          examDate,
          startTime: examStart,
          endTime: examEnd,
          room: examRoom.trim(),
        }),
      });
      setExams((prev) => [...prev, data.exam].sort((a, b) => a.examDate.localeCompare(b.examDate)));
      setExamSubject("");
      setExamRoom("");
      setMessage("Exam added to your schedule.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add exam.");
    } finally {
      setLoading(false);
    }
  };

  const toggleExamStatus = async (item: ExamItem) => {
    const next = item.status === "completed" ? "upcoming" : "completed";
    try {
      const data = await apiFetch<{ exam: ExamItem }>(`/api/academic/exams/${item._id}`, {
        method: "PUT",
        body: JSON.stringify({ status: next }),
      });
      setExams((prev) => prev.map((e) => (e._id === item._id ? data.exam : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update exam.");
    }
  };

  const deleteExam = async (id: string) => {
    try {
      await apiFetch(`/api/academic/exams/${id}`, { method: "DELETE" });
      setExams((prev) => prev.filter((e) => e._id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete exam.");
    }
  };

  const uploadCalendarFile = async () => {
    if (!calendarFile) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.append("document", calendarFile);
      const data = await apiFetch<{ message?: string }>(
        "/api/academic/events/upload",
        { method: "POST", body: form, timeoutMs: 60000 }
      );
      setMessage(data.message || "Academic calendar extracted and saved.");
      setCalendarFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calendar upload failed.");
    } finally {
      setLoading(false);
    }
  };

  const addEventManual = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventStart) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const data = await apiFetch<{ event: CalendarEventItem }>("/api/academic/events", {
        method: "POST",
        body: JSON.stringify({
          title: eventTitle.trim(),
          startDate: eventStart,
          endDate: eventEnd || eventStart,
          category: eventCategory,
          description: eventDesc.trim(),
        }),
      });
      setEvents((prev) => [...prev, data.event].sort((a, b) => a.startDate.localeCompare(b.startDate)));
      setEventTitle("");
      setEventDesc("");
      setMessage("Academic event saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add event.");
    } finally {
      setLoading(false);
    }
  };

  const deleteEvent = async (id: string) => {
    try {
      await apiFetch(`/api/academic/events/${id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((e) => e._id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete event.");
    }
  };

  return (
    <AppShell
      title="Exams & Academic Calendar"
      eyebrow="DATESHEET & FULL-YEAR PLANNER"
      subtitle="Upload your exam timetable or full-year academic calendar — AI extracts every date automatically."
    >
      <div className="excal-layout">
        <div className="excal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "exams"}
            className={activeTab === "exams" ? "active" : ""}
            onClick={() => {
              setActiveTab("exams");
              setMessage("");
              setError("");
            }}
          >
            📝 Exam Timetable ({exams.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "calendar"}
            className={activeTab === "calendar" ? "active" : ""}
            onClick={() => {
              setActiveTab("calendar");
              setMessage("");
              setError("");
            }}
          >
            📅 Full-Year Academic Calendar ({events.length})
          </button>
        </div>

        {error && (
          <p className="aven-alert-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="aven-alert-success" role="status">
            {message}
          </p>
        )}

        {activeTab === "exams" ? (
          <>
            <motion.section
              className="aven-card excal-card"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <h2>Upload Exam Date-Sheet / Timetable</h2>
              <p className="excal-sub">
                Supports PDF, PNG, JPG, DOCX, PPTX, TXT, or CSV. AI reads every exam row, time, and room.
              </p>
              <div className="excal-upload-row">
                <input
                  type="file"
                  accept=".pdf,.pptx,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setExamFile(e.target.files?.[0] || null)
                  }
                />
                <button
                  type="button"
                  className="aven-btn-primary"
                  disabled={loading || !examFile}
                  onClick={() => void uploadExamSheet()}
                >
                  {loading ? "Extracting Exams..." : "Extract & Save Exams"}
                </button>
              </div>
            </motion.section>

            <section className="aven-card excal-card">
              <h2>Add Exam Manually</h2>
              <form className="excal-form-grid" onSubmit={addExamManual}>
                <input
                  type="text"
                  placeholder="Subject name / code *"
                  value={examSubject}
                  onChange={(e) => setExamSubject(e.target.value)}
                  required
                />
                <select value={examType} onChange={(e) => setExamType(e.target.value)}>
                  <option value="Mid-Sem">Mid-Sem</option>
                  <option value="End-Sem">End-Sem</option>
                  <option value="Practical">Practical</option>
                  <option value="Quiz">Quiz</option>
                  <option value="Exam">Other Exam</option>
                </select>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  required
                />
                <input
                  type="time"
                  value={examStart}
                  onChange={(e) => setExamStart(e.target.value)}
                />
                <input
                  type="time"
                  value={examEnd}
                  onChange={(e) => setExamEnd(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Room / Hall"
                  value={examRoom}
                  onChange={(e) => setExamRoom(e.target.value)}
                />
                <button type="submit" className="aven-btn-primary" disabled={loading}>
                  ＋ Add Exam
                </button>
              </form>
            </section>

            <section className="aven-card excal-card">
              <div className="excal-list-header">
                <h2>Your Exam Schedule</h2>
                <span className="aven-badge-gold">{exams.length} exams</span>
              </div>

              {exams.length === 0 ? (
                <p className="excal-empty">
                  No exams added yet. Upload your date-sheet or add an exam above.
                </p>
              ) : (
                <div className="excal-items-grid">
                  {exams.map((exam) => {
                    const urgency =
                      exam.status === "completed"
                        ? { level: "normal", label: "Completed" }
                        : getUrgency(exam.examDate);
                    return (
                      <article
                        key={exam._id}
                        className={`excal-item-card urgency-${urgency.level} ${
                          exam.status === "completed" ? "completed" : ""
                        }`}
                      >
                        <div className="excal-item-top">
                          <span className="excal-type-badge">{exam.examType}</span>
                          {urgency.label && (
                            <span className={`excal-urgency-pill urgency-${urgency.level}`}>
                              {urgency.label}
                            </span>
                          )}
                        </div>
                        <h3>{exam.subject}</h3>
                        <p className="excal-meta">
                          📅 {exam.examDate} · ⏰ {exam.startTime}–{exam.endTime}
                          {exam.room ? ` · 📍 ${exam.room}` : ""}
                        </p>
                        {exam.notes && <p className="excal-notes">{exam.notes}</p>}
                        <div className="excal-item-actions">
                          <button
                            type="button"
                            className="aven-btn-secondary"
                            onClick={() => void toggleExamStatus(exam)}
                          >
                            {exam.status === "completed" ? "Mark Upcoming" : "✓ Mark Done"}
                          </button>
                          <button
                            type="button"
                            className="excal-del-btn"
                            onClick={() => void deleteExam(exam._id)}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <motion.section
              className="aven-card excal-card"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <h2>Upload Full-Year Academic Calendar</h2>
              <p className="excal-sub">
                Upload your university/college academic calendar (PDF, Image, DOCX, CSV, TXT). AI extracts holidays, semester dates, exams, and milestones.
              </p>
              <div className="excal-upload-row">
                <input
                  type="file"
                  accept=".pdf,.pptx,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setCalendarFile(e.target.files?.[0] || null)
                  }
                />
                <button
                  type="button"
                  className="aven-btn-primary"
                  disabled={loading || !calendarFile}
                  onClick={() => void uploadCalendarFile()}
                >
                  {loading ? "Extracting Calendar..." : "Extract & Save Calendar"}
                </button>
              </div>
            </motion.section>

            <section className="aven-card excal-card">
              <h2>Add Calendar Event Manually</h2>
              <form className="excal-form-grid" onSubmit={addEventManual}>
                <input
                  type="text"
                  placeholder="Event / Holiday / Milestone *"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  required
                />
                <select
                  value={eventCategory}
                  onChange={(e) =>
                    setEventCategory(e.target.value as CalendarEventItem["category"])
                  }
                >
                  <option value="event">Academic Event</option>
                  <option value="holiday">Holiday</option>
                  <option value="exam">Exam Window</option>
                  <option value="semester">Semester Start/End</option>
                  <option value="deadline">Deadline</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="date"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  required
                />
                <input
                  type="date"
                  value={eventEnd}
                  onChange={(e) => setEventEnd(e.target.value)}
                  title="End date (optional)"
                />
                <input
                  type="text"
                  placeholder="Description (optional)"
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                />
                <button type="submit" className="aven-btn-primary" disabled={loading}>
                  ＋ Add Event
                </button>
              </form>
            </section>

            <section className="aven-card excal-card">
              <div className="excal-list-header">
                <h2>Full-Year Academic Events</h2>
                <span className="aven-badge-gold">{events.length} events</span>
              </div>

              {events.length === 0 ? (
                <p className="excal-empty">
                  No academic calendar events saved yet. Upload your college calendar above.
                </p>
              ) : (
                <div className="excal-events-list">
                  {events.map((ev) => {
                    const urgency = getUrgency(ev.startDate);
                    return (
                      <article
                        key={ev._id}
                        className={`excal-event-row urgency-${urgency.level}`}
                      >
                        <div className="excal-event-date">
                          <strong>{ev.startDate}</strong>
                          {ev.endDate && ev.endDate !== ev.startDate && (
                            <small>to {ev.endDate}</small>
                          )}
                        </div>
                        <div className="excal-event-body">
                          <div className="excal-item-top">
                            <strong>{ev.title}</strong>
                            <span className="excal-type-badge">{ev.category}</span>
                          </div>
                          {ev.description && <p>{ev.description}</p>}
                        </div>
                        <button
                          type="button"
                          className="excal-del-btn"
                          onClick={() => void deleteEvent(ev._id)}
                        >
                          Delete
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
