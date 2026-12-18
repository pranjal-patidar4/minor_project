import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  loginUser,
  seedPresentationDemoData,
  warmUpBackend,
  type AuthUser,
} from "../lib/api";
import "./Login.css";

function GraduationIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M5 23L32 10L59 23L32 36L5 23Z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M16 29V42C25 50 39 50 48 42V29"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M59 23V39"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="59" cy="43" r="3" fill="currentColor" />
    </svg>
  );
}

function Login({
  onSignup,
  onGuest,
  onAuthSuccess,
}: {
  onSignup: () => void;
  onGuest: () => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("Logging in...");
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    void warmUpBackend();
  }, []);

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setLoadingLabel("Logging in...");
    try {
      const response = await loginUser(trimmedEmail, password, {
        onRetry: () => setLoadingLabel("Waking up server, retrying..."),
      });
      onAuthSuccess(response.access_token, response.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to login right now.");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    if (isSubmittingRef.current) return;

    setError("");
    setEmail("aarav@campus.edu");
    setPassword("Student@123");
    isSubmittingRef.current = true;
    setLoading(true);
    setLoadingLabel("Logging in...");
    try {
      let response;
      try {
        response = await loginUser("aarav@campus.edu", "Student@123", {
          onRetry: () => setLoadingLabel("Waking up server, retrying..."),
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setLoadingLabel("Preparing demo account...");
          await seedPresentationDemoData();
          response = await loginUser("aarav@campus.edu", "Student@123", {
            onRetry: () => setLoadingLabel("Waking up server, retrying..."),
          });
        } else {
          throw err;
        }
      }
      onAuthSuccess(response.access_token, response.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      {/* LEFT WELCOME PANEL */}
      <section className="login-left">
        <div className="login-decoration login-circle-one"></div>
        <div className="login-decoration login-circle-two"></div>
        <div className="login-decoration login-circle-three"></div>

        <div className="login-dot dot-one"></div>
        <div className="login-dot dot-two"></div>
        <div className="login-dot dot-three"></div>
        <div className="login-dot dot-four"></div>

        <div className="login-left-content">
          <div className="login-brand">
            <div className="login-brand-icon">
              <GraduationIcon />
            </div>

            <span>Student Community</span>
          </div>

          <div className="login-poster-content">
            <div className="login-main-icon">
              <GraduationIcon />
              <div className="icon-glow"></div>
            </div>

            <div className="login-small-line"></div>

            <h1>
              Your Campus.
              <span>Your Community.</span>
            </h1>

            <p>Connect, Share & Grow Together.</p>

            <div className="login-bottom-icons">
              <div className="login-bottom-icon">
                <span>01</span>
                <div className="mini-icon">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M16 21V19C16 16.8 14.2 15 12 15H6C3.8 15 2 16.8 2 19V21M9 11C11.2 11 13 9.2 13 7S11.2 3 9 3 5 4.8 5 7 6.8 11 9 11ZM17 11L19 13L23 8"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>

              <div className="login-bottom-icon">
                <span>02</span>
                <div className="mini-icon">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M21 11.5A8.5 8.5 0 0 1 8.5 19L3 21L5 15.5A8.5 8.5 0 1 1 21 11.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M8 11H16M8 14H13"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              <div className="login-bottom-icon">
                <span>03</span>
                <div className="mini-icon">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20V22H6.5A2.5 2.5 0 0 1 4 19.5V4.5A2.5 2.5 0 0 1 6.5 2Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M8 7H16M8 11H16"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          <div className="login-left-footer">
            <span></span>
            A space to connect and create.
          </div>
        </div>
      </section>

      {/* RIGHT LOGIN PANEL */}
      <section className="login-right">
        <div className="login-form-container">
          <div className="login-form-heading">
            <h2>Welcome Back!</h2>
            <p>Please enter your details to login.</p>
          </div>

          <form onSubmit={handleLogin} noValidate>
            {error && (
              <div
                role="alert"
                style={{
                  marginBottom: "14px",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#b91c1c",
                  fontSize: "13px",
                }}
              >
                {error}
              </div>
            )}

            <div className="login-field">
              <label htmlFor="login-email">Email Address</label>

              <div className="login-input">
                <input
                  id="login-email"
                  type="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Password</label>

              <div className="login-input">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="remember-label">
                <input type="checkbox" defaultChecked />
                <span>Remember me</span>
              </label>

              <a href="#" onClick={(e) => e.preventDefault()}>
                Forgot Password?
              </a>
            </div>

            <button type="submit" className="login-submit" disabled={loading}>
              {loading && <span className="login-spinner" aria-hidden="true"></span>}
              {loading ? loadingLabel : "Login"}
              {!loading && <span>→</span>}
            </button>
          </form>

          <p
            style={{
              marginTop: "12px",
              fontSize: "12px",
              color: "#64748b",
              textAlign: "center",
            }}
          >
            Demo student: <strong>aarav@campus.edu</strong> / <strong>Student@123</strong>
          </p>

          <div className="login-register">
            Don't have an account?
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onSignup();
              }}
            >
              Sign Up
            </a>
          </div>

          <div className="guest-login" style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "center" }}>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              style={{
                background: "#f4f0ff",
                color: "#5b32b4",
                border: "1px solid #d9cdf7",
                borderRadius: "10px",
                padding: "9px 16px",
                fontWeight: 600,
              }}
            >
              Demo Student Login (1-Click) →
            </button>
            <span>Having trouble logging in?</span>
            <button type="button" onClick={onGuest}>
              Continue as Guest →
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

export default Login;
