import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  isOtpRequiredResponse,
  registerUser,
  resendEmailOtp,
  verifyEmailOtp,
  warmUpBackend,
  type AuthUser,
} from "../lib/api";
import "./Login.css";
import "./Signup.css";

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

function Signup({
  onLogin,
  onAuthSuccess,
}: {
  onLogin: () => void;
  onAuthSuccess: (token: string, user: AuthUser, isNewSignup?: boolean) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("Creating Account...");
  const [otpStep, setOtpStep] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    void warmUpBackend();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSignup = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setError("");
    setInfoMessage("");

    const cleanedUsername = username.trim();
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanedUsername)) {
      setError("Username must be 3-30 characters (letters, numbers, _ or -).");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match!");
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setLoadingLabel("Creating Account...");
    try {
      const response = await registerUser(
        {
          username: cleanedUsername,
          email: email.trim(),
          password,
          full_name: name.trim() || undefined,
        },
        {
          onRetry: () => setLoadingLabel("Waking up server, retrying..."),
        }
      );
      if (isOtpRequiredResponse(response)) {
        setOtpEmail(response.email);
        setOtpCode("");
        setInfoMessage(response.message);
        setResendCooldown(30);
        setOtpStep(true);
      } else {
        onAuthSuccess(response.access_token, response.user, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setError("");
    setInfoMessage("");
    const cleanedOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError("Please enter the 6-digit numeric verification code.");
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setLoadingLabel("Verifying OTP...");
    try {
      const response = await verifyEmailOtp(otpEmail, cleanedOtp);
      onAuthSuccess(response.access_token, response.user, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code.");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending || resendCooldown > 0 || !otpEmail) return;
    setError("");
    setInfoMessage("");
    setResending(true);
    try {
      const response = await resendEmailOtp(otpEmail);
      setInfoMessage(response.message);
      setResendCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend OTP.");
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="login-page signup-page">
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

      {/* RIGHT SIGNUP PANEL */}
      <section className="login-right signup-right">
        <div className="login-form-container signup-form-container">
          <div className="login-form-heading signup-heading">
            <h2>{otpStep ? "Verify Your Email" : "Create Account"}</h2>
            <p>
              {otpStep
                ? `Enter the 6-digit code sent to ${otpEmail}.`
                : "Join your campus community today."}
            </p>
          </div>

          {otpStep ? (
            <form onSubmit={handleVerifyOtp}>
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

              <div className="login-field">
                <label htmlFor="signup-otp">6-Digit Verification Code</label>
                <div className="login-input">
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    style={{ letterSpacing: "6px", fontWeight: 700, textAlign: "center" }}
                    required
                  />
                </div>
                <small style={{ color: "var(--sc-text-muted)", fontSize: "12px", display: "block", marginTop: "6px" }}>
                  Code expires in 10 minutes. Check your Inbox or Spam folder.
                </small>
              </div>

              <button
                type="submit"
                className="login-submit signup-submit"
                disabled={loading}
              >
                {loading && <span className="login-spinner" aria-hidden="true"></span>}
                {loading ? loadingLabel : "Verify & Continue"}
                {!loading && <span>→</span>}
              </button>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "14px",
                  fontSize: "13px",
                }}
              >
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resending || resendCooldown > 0}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--sc-accent-text)",
                    fontWeight: 600,
                    cursor: resending || resendCooldown > 0 ? "not-allowed" : "pointer",
                    opacity: resending || resendCooldown > 0 ? 0.6 : 1,
                    padding: 0,
                  }}
                >
                  {resending
                    ? "Sending..."
                    : resendCooldown > 0
                      ? `Resend code in ${resendCooldown}s`
                      : "Resend OTP"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setError("");
                    setInfoMessage("");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--sc-text-muted)",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  ← Change email
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSignup}>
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

            <div className="login-field">
              <label htmlFor="signup-name">Full Name</label>
              <div className="login-input">
                <input
                  id="signup-name"
                  type="text"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="signup-username">Username</label>
              <div className="login-input">
                <input
                  id="signup-username"
                  type="text"
                  placeholder="Choose a username (e.g. aarav_dev)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="signup-email">Email Address</label>
              <div className="login-input">
                <input
                  id="signup-email"
                  type="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="signup-password">Password</label>
              <div className="login-input">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a password (min 8 chars)"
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

            <div className="login-field">
              <label htmlFor="signup-confirm-password">Confirm Password</label>
              <div className="login-input">
                <input
                  id="signup-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="login-submit signup-submit"
              disabled={loading}
            >
              {loading && <span className="login-spinner" aria-hidden="true"></span>}
              {loading ? loadingLabel : "Create Account"}
              {!loading && <span>→</span>}
            </button>
            </form>
          )}

          <div className="login-register">
            Already have an account?
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onLogin();
              }}
            >
              Login
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

export default Signup;
