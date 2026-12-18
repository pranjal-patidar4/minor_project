import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  fetchDashboard,
  getStoredLoginTime,
  type AuthUser,
  type DashboardData,
} from "../lib/api";
import type { ThemeMode } from "../lib/theme";
import "./Dashboard.css";
import "./WorkspacePages.css";

type SettingsProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
};

function Settings({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
  theme,
  onThemeChange,
}: SettingsProps) {
  const isDark = theme === "dark";
  const [stats, setStats] = useState<DashboardData["stats"] | null>(null);
  const loginTimeIso = getStoredLoginTime();

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((data) => {
        if (active) setStats(data.stats);
      })
      .catch(() => {
        // Keep graceful fallback if backend is unreachable
      });
    return () => {
      active = false;
    };
  }, [currentUser?.email, isGuest]);

  const userName = isGuest
    ? "Guest User"
    : currentUser?.full_name || currentUser?.username || "Student";

  const formattedLoginTime = isGuest
    ? "Guest session"
    : loginTimeIso
      ? new Date(loginTimeIso).toLocaleString()
      : "Active session";

  const studentCountText = stats ? String(stats.students ?? 0) : "--";
  const connectedCommunitiesText = stats
    ? `${stats.communities} connected (of ${stats.totalCommunities})`
    : "--";

  return (
    <div className="dashboard-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        onProfileClick={onProfile}
        activePage="settings"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Settings</h2>
            <p>Customize your theme appearance and view your account summary</p>
          </div>
          <span className="wp-badge">
            {isGuest ? "Guest Session" : `@${currentUser?.username || "student"}`}
          </span>
        </header>

        <div className="wp-two-col">
          <section className="wp-card">
            <div className="wp-theme-header">
              <div>
                <h3>Appearance &amp; Theme</h3>
                <p>
                  Switch between Light and Dark theme across the entire Student Community
                  platform. Your choice is saved automatically.
                </p>
              </div>
              <span className="wp-badge">
                {isDark ? "🌙 Dark Active" : "☀️ Light Active"}
              </span>
            </div>

            <div className="wp-theme-options" role="radiogroup" aria-label="Theme selection">
              <button
                type="button"
                role="radio"
                aria-checked={!isDark}
                className={`wp-theme-option ${!isDark ? "active" : ""}`}
                onClick={() => onThemeChange("light")}
              >
                <span className="wp-theme-icon" aria-hidden="true">☀️</span>
                <div>
                  <strong>Light Theme</strong>
                  <small>Bright lavender workspace for daytime reading</small>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={isDark}
                className={`wp-theme-option ${isDark ? "active" : ""}`}
                onClick={() => onThemeChange("dark")}
              >
                <span className="wp-theme-icon" aria-hidden="true">🌙</span>
                <div>
                  <strong>Dark Theme</strong>
                  <small>Low-glare deep slate surface for comfortable night study</small>
                </div>
              </button>
            </div>

            <div className="wp-theme-footer">
              <div>
                <strong className="wp-meta-value">Student Profile</strong>
                <p style={{ margin: "4px 0 0" }}>
                  Create or browse student profiles directly from the Student Profile directory.
                </p>
              </div>
              <button type="button" className="wp-secondary-btn" onClick={onProfile}>
                Open Student Profile →
              </button>
            </div>
          </section>

          <section className="wp-card">
            <h3>Account &amp; Activity Info</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              <div className="wp-meta-row">
                <span>User Name</span>
                <strong className="wp-meta-value">{userName}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Email</span>
                <strong className="wp-meta-value">
                  {currentUser?.email || "Guest mode"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>Time of Login</span>
                <strong className="wp-meta-value">{formattedLoginTime}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Number of Students</span>
                <strong className="wp-meta-value">{studentCountText}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Communities Connected</span>
                <strong className="wp-meta-value">{connectedCommunitiesText}</strong>
              </div>
            </div>

            <div style={{ marginTop: "20px" }}>
              <button type="button" className="wp-secondary-btn" onClick={onLogout}>
                Sign Out / Switch Account
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default Settings;
