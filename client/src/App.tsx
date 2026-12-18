import { useEffect, useState } from "react";
import "./App.css";
import Login from "./pages/Login";
import StudyBuddy from "./pages/StudyBuddy";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import FocusMode from "./pages/FocusMode";
import Settings from "./pages/Settings";
import CreateAvatar from "./pages/CreateAvatar";
import Avatar3DViewer from "./components/Avatar3DViewer";
import AIAssistant from "./components/AIAssistant";
import AcademicPlanner from "./pages/AcademicPlanner";
import Timetable from "./pages/Timetable";
import ExamsCalendar from "./pages/ExamsCalendar";
import { getToken } from "./lib/api";

const PROTECTED_ROUTES = new Set([
  "/study-buddy",
  "/dashboard",
  "/profile",
  "/focus-mode",
  "/settings",
  "/create-avatar",
  "/avatar-3d-test",
  "/ai-assistant",
  "/academic-planner",
  "/timetable",
  "/exams-calendar",
]);

function App() {
  const [path, setPath] = useState(() => window.location.pathname);
  const [token, setToken] = useState<string | null>(() => getToken());

  useEffect(() => {
    const syncRoute = () => {
      setPath(window.location.pathname);
      setToken(getToken());
    };
    const handleAuthCleared = () => setToken(null);
    window.addEventListener("authSessionCleared", handleAuthCleared);
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("aven:navigate", syncRoute);
    return () => {
      window.removeEventListener("authSessionCleared", handleAuthCleared);
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener("aven:navigate", syncRoute);
    };
  }, []);

  useEffect(() => {
    const applyPreferences = () => {
      try {
        const saved = localStorage.getItem("appPreferences");
        const preferences = saved ? JSON.parse(saved) : {};

        const selectedTheme = preferences.theme || "light";
        const actualTheme =
          selectedTheme === "system"
            ? window.matchMedia("(prefers-color-scheme: dark)").matches
              ? "dark"
              : "light"
            : selectedTheme;

        document.documentElement.dataset.theme = actualTheme;
        document.documentElement.dataset.fontSize =
          preferences.fontSize || "medium";
        document.documentElement.dataset.reducedMotion = String(
          Boolean(preferences.reducedMotion)
        );
      } catch (error) {
        console.error("Could not load app preferences:", error);
      }
    };

    applyPreferences();

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === "appPreferences") {
        applyPreferences();
      }
    };

    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  if (PROTECTED_ROUTES.has(path) && !token) {
    return <Login authNotice="Please sign in to access your AVEN workspace." />;
  }

  if ((path === "/" || path === "/login") && token) {
    return <Dashboard />;
  }

  switch (path) {
    case "/study-buddy":
      return <StudyBuddy />;
    case "/dashboard":
      return <Dashboard />;
    case "/profile":
      return <Profile />;
    case "/focus-mode":
      return <FocusMode />;
    case "/settings":
      return <Settings />;
    case "/create-avatar":
      return <CreateAvatar />;
    case "/avatar-3d-test":
      return <Avatar3DViewer />;
    case "/ai-assistant":
      return <AIAssistant />;
    case "/academic-planner":
      return <AcademicPlanner />;
    case "/timetable":
      return <Timetable />;
    case "/exams-calendar":
      return <ExamsCalendar />;
    default:
      return <Login />;
  }
}

export default App;
