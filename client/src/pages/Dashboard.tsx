import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import "./Dashboard.css";
import AppShell from "../components/AppShell";
import AddActivityModal from "../components/AddActivityModal";
import { apiFetch, getStoredUser } from "../lib/api";

type Task = {
  _id: string;
  title: string;
  subject?: string;
  type?: string;
  deadline: string;
  duration?: number;
  priority?: string;
  status?: string;
};

type Activity = {
  _id: string;
  type: string;
  title: string;
  subject?: string;
  date: string;
  deadline?: string | null;
  time?: string;
  description?: string;
  priority?: string;
  status?: string;
};


type FocusSession = {
  _id: string;
  durationMinutes: number;
  taskTitle: string;
  startedAt: string;
  completedAt: string;
};

type TimetableClassItem = {
  _id: string;
  subject: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string;
  faculty?: string;
};

type ExamScheduleItem = {
  _id: string;
  subject: string;
  examType?: string;
  examDate: string;
  startTime?: string;
  room?: string;
  status?: "upcoming" | "completed";
};

type StoredDashboardUser = {
  name?: string;
  availableHours?: number;
};


const buddyImages: Record<string, string> = {
  kitten: "/mascots/kitten-waving.png",
  panda: "/mascots/panda-waving.png",
  bear: "/mascots/bear-cub-waving.png",
  puppy: "/mascots/puppy-waving.png",
};

const buddyNames: Record<string, string> = {
  kitten: "Kitten",
  panda: "Panda",
  bear: "Bear Cub",
  puppy: "Puppy",
};
function Dashboard() {
  const user = getStoredUser<StoredDashboardUser>();
const [selectedBuddy, setSelectedBuddy] = useState(() => {
  const saved = localStorage.getItem("studyBuddy") || "panda";
  return saved === "bear-cub" ? "bear" : saved;
});

useEffect(() => {
  const syncBuddy = () => {
    const saved = localStorage.getItem("studyBuddy") || "panda";
    setSelectedBuddy(saved === "bear-cub" ? "bear" : saved);
  };

  window.addEventListener("studyBuddyChanged", syncBuddy);

  return () => {
    window.removeEventListener("studyBuddyChanged", syncBuddy);
  };
}, []);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<"low" | "medium" | "high">("medium");
  const [newTaskDeadline, setNewTaskDeadline] = useState("");
  const [newTaskEndTime, setNewTaskEndTime] = useState("23:59");
  const [addingTask, setAddingTask] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [showAddActivity, setShowAddActivity] = useState(false); 
const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
const [loadingFocusSessions, setLoadingFocusSessions] = useState(true);
const [todaysClasses, setTodaysClasses] = useState<TimetableClassItem[]>([]);
const [exams, setExams] = useState<ExamScheduleItem[]>([]);
const [focusChartView, setFocusChartView] = useState<
  "daily" | "weekly" | "monthly" | "yearly"
>("weekly");
const [activityChartView, setActivityChartView] = useState<
  "daily" | "weekly" | "monthly" | "yearly"
>("weekly");



  const dashboardRef = useRef<HTMLElement | null>(null);
  const tasksRef = useRef<HTMLDivElement | null>(null);
  const scheduleRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          setLoadingTasks(false);
          return;
        }

        const data = await apiFetch<Task[]>("/api/tasks");
        setTasks(data);
      } catch (error) {
        console.error("Error fetching tasks:", error);
      } finally {
        setLoadingTasks(false);
      }
    };

    const fetchActivities = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          setLoadingActivities(false);
          return;
        }

        const data = await apiFetch<Activity[]>("/api/activities");
        setActivities(data);
      } catch (error) {
        console.error("Error fetching activities:", error);
      } finally {
        setLoadingActivities(false);
      }
    };

    
const fetchFocusSessions = async () => {
  try {
    const token = localStorage.getItem("token");

    if (!token) return;

    const data = await apiFetch<FocusSession[]>("/api/focus");
    setFocusSessions(data);
  } catch (error) {
    console.error("Error fetching focus history:", error);
  } finally {
    setLoadingFocusSessions(false);
  }
};

    const fetchExams = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;
        const data = await apiFetch<{ exams?: ExamScheduleItem[] }>(
          "/api/academic/exams"
        );
        if (Array.isArray(data.exams)) {
          setExams(data.exams);
        }
      } catch {
        // Non-blocking
      }
    };

    const fetchDashboardSummary = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;
        const [summaryData, ttData] = await Promise.all([
          apiFetch<{ todaysClasses?: TimetableClassItem[] }>(
            "/api/dashboard/summary"
          ).catch(() => ({ todaysClasses: [] })),
          apiFetch<{ classes?: TimetableClassItem[] }>("/api/timetable").catch(
            () => ({ classes: [] })
          ),
        ]);

        const localDay = new Date().getDay();
        const fromTimetable = (ttData.classes || [])
          .filter((c) => c.dayOfWeek === localDay)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));

        if (fromTimetable.length > 0) {
          setTodaysClasses(fromTimetable);
        } else if (Array.isArray(summaryData.todaysClasses)) {
          setTodaysClasses(summaryData.todaysClasses);
        }
      } catch {
        // Non-blocking: schedule still shows activities
      }
    };

    const loadAllDashboard = () => {
      void fetchTasks();
      void fetchActivities();
      void fetchFocusSessions();
      void fetchDashboardSummary();
      void fetchExams();
    };

    loadAllDashboard();

    const handleFocusRefresh = () => loadAllDashboard();
    window.addEventListener("focus", handleFocusRefresh);
    return () => window.removeEventListener("focus", handleFocusRefresh);
  }, []);

  const handleNavigation = (section: string) => {
    setActiveSection(section);

    if (section === "dashboard") {
      dashboardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }

    if (section === "tasks" || section === "academics") {
      tasksRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }

    if (section === "schedule") {
  window.location.assign("/timetable");
  return;
}

    if (section === "progress") {
      progressRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }

    
if (section === "focus") {
  window.location.assign("/focus-mode");
  return;
}


  if (section === "settings") {
  window.location.assign("/settings");
  return;
}
}

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "completed" ? "pending" : "completed";

    try {
      const token = localStorage.getItem("token");
      if (!token) return;

      const data = await apiFetch<{ task: Task }>(`/api/tasks/${task._id}`, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus }),
      });
      setTasks((previousTasks) =>
        previousTasks.map((item) => (item._id === task._id ? data.task : item))
      );
    } catch (error) {
      console.error("Error updating task:", error);
    }
  };

 
const toggleActivity = async (activity: Activity) => {
  const newStatus =
    activity.status === "completed" ? "pending" : "completed";

  try {
    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please log in again.");
      return;
    }

    const data = await apiFetch<{ activity: Activity }>(`/api/activities/${activity._id}`, {
      method: "PUT",
      body: JSON.stringify({ status: newStatus }),
    });

    setActivities((previousActivities) =>
      previousActivities.map((item) =>
        item._id === activity._id ? data.activity : item
      )
    );
  } catch (error) {
    console.error("Error updating activity:", error);
    alert(
      error instanceof Error
        ? error.message
        : "Failed to update activity."
    );
  }
};

const deleteTask = async (id: string) => {
  try {
    await apiFetch(`/api/tasks/${id}`, { method: "DELETE" });
    setTasks((prev) => prev.filter((item) => item._id !== id));
  } catch (err) {
    console.error("Error deleting task:", err);
  }
};

const deleteActivity = async (id: string) => {
  try {
    await apiFetch(`/api/activities/${id}`, { method: "DELETE" });
    setActivities((prev) => prev.filter((item) => item._id !== id));
  } catch (err) {
    console.error("Error deleting activity:", err);
  }
};

const handleQuickAddTask = async (e: React.FormEvent) => {
  e.preventDefault();
  const title = newTaskTitle.trim();
  if (!title || addingTask) return;

  setAddingTask(true);
  try {
    const datePart = newTaskDeadline || todayLocalKey;
    const timePart = newTaskEndTime || "23:59";
    const deadlineDate = new Date(`${datePart}T${timePart}:00`);

    const data = await apiFetch<{ task: Task }>("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title,
        priority: newTaskPriority,
        deadline: deadlineDate.toISOString(),
        type: "study",
      }),
    });

    if (data.task) {
      setTasks((prev) => [data.task, ...prev]);
    }
    setNewTaskTitle("");
    setNewTaskDeadline("");
    setNewTaskEndTime("23:59");
  } catch (err) {
    console.error("Error creating task:", err);
    alert(err instanceof Error ? err.message : "Could not add task.");
  } finally {
    setAddingTask(false);
  }
};


  const buddyImage = buddyImages[selectedBuddy] || buddyImages.panda;
  const buddyName = buddyNames[selectedBuddy] || buddyNames.panda;

  const formatTaskTime = (deadline: string) => {
    const date = new Date(deadline);

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getLocalDateKeyFromValue = (dateString?: string | null) => {
    if (!dateString) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString.trim())) {
      return dateString.trim();
    }
    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) return "";
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  };

  const todayLocalKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();

  const isToday = (dateString: string) => {
    return getLocalDateKeyFromValue(dateString) === todayLocalKey;
  };

  const getDeadlineUrgency = (dateString?: string | null) => {
    const key = getLocalDateKeyFromValue(dateString);
    if (!key) return { level: "normal" as const, label: "" };
    const [y, m, d] = key.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((target.getTime() - todayStart.getTime()) / 86400000);

    if (diffDays < 0) return { level: "critical" as const, label: "Overdue!" };
    if (diffDays === 0) return { level: "critical" as const, label: "Due Today!" };
    if (diffDays === 1) return { level: "high" as const, label: "Due Tomorrow" };
    if (diffDays <= 3) return { level: "soon" as const, label: `${diffDays} days left` };
    return { level: "normal" as const, label: `${diffDays} days left` };
  };

  const todaysTasks = tasks.filter((task) => isToday(task.deadline));
  const visibleTasks = tasks.filter(
    (task) => isToday(task.deadline) || task.status !== "completed"
  );
  
const todaysActivities = activities
  .filter((activity) => isToday(activity.date))
  .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

const upcomingExams = activities.filter((activity) => {
  if (activity.type.toLowerCase() !== "exam") return false;
  if (activity.status === "completed") return false;

  const examDate = new Date(activity.deadline || activity.date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  examDate.setHours(0, 0, 0, 0);

  return !Number.isNaN(examDate.getTime()) && examDate >= today;
});



  const completedTasksHistory = tasks.filter((t) => t.status === "completed");
  const completedActivitiesHistory = activities.filter((a) => a.status === "completed");
  const upcomingExamCount =
    upcomingExams.length +
    exams.filter((ex) => ex.status !== "completed" && ex.examDate >= todayLocalKey).length;
  const completedTasksCount = completedTasksHistory.length;
  const completedActivitiesCount = completedActivitiesHistory.length;
  const totalCompleted = completedTasksCount + completedActivitiesCount;
  const totalItems = tasks.length + activities.length;
  const taskCompletion = totalItems > 0 ? Math.round((totalCompleted / totalItems) * 100) : 0;

  const getDateKey = (value: string) => {
    const datePart = value.slice(0, 10);
    const parts = datePart.split("-").map(Number);

    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
      return "";
    }

    const [year, month, day] = parts;
    if (!year || !month || !day) return "";

    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  const getMonday = (date: Date) => {
    const monday = new Date(date);
    monday.setHours(0, 0, 0, 0);

    const day = monday.getDay();
    monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));

    return monday;
  };

  const weekStart = getMonday(new Date());

  const today = new Date();

const dailyFocusData = Array.from({ length: 24 }, (_, hour) => {
  const minutes = focusSessions
    .filter((session) => {
      const date = new Date(session.completedAt);
      return (
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate() &&
        date.getHours() === hour
      );
    })
    .reduce((total, session) => total + session.durationMinutes, 0);

  return {
    day: `${String(hour).padStart(2, "0")}:00`,
    minutes,
  };
});

const weeklyFocusData = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(weekStart);
  date.setDate(weekStart.getDate() + index);

  const dateKey = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const minutes = focusSessions
    .filter((session) => getDateKey(session.completedAt) === dateKey)
    .reduce((total, session) => total + session.durationMinutes, 0);

  return {
    day: dayNames[date.getDay()],
    minutes,
  };
});

const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
const daysInMonth = new Date(
  today.getFullYear(),
  today.getMonth() + 1,
  0
).getDate();

const monthlyFocusData = Array.from({ length: daysInMonth }, (_, index) => {
  const date = new Date(monthStart);
  date.setDate(index + 1);

  const dateKey = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

  const minutes = focusSessions
    .filter((session) => getDateKey(session.completedAt) === dateKey)
    .reduce((total, session) => total + session.durationMinutes, 0);

  return {
    day: String(index + 1),
    minutes,
  };
});

  const totalFocusMinutes = focusSessions.reduce(
    (total, session) => total + session.durationMinutes,
    0
  );

 const activityChartData = (() => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const countForDate = (date: Date) => {
    const dateKey = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");

    const taskCount = tasks.filter(
      (task) => getDateKey(task.deadline) === dateKey
    ).length;

    const activityCount = activities.filter(
      (activity) => getDateKey(activity.date) === dateKey
    ).length;

    return taskCount + activityCount;
  };

  if (activityChartView === "daily") {
    return [{ label: "Today", count: countForDate(today) }];
  }

  if (activityChartView === "weekly") {
    const monday = getMonday(today);

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);

      return {
        label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
          date.getDay()
        ],
        count: countForDate(date),
      };
    });
  }

  if (activityChartView === "monthly") {
    const year = today.getFullYear();
    const month = today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const weeks = Math.ceil(daysInMonth / 7);

    return Array.from({ length: weeks }, (_, index) => {
      const startDay = index * 7 + 1;
      const endDay = Math.min(startDay + 6, daysInMonth);
      let count = 0;

      for (let day = startDay; day <= endDay; day++) {
        count += countForDate(new Date(year, month, day));
      }

      return {
        label: `Week ${index + 1}`,
        count,
      };
    });
  }

  return Array.from({ length: 12 }, (_, month) => {
    const year = today.getFullYear();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let count = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      count += countForDate(new Date(year, month, day));
    }

    return {
      label: new Date(year, month, 1).toLocaleString("en", {
        month: "short",
      }),
      count,
    };
  });
})();

  const yearlyFocusData = Array.from({ length: 12 }, (_, index) => {
  const year = new Date().getFullYear();

  const minutes = focusSessions
    .filter((session) => {
      const date = new Date(session.completedAt);
      return date.getFullYear() === year && date.getMonth() === index;
    })
    .reduce((total, session) => total + session.durationMinutes, 0);

  return {
    day: new Date(year, index, 1).toLocaleString("en", {
      month: "short",
    }),
    minutes,
  };
});


const currentFocusData =
  focusChartView === "daily"
    ? dailyFocusData
    : focusChartView === "monthly"
      ? monthlyFocusData
      : focusChartView === "yearly"
        ? yearlyFocusData
        : weeklyFocusData;

const focusChartTitle =
  focusChartView === "daily"
    ? "Daily Focus Time ⏱️"
    : focusChartView === "monthly"
      ? "Monthly Focus Time ⏱️"
      : focusChartView === "yearly"
        ? "Yearly Focus Time ⏱️"
        : "Weekly Focus Time ⏱️";

  const taskCompletionData = [
    { name: "Completed", value: totalCompleted },
    { name: "Pending", value: Math.max(totalItems - totalCompleted, 0) },
  ];

  const chartColors = ["#30A820", "#D0E0E8"];
  const todayLabel = new Date()
    .toLocaleDateString("en-IN", {
      weekday: "long",
      month: "long",
      day: "numeric",
    })
    .toUpperCase();

  return (
    <AppShell
      title={`Welcome back${user?.name ? `, ${user.name}` : ""}!`}
      eyebrow={todayLabel}
      subtitle="Let's make today a productive one."
      actions={
        <div className="dashboard-topbar-actions">
          <button
            type="button"
            className="aven-btn-secondary"
            onClick={() => {
              window.location.href = "/timetable";
            }}
          >
            🗓️ Timetable
          </button>
          <button
            type="button"
            className="aven-btn-primary"
            onClick={() => setShowAddActivity(true)}
          >
            ＋ Add Activity
          </button>
        </div>
      }
    >
      <div className="dashboard-content" ref={dashboardRef as React.RefObject<HTMLDivElement>}>
        <nav className="dashboard-quick-nav" aria-label="Dashboard sections">
          {[
            { id: "dashboard", label: "Overview" },
            { id: "tasks", label: "My Tasks" },
            { id: "schedule", label: "My Schedule" },
            { id: "progress", label: "Progress" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`quick-pill ${activeSection === tab.id ? "active" : ""}`}
              onClick={() => handleNavigation(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <motion.section
          className="buddy-hero"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="buddy-hero-content">
            <p className="eyebrow">YOUR STUDY BUDDY</p>
            <h2>
              Hi! I'm {buddyName} 👋
            </h2>
            <p>I'm here to help you stay organized, focused and on track today.</p>

            <button
              type="button"
              className="hero-action"
              onClick={() => handleNavigation("schedule")}
            >
              View today's plan
              <span>→</span>
            </button>
          </div>

          <motion.div
            className="dashboard-buddy"
            animate={{ y: [0, -7, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          >
            <img src={buddyImage} alt={`${buddyName} Study Buddy`} />
          </motion.div>
        </motion.section>

        <section className="dashboard-stats">
          <div className="stat-card">
            <span className="stat-icon">✓</span>
            <div>
              <small>Today's Tasks</small>
              <strong>{todaysTasks.length + todaysActivities.length}</strong>
              {tasks.filter((t) => t.status !== "completed").length > 0 && (
                <small style={{ display: "block", fontSize: "0.72rem", opacity: 0.75 }}>
                  {tasks.filter((t) => t.status !== "completed").length} pending total
                </small>
              )}
            </div>
          </div>

          <div className="stat-card">
            <span className="stat-icon">◷</span>
            <div>
              
<small>Study Hours / Day</small>
<strong>
  {Number(user?.availableHours) > 0
    ? `${user?.availableHours} hrs`
    : "Not set"}
</strong>

            </div>
          </div>

          <div className="stat-card">
            <span className="stat-icon">▣</span>
            <div>
              
<small>Upcoming Exams</small>
<strong>{upcomingExamCount}</strong>

            </div>
          </div>

          <div className="stat-card">
            <span className="stat-icon">◔</span>
            <div>
              <small>Weekly Progress</small>
              <strong>{taskCompletion}%</strong>
            </div>
          </div>
        </section>

        <section className="dashboard-grid">
          <div className="dashboard-card tasks-card" ref={tasksRef}>
            <div className="card-heading">
              <div>
                <span className="card-label">TODAY</span>
                <h3>Academic Tasks</h3>
              </div>

              <button type="button" onClick={() => setShowAddActivity(true)}>
                + Add
              </button>
            </div>

            <form className="quick-task-form" onSubmit={handleQuickAddTask}>
              <input
                type="text"
                placeholder="Quick add a task for today..."
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                disabled={addingTask}
              />
              <input
                type="date"
                value={newTaskDeadline}
                onChange={(e) => setNewTaskDeadline(e.target.value)}
                title="Deadline date"
                disabled={addingTask}
              />
              <input
                type="time"
                value={newTaskEndTime}
                onChange={(e) => setNewTaskEndTime(e.target.value)}
                title="End time"
                aria-label="Task end time"
                disabled={addingTask}
              />
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as "low" | "medium" | "high")}
                aria-label="Task priority"
                disabled={addingTask}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <button type="submit" disabled={addingTask || !newTaskTitle.trim()}>
                {addingTask ? "Adding..." : "Add"}
              </button>
            </form>

            <div className="task-list">
              {loadingTasks ? (
                <div className="task-item">
                  <div>
                    <strong>Loading tasks...</strong>
                  </div>
                </div>
              ) : visibleTasks.length === 0 ? (
                <div className="task-item">
                  <div>
                    <strong>No tasks for today</strong>
                    <small>Use the quick bar above or + Add to create a task.</small>
                  </div>
                </div>
              ) : (
                visibleTasks.slice(0, 8).map((task) => {
                  const urgency = task.status === "completed"
                    ? { level: "normal" as const, label: "Done" }
                    : getDeadlineUrgency(task.deadline);
                  return (
                  <div
                    className={`task-item urgency-${urgency.level} ${task.status === "completed" ? "completed" : ""}`}
                    key={task._id}
                  >
                    <button
                      type="button"
                      className={`task-check ${task.status === "completed" ? "checked" : ""}`}
                      onClick={() => toggleTask(task)}
                    >
                      {task.status === "completed" ? "✓" : ""}
                    </button>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="task-title-row">
                        <strong>{task.title}</strong>
                        {urgency.label && task.status !== "completed" && (
                          <span className={`deadline-pill urgency-${urgency.level}`}>
                            {urgency.label}
                          </span>
                        )}
                      </div>
                      <small>
                        {task.subject || task.type || "Study"}
                        {" · "}
                        {task.duration || 30} min
                        {" · "}
                        {formatTaskTime(task.deadline)}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="task-delete-btn"
                      onClick={() => void deleteTask(task._id)}
                      aria-label={`Delete ${task.title}`}
                      title="Delete task"
                    >
                      ×
                    </button>
                  </div>
                );
                })
              )}

              <div className="saved-activities">
                <h4>My Added Activities</h4>

                {loadingActivities ? (
                  <p>Loading activities...</p>
                ) : activities.filter((a) => a.status !== "completed").length === 0 ? (
                  <p>No pending activities.</p>
                ) : (
                  activities
                    .filter((a) => a.status !== "completed")
                    .map((activity) => (
                    <div className="task-item" key={activity._id}>
                      <button
                        type="button"
                        className={`task-check ${activity.status === "completed" ? "checked" : ""}`}
                        onClick={() => toggleActivity(activity)}
                      >
                        {activity.status === "completed" ? "✓" : ""}
                      </button>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{activity.title}</strong>
                        <small>
                          {activity.type} · {activity.subject || "General"} · {activity.date}
                          {activity.time ? ` · ${activity.time}` : ""}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="task-delete-btn"
                        onClick={() => void deleteActivity(activity._id)}
                        aria-label={`Delete ${activity.title}`}
                        title="Delete activity"
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="saved-activities completed-history">
                <h4>
                  Completed History ({completedTasksHistory.length + completedActivitiesHistory.length})
                </h4>
                {completedTasksHistory.length === 0 && completedActivitiesHistory.length === 0 ? (
                  <p>No completed tasks yet. Check off a task to track it here.</p>
                ) : (
                  <>
                    {completedTasksHistory.slice(0, 6).map((task) => (
                      <div className="task-item completed" key={`done-task-${task._id}`}>
                        <button
                          type="button"
                          className="task-check checked"
                          onClick={() => toggleTask(task)}
                          title="Mark as pending"
                        >
                          ✓
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong>{task.title}</strong>
                          <small>
                            Task · {task.subject || task.type || "Study"} · {formatTaskTime(task.deadline)}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="task-delete-btn"
                          onClick={() => void deleteTask(task._id)}
                          aria-label={`Delete ${task.title}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {completedActivitiesHistory.slice(0, 6).map((activity) => (
                      <div className="task-item completed" key={`done-act-${activity._id}`}>
                        <button
                          type="button"
                          className="task-check checked"
                          onClick={() => toggleActivity(activity)}
                          title="Mark as pending"
                        >
                          ✓
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong>{activity.title}</strong>
                          <small>
                            {activity.type} · {activity.subject || "General"} · {activity.date}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="task-delete-btn"
                          onClick={() => void deleteActivity(activity._id)}
                          aria-label={`Delete ${activity.title}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="dashboard-card schedule-card" ref={scheduleRef}>
            <div className="card-heading">
              <div>
                <span className="card-label">PLANNER</span>
                <h3>Today's Schedule</h3>
              </div>

              <button type="button" onClick={() => handleNavigation("schedule")}>
                View all
              </button>
            </div>

            
<div className="schedule-list">
  {loadingActivities ? (
    <div className="schedule-item">
      <span className="time">...</span>
      <div className="schedule-line" />
      <div>
        <strong>Loading schedule...</strong>
        <small>Fetching your saved classes &amp; activities</small>
      </div>
    </div>
  ) : todaysClasses.length === 0 && todaysActivities.length === 0 ? (
    <div className="schedule-item">
      <span className="time">—</span>
      <div className="schedule-line" />
      <div>
        <strong>No schedule added</strong>
        <small>Upload a timetable or add an activity to see it here.</small>
      </div>
    </div>
  ) : (
    <>
      {todaysClasses.map((cls) => (
        <div className="schedule-item" key={`cls-${cls._id}`}>
          <span className="time">{cls.startTime}</span>
          <div className="schedule-line" />
          <div>
            <strong>{cls.subject}</strong>
            <small>
              Timetable · {cls.startTime}–{cls.endTime}
              {cls.room ? ` · ${cls.room}` : ""}
              {cls.faculty ? ` · ${cls.faculty}` : ""}
            </small>
          </div>
        </div>
      ))}
      {todaysActivities.map((activity) => (
        <div className="schedule-item" key={activity._id}>
          <span className="time">
            {activity.time || "—"}
          </span>
          <div className="schedule-line" />
          <div>
            <strong>{activity.title}</strong>
            <small>
              {activity.subject || activity.type}
            </small>
          </div>
        </div>
      ))}
    </>
  )}
</div>
          </div>

          <div className="dashboard-card progress-card" ref={progressRef}>
            <div className="card-heading">
              <div>
                <span className="card-label">YOUR ACTIVITY</span>
                <h3>Task Progress</h3>
              </div>

              <span className="progress-percent">{taskCompletion}%</span>
            </div>

            <div
              className="progress-bar"
              role="progressbar"
              aria-valuenow={taskCompletion}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-fill" style={{ width: `${taskCompletion}%` }} />
            </div>

            <p>
              {totalItems === 0
                ? "Add your first task to start tracking your progress!"
                : `${totalCompleted} of ${totalItems} items completed. ${
                    taskCompletion === 100
                      ? "Amazing work! All items completed!"
                      : "Keep going, you're making progress!"
                  }`}
            </p>
          </div>

          <div className="dashboard-card upcoming-card">
            <div className="card-heading">
              <div>
                <span className="card-label">COMING UP</span>
                <h3>Exams &amp; Deadlines</h3>
              </div>
            </div>

            <div className="upcoming-deadlines-list">
              {loadingActivities ? (
                <div className="deadline-item">
                  <p>Loading deadlines...</p>
                </div>
              ) : (
                activities
                  .filter((activity) => {
                    const type = activity.type.toLowerCase();
                    return (
                      (type === "exam" || type === "assignment" || type === "project") &&
                      (type !== "project" || !!activity.deadline) &&
                      activity.status !== "completed"
                    );
                  })
                  .filter((activity) => {
                    const dueDate = new Date(activity.deadline || activity.date);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    dueDate.setHours(0, 0, 0, 0);
                    return dueDate >= today;
                  })
                  .sort(
                    (a, b) =>
                      new Date(a.deadline || a.date).getTime() -
                      new Date(b.deadline || b.date).getTime()
                  )
                  .slice(0, 5)
                  .map((activity) => {
                    const dueDate = new Date(activity.deadline || activity.date);
                    const day = dueDate.getDate().toString().padStart(2, "0");
                    const month = dueDate
                      .toLocaleString("en-IN", { month: "short" })
                      .toUpperCase();
                    const urgency = getDeadlineUrgency(activity.deadline || activity.date);

                    return (
                      <div className={`deadline-item urgency-${urgency.level}`} key={activity._id}>
                        <div className={`deadline-date urgency-${urgency.level}`}>
                          <strong>{day}</strong>
                          <small>{month}</small>
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="task-title-row">
                            <strong>{activity.title}</strong>
                            {urgency.label && (
                              <span className={`deadline-pill urgency-${urgency.level}`}>
                                {urgency.label}
                              </span>
                            )}
                          </div>
                          <small>
                            {activity.type} · {activity.subject || "General"}
                          </small>
                        </div>
                      </div>
                    );
                  })
              )}

              {!loadingActivities &&
                exams
                  .filter((ex) => ex.status !== "completed" && ex.examDate >= todayLocalKey)
                  .slice(0, 4)
                  .map((ex) => {
                    const [ey, em, ed] = ex.examDate.split("-").map(Number);
                    const exDate = new Date(ey, (em || 1) - 1, ed || 1);
                    const day = String(ed || 1).padStart(2, "0");
                    const month = exDate
                      .toLocaleString("en-IN", { month: "short" })
                      .toUpperCase();
                    const urgency = getDeadlineUrgency(ex.examDate);

                    return (
                      <div className={`deadline-item urgency-${urgency.level}`} key={`exam-${ex._id}`}>
                        <div className={`deadline-date urgency-${urgency.level}`}>
                          <strong>{day}</strong>
                          <small>{month}</small>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="task-title-row">
                            <strong>{ex.subject}</strong>
                            {urgency.label && (
                              <span className={`deadline-pill urgency-${urgency.level}`}>
                                {urgency.label}
                              </span>
                            )}
                          </div>
                          <small>
                            {ex.examType || "Exam"} · {ex.startTime || "10:00"}
                            {ex.room ? ` · ${ex.room}` : ""}
                          </small>
                        </div>
                      </div>
                    );
                  })}

              {!loadingActivities &&
                exams.filter((ex) => ex.status !== "completed" && ex.examDate >= todayLocalKey).length === 0 &&
                activities.filter((activity) => {
                  const type = activity.type.toLowerCase();

                  if (type !== "exam" && type !== "assignment" && type !== "project") {
                    return false;
                  }

                  const dueDate = new Date(activity.deadline || activity.date);
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  dueDate.setHours(0, 0, 0, 0);

                  return (
                    dueDate >= today &&
                    activity.status !== "completed" &&
                    (type !== "project" || !!activity.deadline)
                  );
                }).length === 0 && (
                  <div className="deadline-item">
                    <div>
                      <strong>No upcoming deadlines</strong>
                      <small>Add an exam or assignment to see it here.</small>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </section>

        <section className="progress-charts-section">
          <div className="charts-section-heading">
            <h2>Your Progress 📊</h2>
            <p>A little progress every day adds up.</p>
          </div>

          <div className="progress-charts-grid">
            <div className="chart-card">
              <h3>Task Completion</h3>
              <p className="chart-subtitle">
                Completed vs pending tasks and activities
              </p>

              <div className="chart-container pie-chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={taskCompletionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={4}
                    >
                      {taskCompletionData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={chartColors[index % chartColors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="chart-summary">
                <span>Overall completion</span>
                <strong>{taskCompletion}%</strong>
              </div>
            </div>

            <div className="chart-card">
              <h3>{focusChartTitle}</h3>
              <div className="focus-chart-tabs">
  <button
    className={focusChartView === "daily" ? "active" : ""}
    onClick={() => setFocusChartView("daily")}
  >
    Daily
  </button>

  <button
    className={focusChartView === "weekly" ? "active" : ""}
    onClick={() => setFocusChartView("weekly")}
  >
    Weekly
  </button>

  <button
    className={focusChartView === "monthly" ? "active" : ""}
    onClick={() => setFocusChartView("monthly")}
  >
    Monthly
  </button>
  <button
  className={focusChartView === "yearly" ? "active" : ""}
  onClick={() => setFocusChartView("yearly")}
>
  Yearly
</button>
</div>
              <p className="chart-subtitle">
                Actual minutes spent in completed focus sessions
              </p>

              <div className="chart-container weekly-chart-container">
                {loadingFocusSessions ? (
                  <p>Loading focus history...</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={currentFocusData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#D0E0E8"
                      />

                      <XAxis dataKey="day" />
                      <YAxis
                        allowDecimals={false}
                        label={{
                          value: "Minutes",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />

                      <Tooltip formatter={(value) => [`${value} min`, "Focus time"]} />

                      <Bar
                        dataKey="minutes"
                        name="Focus time"
                        fill="#2571E1"
                        radius={[7, 7, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="chart-summary">
                <span>Total recorded focus time</span>
                <strong>
                  {Math.floor(totalFocusMinutes / 60)}h {totalFocusMinutes % 60}m
                </strong>
              </div>
            </div>

        
<div className="chart-card">
  <h3>Weekly Activity</h3>

  <div
    className="activity-period-toggle"
    role="group"
    aria-label="Activity chart period"
  >
    {(["daily", "weekly", "monthly", "yearly"] as const).map((period) => (
      <button
        key={period}
        type="button"
        className={`activity-period-button ${
          activityChartView === period ? "active" : ""
        }`}
        onClick={() => setActivityChartView(period)}
        aria-pressed={activityChartView === period}
      >
        {period.charAt(0).toUpperCase() + period.slice(1)}
      </button>
    ))}
  </div>

  <p className="chart-subtitle">
    Tasks and activities scheduled{" "}
    {activityChartView === "daily"
      ? "today"
      : activityChartView === "weekly"
        ? "this week"
        : activityChartView === "monthly"
          ? "this month"
          : "this year"}
  </p>

  <div className="chart-container weekly-chart-container">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={activityChartData}>
        <CartesianGrid
          strokeDasharray="3 3"
          vertical={false}
          stroke="#EEE7F5"
        />
        <XAxis dataKey="label" />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar
          dataKey="count"
          name="Scheduled items"
          fill="#30A820"
          radius={[7, 7, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  </div>
</div>
</div>
        </section>

        {showAddActivity && (
          <AddActivityModal
            onClose={() => setShowAddActivity(false)}
            onSave={async (activity) => {
              const token = localStorage.getItem("token");

             
if (!token) {
  throw new Error("Please sign in again.");
}


              const typeKey = activity.type.trim().toLowerCase();
              const typeMap: Record<string, string> = {
                class: "class",
                exam: "exam",
                assignment: "assignment",
                "study session": "study",
                study: "study",
                project: "project",
                other: "other",
              };

              const data = await apiFetch<{ activity: Activity }>("/api/activities", {
                method: "POST",
                body: JSON.stringify({
                  ...activity,
                  type: typeMap[typeKey] ?? "other",
                  priority: activity.priority.toLowerCase(),
                }),
              });

              setActivities((previous) => [data.activity, ...previous]);
            }}
          />
        )}
      </div>
    </AppShell>
  );
}

export default Dashboard;
