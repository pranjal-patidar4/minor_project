
import "./Login.css";
import studentTeam from "../assets/student-team.png";

function Login() {
  return (
    <main className="login-page">
      {/* Left Panel */}
      <section className="login-left">
        <div className="login-left-content">
          <div className="login-cap">🎓</div>

          <h1>Welcome Back!</h1>

          <p>
            Login to continue your
            <br />
            student journey
          </p>

          <img
            src={studentTeam}
            alt="Students studying together"
            className="login-students"
          />
        </div>
      </section>

      {/* Right Panel */}
      <section className="login-right">
        <div className="login-form-container">
          <h2>🎓 Student Community</h2>

          <form>
            <label>Email Address</label>
            <div className="login-input">
              <span>✉</span>
              <input
                type="email"
                placeholder="Email Address"
              />
            </div>

            <label>Password</label>
            <div className="login-input">
              <span>🔒</span>
              <input
                type="password"
                placeholder="Password"
              />
            </div>

            <div className="login-options">
              <label>
                <input type="checkbox" />
                Remember me
              </label>

              <a href="#">Forgot Password?</a>
            </div>

            <button type="submit">Login</button>
          </form>

          <p className="signup-text">
            Don't have an account? <a href="#">Register</a>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;