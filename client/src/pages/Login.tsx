import { useEffect, useState, type FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch, apiUrl, setAuthSession } from "../lib/api";
import "./Login.css";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  studyBuddy?: string;
  [key: string]: unknown;
};

type AuthResponse = {
  message?: string;
  token?: string;
  user?: AuthUser;
};

type LoginProps = {
  authNotice?: string;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login({ authNotice = "" }: LoginProps) {
  const [isSignup, setIsSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(true);
  const [showForgotInfo, setShowForgotInfo] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(authNotice);

  // Pre-warm backend serverless function & MongoDB connection while user types
  useEffect(() => {
    fetch(apiUrl("/api/health")).catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setShowForgotInfo(false);

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (isSignup && trimmedName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (isSignup && password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (!isSignup && !password) {
      setError("Please enter your password.");
      return;
    }

    if (isSignup && !agreedToTerms) {
      setError("Please agree to the Terms and Privacy Policy to continue.");
      return;
    }

    setLoading(true);

    try {
      const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
      const body = isSignup
        ? { name: trimmedName, email: normalizedEmail, password }
        : { email: normalizedEmail, password };

      let authData = await apiFetch<AuthResponse>(endpoint, {
        method: "POST",
        auth: false,
        body: JSON.stringify(body),
      });

      // Fallback login if backend signup didn't return a token
      if (isSignup && !authData.token) {
        authData = await apiFetch<AuthResponse>("/api/auth/login", {
          method: "POST",
          auth: false,
          body: JSON.stringify({ email: normalizedEmail, password }),
        });
      }

      if (!authData.token || !authData.user) {
        throw new Error("Authentication succeeded, but session data was incomplete.");
      }

      setAuthSession(authData.token, authData.user);

      if (authData.user.studyBuddy) {
        localStorage.setItem("studyBuddy", authData.user.studyBuddy);
        window.history.pushState({}, "", "/dashboard");
      } else {
        window.history.pushState({}, "", "/study-buddy");
      }
      window.dispatchEvent(new Event("aven:navigate"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to complete authentication."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-glow glow-one" />
      <div className="login-glow glow-two" />

      <motion.section
        className="login-card"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <div className="login-brand">
          <div className="login-brand-icon">A</div>
          <div>
            <h1>AVEN</h1>
            <p>Academic Virtual Empowerment Network</p>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={isSignup ? "signup" : "login"}
            className="login-heading"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
          >
            <span>{isSignup ? "GET STARTED" : "WELCOME BACK"}</span>
            <h2>{isSignup ? "Create your AVEN account" : "Sign in to AVEN"}</h2>
            <p>
              {isSignup
                ? "Organize your classes, focus sessions, and AI study tools in one place."
                : "Your academic planner, timetable, and study companion — ready when you are."}
            </p>
          </motion.div>
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="login-form" noValidate>
          {isSignup && (
            <div className="login-field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                type="text"
                placeholder="Enter your full name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="login-field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              placeholder="you@university.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="login-field">
            <div className="login-label-row">
              <label htmlFor="auth-password">Password</label>
              {!isSignup && (
                <button
                  type="button"
                  className="forgot-link"
                  onClick={() => setShowForgotInfo((prev) => !prev)}
                >
                  Forgot password?
                </button>
              )}
            </div>

            <div className="password-box">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                placeholder={isSignup ? "At least 6 characters" : "Enter your password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {showForgotInfo && !isSignup && (
            <p className="login-info" role="status">
              Self-service password reset via email is not enabled on this server yet. Contact your AVEN administrator if you are locked out.
            </p>
          )}

          {isSignup && (
            <label className="terms-row">
              <input
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
              />
              <span>
                I agree to the <strong>Terms</strong> and <strong>Privacy Policy</strong>
              </span>
            </label>
          )}

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="login-button"
            disabled={loading}
          >
            <span>
              {loading
                ? isSignup
                  ? "Creating account..."
                  : "Signing in..."
                : isSignup
                ? "Create Account"
                : "Sign In"}
            </span>
            <span>→</span>
          </button>
        </form>

        <div className="login-switch">
          <span>
            {isSignup ? "Already have an account?" : "New to AVEN?"}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsSignup((prev) => !prev);
              setShowPassword(false);
              setShowForgotInfo(false);
              setError("");
            }}
          >
            {isSignup ? "Sign in" : "Create account"}
          </button>
        </div>

        <div className="login-footer">
          AVEN · Academic Virtual Empowerment Network
        </div>
      </motion.section>
    </main>
  );
}
