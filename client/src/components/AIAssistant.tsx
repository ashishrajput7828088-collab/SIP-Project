import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AppShell from "./AppShell";
import { apiFetch, getStoredUser } from "../lib/api";
import "./AIAssistant.css";

type StudentProfile = {
  name?: string;
  college?: string;
  branch?: string;
  year?: number;
  semester?: number;
  careerGoal?: string;
  studyBuddy?: string;
  availableHours?: number;
  preferredStudyTime?: string;
};

type Message = {
  role: "user" | "assistant";
  text: string;
};

type ConversationSummary = {
  _id: string;
  title: string;
  updatedAt?: string;
};

type OrbState = "idle" | "listening" | "thinking" | "responding";

const suggestedQuestions = [
  {
    icon: "📚",
    title: "Explain a concept",
    description: "Understand difficult topics with simple explanations.",
    prompt: "Explain binary search in simple words with an example.",
  },
  {
    icon: "🗓️",
    title: "Make a study plan",
    description: "Build a realistic study schedule for college.",
    prompt: "Help me create a realistic daily study plan for engineering college.",
  },
  {
    icon: "💻",
    title: "Coding help",
    description: "Learn programming and improve problem-solving.",
    prompt: "Help me understand how to improve my problem-solving skills in C++.",
  },
  {
    icon: "🚀",
    title: "Career guidance",
    description: "Explore skills and your software development roadmap.",
    prompt: "Create a beginner-friendly roadmap to become a software developer.",
  },
];

const welcomeMessage: Message = {
  role: "assistant",
  text: "Hi! I'm your AVEN AI Study Assistant. Ask me about concepts, study schedules, coding, or career planning.",
};

const ORB_STATUS_LABELS: Record<OrbState, string> = {
  idle: "Ready to help",
  listening: "Listening to your prompt...",
  thinking: "Thinking...",
  responding: "Here is your answer",
};

export default function AIAssistant() {
  const prefersReducedMotion = useReducedMotion();
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>("");
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(
    null
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const storedUser = getStoredUser<StudentProfile>();
  const studentName = studentProfile?.name || storedUser?.name || "Student";

  const orbState: OrbState = loading
    ? "thinking"
    : responding
      ? "responding"
      : input.trim().length > 0
        ? "listening"
        : "idle";

  const loadConversations = async () => {
    try {
      const data = await apiFetch<{ conversations?: ConversationSummary[] }>(
        "/api/ai/conversations"
      );
      if (Array.isArray(data.conversations)) {
        setConversations(data.conversations);
      }
    } catch {
      // Non-blocking: chat still works without history list
    }
  };

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await apiFetch<{ user?: StudentProfile }>("/api/auth/me");
        if (data.user) {
          setStudentProfile(data.user);
          localStorage.setItem("user", JSON.stringify(data.user));
        }
      } catch (err) {
        console.error("Could not load student profile:", err);
      }
    };

    const initConversations = async () => {
      try {
        const data = await apiFetch<{ conversations?: ConversationSummary[] }>(
          "/api/ai/conversations"
        );
        if (Array.isArray(data.conversations)) {
          setConversations(data.conversations);
        }
      } catch {
        // Non-blocking: chat still works without history list
      }
    };

    void fetchProfile();
    void initConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, loading, prefersReducedMotion]);

  const openConversation = async (id: string) => {
    if (loading) return;
    setError("");
    try {
      const data = await apiFetch<{
        conversation?: {
          _id: string;
          messages?: Array<{ role: "user" | "assistant"; content: string }>;
        };
      }>(`/api/ai/conversations/${id}`);

      const loaded = data.conversation?.messages || [];
      setActiveConversationId(id);
      setMessages(
        loaded.length > 0
          ? loaded.map((item) => ({ role: item.role, text: item.content }))
          : [welcomeMessage]
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load conversation."
      );
    }
  };

  const handleSend = async (
    event?: FormEvent<HTMLFormElement>,
    messageOverride?: string
  ) => {
    event?.preventDefault();

    const userMessage = (messageOverride ?? input).trim();
    if (!userMessage || loading) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", text: userMessage },
    ]);

    setInput("");
    setError("");
    setLoading(true);
    setResponding(false);

    try {
      const data = await apiFetch<{
        reply?: string;
        conversationId?: string;
      }>("/api/ai/chat", {
        method: "POST",
        timeoutMs: 45000,
        body: JSON.stringify({
          message: userMessage,
          ...(activeConversationId ? { conversationId: activeConversationId } : {}),
        }),
      });

      const replyText = typeof data.reply === "string" ? data.reply.trim() : "";
      if (!replyText) {
        throw new Error("The AI returned an empty response.");
      }

      if (data.conversationId) {
        setActiveConversationId(data.conversationId);
      }

      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: replyText },
      ]);

      setResponding(true);
      window.setTimeout(() => setResponding(false), 1800);
      void loadConversations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to the AI assistant."
      );
    } finally {
      setLoading(false);
    }
  };

  const startNewChat = () => {
    if (loading) return;
    setActiveConversationId("");
    setMessages([welcomeMessage]);
    setInput("");
    setError("");
    setResponding(false);
    inputRef.current?.focus();
  };

  const deleteConversation = async (id: string) => {
    if (loading) return;
    try {
      await apiFetch(`/api/ai/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((item) => item._id !== id));
      if (activeConversationId === id) {
        startNewChat();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete conversation."
      );
    }
  };

  return (
    <AppShell
      title="AI Study Assistant"
      eyebrow="AVEN INTELLIGENCE"
      subtitle={`Personalized academic help for ${studentName}`}
      actions={
        <button
          type="button"
          className="aven-btn-secondary"
          onClick={startNewChat}
          disabled={loading}
        >
          ＋ New Chat
        </button>
      }
    >
      <div className="ai-grid">
        {/* Conversation History Panel */}
        <aside className="ai-history-card aven-card">
          <div className="ai-orb-panel">
            <motion.div
              className={`ai-orb orb-${orbState}`}
              animate={
                prefersReducedMotion
                  ? undefined
                  : orbState === "thinking"
                    ? { scale: [1, 1.09, 1], rotate: [0, 180, 360] }
                    : orbState === "responding"
                      ? { scale: [1, 1.07, 1] }
                      : orbState === "listening"
                        ? { scale: [1, 1.04, 1] }
                        : { y: [0, -5, 0] }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : orbState === "thinking"
                    ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
              }
              aria-hidden="true"
            >
              <div className="ai-orb-core" />
              <div className="ai-orb-ring" />
            </motion.div>
            <div className="ai-orb-meta">
              <span className="ai-orb-badge">{orbState.toUpperCase()}</span>
              <p>{ORB_STATUS_LABELS[orbState]}</p>
            </div>
          </div>

          <div className="ai-history-header">
            <h2>Recent Chats</h2>
            <span>{conversations.length}</span>
          </div>

          <div className="ai-history-list">
            {conversations.length === 0 ? (
              <p className="ai-history-empty">
                Your saved conversations will appear here.
              </p>
            ) : (
              conversations.slice(0, 12).map((item) => (
                <div className="ai-history-row" key={item._id}>
                  <button
                    type="button"
                    className={`ai-history-item ${
                      activeConversationId === item._id ? "active" : ""
                    }`}
                    onClick={() => void openConversation(item._id)}
                    disabled={loading}
                  >
                    <span>💬</span>
                    <span className="ai-history-title">{item.title}</span>
                  </button>
                  <button
                    type="button"
                    className="ai-history-delete"
                    onClick={() => void deleteConversation(item._id)}
                    disabled={loading}
                    aria-label={`Delete ${item.title}`}
                    title="Delete chat"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <section className="ai-chat-card aven-card">
          <div className="ai-messages">
            {messages.length === 1 && (
              <div className="ai-suggestions">
                {suggestedQuestions.map((item) => (
                  <motion.button
                    key={item.title}
                    type="button"
                    className="ai-suggestion-card"
                    onClick={() => void handleSend(undefined, item.prompt)}
                    whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    disabled={loading}
                  >
                    <span className="ai-suggestion-icon">{item.icon}</span>
                    <strong>{item.title}</strong>
                    <small>{item.description}</small>
                  </motion.button>
                ))}
              </div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((msg, index) => (
                <motion.div
                  key={`${msg.role}-${index}`}
                  className={`ai-message-row ${msg.role}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="ai-message-avatar" aria-hidden="true">
                    {msg.role === "assistant" ? "✦" : studentName[0]?.toUpperCase() || "S"}
                  </div>
                  <div className="ai-message-bubble">
                    {msg.role === "assistant" ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {msg.text}
                      </ReactMarkdown>
                    ) : (
                      <p>{msg.text}</p>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {loading && (
              <motion.div
                className="ai-message-row assistant"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <div className="ai-message-avatar" aria-hidden="true">
                  ✦
                </div>
                <div className="ai-message-bubble ai-typing" aria-label="AI is typing">
                  <span />
                  <span />
                  <span />
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {error && (
            <div className="aven-alert-error ai-error-banner" role="alert">
              {error}
            </div>
          )}

          <form className="ai-input-bar" onSubmit={handleSend}>
            <textarea
              ref={inputRef}
              rows={2}
              placeholder="Ask anything about your coursework, schedule, or coding..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              disabled={loading}
            />
            <button
              type="submit"
              className="aven-btn-primary ai-send-btn"
              disabled={loading || !input.trim()}
            >
              {loading ? "Thinking..." : "Send →"}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
