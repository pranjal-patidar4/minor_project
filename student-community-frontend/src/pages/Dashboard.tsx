import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  fetchDashboard,
  seedPresentationDemoData,
  type AuthUser,
  type DashboardData,
} from "../lib/api";
import "./Dashboard.css";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function Dashboard({
  onLogout,
  onCampusClick,
  onCommunitiesClick,
  onChatClick,
  onProfileClick,
  onAIClick,
  currentUser,
  isGuest = false,
}: {
  onLogout: () => void;
  onCampusClick: () => void;
  onCommunitiesClick: () => void;
  onChatClick: () => void;
  onProfileClick: () => void;
  onAIClick?: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
}) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [demoNotice, setDemoNotice] = useState("");

  useEffect(() => {
    let active = true;

    fetchDashboard()
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setLoadError("");
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : "Could not load live dashboard data."
        );
      });

    return () => {
      active = false;
    };
  }, [currentUser?.email, isGuest]);

  const handleLoadDemoData = async () => {
    setSeeding(true);
    setDemoNotice("");
    try {
      const result = await seedPresentationDemoData();
      const latest = await fetchDashboard();
      setDashboard(latest);
      setDemoNotice(
        `Presentation demo data loaded in MongoDB Atlas (${result.totals.students ?? 0} students, ${result.totals.communities ?? 0} communities, ${result.totals.files ?? 0} files, ${result.totals.announcements ?? 0} announcements, ${result.totals.events ?? 0} events).`
      );
    } catch (err) {
      setDemoNotice(
        err instanceof Error ? err.message : "Could not load demo data."
      );
    } finally {
      setSeeding(false);
    }
  };

  const displayName =
    currentUser?.full_name ||
    currentUser?.username ||
    (isGuest ? "Guest User" : "Student");

  const userInitials = getInitials(displayName);
  const loadingStats = dashboard === null && !loadError;
  const stats = dashboard?.stats ?? {
    communities: 0,
    totalCommunities: 0,
    messages: 0,
    sharedFiles: 0,
    announcements: 0,
  };
  const formatStat = (value: number) =>
    loadingStats ? "--" : value.toString().padStart(2, "0");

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
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && searchQuery.trim()) {
                  onProfileClick();
                }
              }}
              placeholder="Search students, communities, files..."
            />
            <span className="search-shortcut">⌘ K</span>
          </div>

          <div className="dashboard-header-actions">
            <button type="button" className="notification-btn">
              🔔
            </button>

            <div className="dashboard-user">
              <div className="user-avatar">{userInitials}</div>
              <div>
                <strong>{displayName}</strong>
                <small>{isGuest ? "Guest Access" : currentUser?.role || "Member"}</small>
              </div>
            </div>
          </div>
        </header>

        {/* Welcome Banner */}
        <section className="dashboard-welcome">
          <div>
            <span className="welcome-tag">STUDENT COMMUNITY</span>
            <h1>Welcome Back, {displayName}! 👋</h1>
            <p>
              Connect with your campus, share knowledge and grow together.
            </p>
            <button
              type="button"
              onClick={handleLoadDemoData}
              disabled={seeding}
              style={{
                marginTop: "14px",
                padding: "10px 18px",
                borderRadius: "10px",
                border: "none",
                background: "#ffffff",
                color: "#5b32b4",
                fontWeight: 700,
                fontSize: "13px",
                cursor: seeding ? "not-allowed" : "pointer",
              }}
            >
              {seeding ? "Loading MongoDB Demo Data..." : "Load Presentation Demo Data"}
            </button>
          </div>

          <div className="welcome-decoration">
            <div className="decoration-circle">SC</div>
          </div>
        </section>

        {demoNotice && (
          <div
            role="status"
            style={{
              marginBottom: "18px",
              padding: "12px 16px",
              borderRadius: "12px",
              background: "var(--sc-success-bg)",
              border: "1px solid var(--sc-success-border)",
              color: "var(--sc-success-text)",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {demoNotice}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            style={{
              marginBottom: "18px",
              padding: "12px 16px",
              borderRadius: "12px",
              background: "var(--sc-error-bg)",
              border: "1px solid var(--sc-error-border)",
              color: "var(--sc-error-text)",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {loadError}
          </div>
        )}

        {/* Statistics */}
        <section className="dashboard-stats">
          <div className="dashboard-card">
            <div className="stat-icon purple">👥</div>
            <h3>Communities</h3>
            <h2>{formatStat(stats.communities)}</h2>
            <p>
              {dashboard
                ? `Joined out of ${stats.totalCommunities} total`
                : "Your joined communities"}
            </p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon blue">💬</div>
            <h3>Messages</h3>
            <h2>{formatStat(stats.messages)}</h2>
            <p>Messages in your conversations</p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon orange">📁</div>
            <h3>Shared Files</h3>
            <h2>{formatStat(stats.sharedFiles)}</h2>
            <p>Shared files &amp; study notes</p>
          </div>

          <div className="dashboard-card">
            <div className="stat-icon green">📢</div>
            <h3>Announcements</h3>
            <h2>{formatStat(stats.announcements)}</h2>
            <p>Latest campus updates</p>
          </div>
        </section>

        {/* Dashboard Sections */}
        <section className="dashboard-sections">
          <div className="dashboard-panel">
            <h3>Quick Actions</h3>

            <div
              className="quick-action"
              role="button"
              tabIndex={0}
              onClick={onCommunitiesClick}
              onKeyDown={(e) => e.key === "Enter" && onCommunitiesClick()}
            >
              <span>👥</span>
              <p>Explore Communities</p>
              <b>→</b>
            </div>

            <div
              className="quick-action"
              role="button"
              tabIndex={0}
              onClick={onChatClick}
              onKeyDown={(e) => e.key === "Enter" && onChatClick()}
            >
              <span>💬</span>
              <p>Start a Conversation</p>
              <b>→</b>
            </div>

            <div
              className="quick-action"
              role="button"
              tabIndex={0}
              onClick={onProfileClick}
              onKeyDown={(e) => e.key === "Enter" && onProfileClick()}
            >
              <span>📚</span>
              <p>Browse Student Directory</p>
              <b>→</b>
            </div>

            <div
              className="quick-action"
              role="button"
              tabIndex={0}
              onClick={() => onAIClick?.()}
              onKeyDown={(e) => e.key === "Enter" && onAIClick?.()}
            >
              <span>🤖</span>
              <p>Ask AI Assistant</p>
              <b>→</b>
            </div>
          </div>

          <div className="dashboard-panel">
            <h3>Upcoming Events</h3>
            {dashboard?.events && dashboard.events.length > 0 ? (
              dashboard.events.map((event) => (
                <div className="activity-item" key={event.id}>
                  <span>📅</span>
                  <div>
                    <p>{event.title}</p>
                    <small>
                      {event.date} · {event.location}
                    </small>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <span>📅</span>
                <p>No upcoming events</p>
                <small>New events will appear here.</small>
              </div>
            )}
          </div>

          <div className="dashboard-panel">
            <h3>Recent Activity</h3>
            <div className="activity-item">
              <span>🎓</span>
              <div>
                <p>Welcome to Student Community!</p>
                <small>Connected to MongoDB Atlas workspace</small>
              </div>
            </div>
          </div>

          <div className="dashboard-panel">
            <h3>Latest Announcements</h3>
            {dashboard?.announcements && dashboard.announcements.length > 0 ? (
              dashboard.announcements.map((item) => (
                <div className="activity-item" key={item.id}>
                  <span>📢</span>
                  <div>
                    <p>{item.title}</p>
                    <small>
                      {item.tag} · {item.time}
                    </small>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <span>📢</span>
                <p>No new announcements</p>
                <small>Campus updates will appear here.</small>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
