
import { useState } from "react";
import Header from "./components/Header";
import Login from "./pages/Login";
import "./components/Home.css";

function App() {
  const [showLogin, setShowLogin] = useState(false);

  if (showLogin) {
    return <Login />;
  }

  return (
    <>
      <Header />

      <main className="home-page">
        <section className="welcome-banner">
          <div className="welcome-content">
            <h1>
              Connect with students,
              <br />
              share knowledge and grow together.
            </h1>

            <p>
              Join communities, discuss topics
              and explore opportunities.
            </p>

            <button onClick={() => setShowLogin(true)}>
              Get Started →
            </button>
          </div>

          <div className="welcome-illustration">
            <span>👩🏻‍💻</span>
            <span>👨🏻‍🎓</span>
            <span>👩🏽‍🎓</span>
          </div>
        </section>

        <section className="quick-access">
          <h2>Quick Access</h2>

          <div className="access-cards">
            <div className="access-card">
              <span>💬</span>
              <p>Chat</p>
            </div>

            <div className="access-card">
              <span>👥</span>
              <p>Communities</p>
            </div>

            <div className="access-card">
              <span>📚</span>
              <p>Resources</p>
            </div>

            <div className="access-card">
              <span>🤖</span>
              <p>AI Assistant</p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

export default App;