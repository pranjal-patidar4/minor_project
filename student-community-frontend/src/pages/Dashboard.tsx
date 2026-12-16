import Sidebar from "../components/Sidebar";
import "./Dashboard.css";

function Dashboard({
  onLogout,
  onCampusClick,
  onCommunitiesClick,
  onChatClick,
  onProfileClick,
}: {
  onLogout: () => void;
  onCampusClick: () => void;
  onCommunitiesClick:() => void;
  onChatClick:() => void;
  onProfileClick:() => void;
}) {
  return (
    <div className="dashboard-layout">

     <Sidebar
  onLogout={onLogout}
  onCampusClick={onCampusClick}
  onCommunitiesClick={onCommunitiesClick}
  onChatClick={onChatClick}
  onProfileClick={onProfileClick}
  activePage="dashboard"
/>

      <main className="dashboard-main">

       {/* Top Navbar */}
<header className="dashboard-header">

  <div className="dashboard-title">
    <h2>Dashboard</h2>
    <p>Welcome to your student community workspace</p>
  </div>

  <div className="dashboard-search">
    <span>⌕</span>
    <input
      type="text"
      placeholder="Search students, communities, files..."
    />
    <span className="search-shortcut">⌘ K</span>
  </div>

  <div className="dashboard-header-actions">
    <button type="button" className="notification-btn">
      🔔
    </button>

    <div className="dashboard-user">
      <div className="user-avatar">S</div>
      <div>
        <strong>Student</strong>
        <small>Member</small>
      </div>
    </div>
  </div>

</header>
        {/* Welcome Banner */}
        <section className="dashboard-welcome">
          <div>
            <span className="welcome-tag">STUDENT COMMUNITY</span>
            <h1>Welcome Back, Student! 👋</h1>
            <p>
              Connect with your campus, share knowledge
              and grow together.
            </p>
          </div>

          <div className="welcome-decoration">
            <div className="decoration-circle">SC</div>
          </div>
        </section>

        {/* Statistics */}
        <section className="dashboard-stats">

          <div className="dashboard-card">
            <div className="stat-icon purple">👥</div>
            <h3>Communities</h3>
            <h2>08</h2>
            <p>Your joined communities</p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon blue">💬</div>
            <h3>Messages</h3>
            <h2>24</h2>
            <p>Your total messages</p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon orange">📁</div>
            <h3>Shared Files</h3>
            <h2>12</h2>
            <p>Files shared with you</p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon green">📢</div>
            <h3>Announcements</h3>
            <h2>05</h2>
            <p>Latest campus updates</p>
          </div>

        </section>

        {/* Dashboard Sections */}
        <section className="dashboard-sections">

          <div className="dashboard-panel">
            <h3>Quick Actions</h3>

            <div className="quick-action">
              <span>👥</span>
              <p>Explore Communities</p>
              <b>→</b>
            </div>

            <div className="quick-action">
              <span>💬</span>
              <p>Start a Conversation</p>
              <b>→</b>
            </div>

            <div className="quick-action">
              <span>📚</span>
              <p>Upload Notes</p>
              <b>→</b>
            </div>

            <div className="quick-action">
              <span>🤖</span>
              <p>Ask AI Assistant</p>
              <b>→</b>
            </div>
          </div>

          <div className="dashboard-panel">
            <h3>Upcoming Events</h3>
            <div className="empty-state">
              <span>📅</span>
              <p>No upcoming events</p>
              <small>New events will appear here.</small>
            </div>
          </div>

          <div className="dashboard-panel">
            <h3>Recent Activity</h3>
            <div className="activity-item">
              <span>🎓</span>
              <div>
                <p>Welcome to Student Community!</p>
                <small>Start exploring your campus</small>
              </div>
            </div>
          </div>

          <div className="dashboard-panel">
            <h3>Latest Announcements</h3>
            <div className="empty-state">
              <span>📢</span>
              <p>No new announcements</p>
              <small>Campus updates will appear here.</small>
            </div>
          </div>

        </section>

      </main>
    </div>
  );
}

export default Dashboard;