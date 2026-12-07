import { useState, type FormEvent } from "react";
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
}: {
  onSignup: () => void;
  onGuest: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!email.trim() || !password.trim()) {
      alert("Please enter your email and password.");
      return;
    }

    alert("Login UI is ready! Backend connection will be added later.");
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

            <p>
              Connect, Share & Grow Together.
            </p>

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

          <form onSubmit={handleLogin}>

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
                <input type="checkbox" />
                <span>Remember me</span>
              </label>

              <a
                href="#"
                onClick={(e) => e.preventDefault()}
              >
                Forgot Password?
              </a>

            </div>

            <button type="submit" className="login-submit">
              Login
              <span>→</span>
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
  <button
    type="button"
    onClick={onGuest}
  >
    Continue as Guest →
  </button>
</div>

        </div>

      </section>

    </main>
  );
}

export default Login;