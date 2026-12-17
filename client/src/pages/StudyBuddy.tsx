import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import AppShell from "../components/AppShell";
import StudyBuddyCard from "../components/StudyBuddyCard";
import { apiFetch, getStoredUser, getToken } from "../lib/api";
import "../StudyBuddy.css";

const buddies = [
  {
    id: "kitten",
    name: "Kitten",
    personality: "Curious & Creative",
    image: "/mascots/kitten-waving.png",
  },
  {
    id: "panda",
    name: "Panda",
    personality: "Calm & Focused",
    image: "/mascots/panda-waving.png",
  },
  {
    id: "bear",
    name: "Bear Cub",
    personality: "Strong & Supportive",
    image: "/mascots/bear-cub-waving.png",
  },
  {
    id: "puppy",
    name: "Puppy",
    personality: "Energetic & Loyal",
    image: "/mascots/puppy-waving.png",
  },
];

export default function StudyBuddy() {
  const prefersReducedMotion = useReducedMotion();
  const [selectedBuddy, setSelectedBuddy] = useState<string | null>(() => {
    const saved = localStorage.getItem("studyBuddy");
    if (!saved) return null;
    return saved === "bear-cub" ? "bear" : saved;
  });
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [error, setError] = useState("");

  const handleContinue = async () => {
    if (!selectedBuddy || saving) return;

    setSaving(true);
    setError("");

    try {
      localStorage.setItem("studyBuddy", selectedBuddy);
      window.dispatchEvent(new Event("studyBuddyChanged"));

      if (getToken()) {
        const data = await apiFetch<{ user?: Record<string, unknown> }>(
          "/api/auth/profile",
          {
            method: "PUT",
            body: JSON.stringify({ studyBuddy: selectedBuddy }),
          }
        );

        if (data.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
        } else {
          const existing = getStoredUser() || {};
          localStorage.setItem(
            "user",
            JSON.stringify({ ...existing, studyBuddy: selectedBuddy })
          );
        }
      }

      setCelebrating(true);
      window.setTimeout(() => {
        window.location.href = "/dashboard";
      }, prefersReducedMotion ? 100 : 650);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save your Study Buddy selection."
      );
      setSaving(false);
    }
  };

  const activeBuddy = buddies.find((item) => item.id === selectedBuddy);

  return (
    <AppShell
      title="Study Buddy"
      eyebrow="YOUR COMPANION"
      subtitle="Pick a companion to stay by your side while you plan, study, and grow."
    >
      <motion.section
        className="buddy-container"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
      >
        <div className="buddy-grid">
          {buddies.map((buddy, index) => (
            <motion.div
              key={buddy.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: prefersReducedMotion ? 0 : 0.08 + index * 0.06,
                duration: 0.4,
              }}
            >
              <StudyBuddyCard
                name={buddy.name}
                personality={buddy.personality}
                image={buddy.image}
                selected={selectedBuddy === buddy.id}
                onSelect={() => {
                  setSelectedBuddy(buddy.id);
                  setError("");
                }}
              />
            </motion.div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {activeBuddy && (
            <motion.div
              key={activeBuddy.id}
              className="buddy-selection-banner"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <span className="aven-badge-gold">Selected Companion</span>
              <strong>
                {activeBuddy.name} ({activeBuddy.personality})
              </strong>
            </motion.div>
          )}
        </AnimatePresence>

        {celebrating && (
          <motion.div
            className="aven-alert-success buddy-celebrate"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            role="status"
          >
            🎉 {activeBuddy?.name || "Study Buddy"} is ready! Heading to your dashboard...
          </motion.div>
        )}

        {error && (
          <div className="aven-alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="buddy-actions">
          <motion.button
            type="button"
            className="aven-btn-primary buddy-continue"
            disabled={!selectedBuddy || saving}
            onClick={handleContinue}
            whileHover={
              selectedBuddy && !saving && !prefersReducedMotion
                ? { y: -2 }
                : undefined
            }
            whileTap={
              selectedBuddy && !saving && !prefersReducedMotion
                ? { scale: 0.98 }
                : undefined
            }
          >
            <span>{saving ? "Saving companion..." : "Save & Go to Dashboard"}</span>
            <span>→</span>
          </motion.button>
        </div>

        <p className="buddy-note">
          You can switch your Study Buddy anytime here or in Settings.
        </p>
      </motion.section>
    </AppShell>
  );
}
