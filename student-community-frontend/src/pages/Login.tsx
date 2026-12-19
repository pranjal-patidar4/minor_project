import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  loginUser,
  resendEmailOtp,
  verifyEmailOtp,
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
  const [infoMessage, setInfoMessage] = useState("");
  const [needsOtpVerify, setNeedsOtpVerify] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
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
    setInfoMessage("");
    setNeedsOtpVerify(false);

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
      const msg = err instanceof Error ? err.message : "Unable to login right now.";
      setError(msg);
      if (msg.toLowerCase().includes("verify your email")) {
        setNeedsOtpVerify(true);
      }
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleSendPendingOtp = async () => {
    setError("");
    setInfoMessage("");
    setOtpLoading(true);
    try {
      const res = await resendEmailOtp(email.trim());
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyPendingOtp = async () => {
    setError("");
    setInfoMessage("");
    const cleaned = otpCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setError("Please enter the 6-digit OTP code.");
      return;
    }
    setOtpLoading(true);
    try {
      const response = await verifyEmailOtp(email.trim(), cleaned);
      onAuthSuccess(response.access_token, response.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid OTP code.");
    } finally {
      setOtpLoading(false);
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

            <span>Campus Hub</span>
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
                  background: "var(--sc-error-bg)",
                  border: "1px solid var(--sc-error-border)",
                  color: "var(--sc-error-text)",
                  fontSize: "13px",
                }}
              >
                {error}
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                style={{
                  marginBottom: "14px",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  background: "var(--sc-success-bg)",
                  border: "1px solid var(--sc-success-border)",
                  color: "var(--sc-success-text)",
                  fontSize: "13px",
                }}
              >
                {infoMessage}
              </div>
            )}

            {needsOtpVerify && (
              <div
                style={{
                  marginBottom: "14px",
                  padding: "12px",
                  borderRadius: "10px",
                  background: "var(--sc-surface-alt)",
                  border: "1px solid var(--sc-border-strong)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div className="login-input" style={{ margin: 0 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    style={{ letterSpacing: "4px", fontWeight: 700, textAlign: "center" }}
                  />
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={otpLoading}
                    onClick={handleVerifyPendingOtp}
                    style={{
                      padding: "7px 12px",
                      borderRadius: "8px",
                      border: "none",
                      background: "#7545d6",
                      color: "#fff",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {otpLoading ? "Working..." : "Verify OTP"}
                  </button>
                  <button
                    type="button"
                    disabled={otpLoading}
                    onClick={handleSendPendingOtp}
                    style={{
                      padding: "7px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--sc-border-strong)",
                      background: "var(--sc-surface)",
                      color: "var(--sc-accent-text)",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Resend OTP
                  </button>
                </div>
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

          <div className="guest-login">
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
