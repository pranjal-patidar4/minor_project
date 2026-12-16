import { useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import { API_BASE_URL, updateCurrentUser, type AuthUser } from "../lib/api";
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
  onUserUpdated?: (user: AuthUser) => void;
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
  onUserUpdated,
}: SettingsProps) {
  const [fullName, setFullName] = useState(currentUser?.full_name || "");
  const [college, setCollege] = useState(currentUser?.college || "Acropolis Institute");
  const [department, setDepartment] = useState(currentUser?.department || "Computer Science");
  const [year, setYear] = useState(currentUser?.year || "3rd Year");
  const [bio, setBio] = useState(currentUser?.bio || "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setStatus({
        type: "error",
        text: "You are in Guest mode. Please login to save profile settings to MongoDB.",
      });
      return;
    }

    setSaving(true);
    setStatus(null);
    try {
      const updated = await updateCurrentUser({
        full_name: fullName,
        college,
        department,
        year,
        bio,
      });
      onUserUpdated?.(updated);
      setStatus({
        type: "success",
        text: "Profile settings saved to MongoDB!",
      });
    } catch (err) {
      setStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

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
            <p>Manage your Student Community profile and workspace connection</p>
          </div>
          <span className="wp-badge">
            {isGuest ? "Guest Session" : `@${currentUser?.username || "student"}`}
          </span>
        </header>

        {status && (
          <div className={`wp-notice ${status.type}`}>{status.text}</div>
        )}

        <div className="wp-two-col">
          <form className="wp-form-card" onSubmit={handleSave}>
            <h3 style={{ marginTop: 0, color: "#28134b" }}>Profile Details</h3>
            <div className="wp-form-grid">
              <div>
                <label className="wp-label" htmlFor="set-name">Full Name</label>
                <input
                  id="set-name"
                  className="wp-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="set-college">College / Institute</label>
                <input
                  id="set-college"
                  className="wp-input"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="set-dept">Department</label>
                <input
                  id="set-dept"
                  className="wp-input"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="set-year">Academic Year</label>
                <select
                  id="set-year"
                  className="wp-select"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                >
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>4th Year</option>
                </select>
              </div>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label className="wp-label" htmlFor="set-bio">Short Bio</label>
              <textarea
                id="set-bio"
                className="wp-textarea"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell classmates about your interests and skills..."
              />
            </div>

            <button type="submit" className="wp-primary-btn" disabled={saving}>
              {saving ? "Saving..." : "Save Profile Settings"}
            </button>
          </form>

          <section className="wp-card">
            <h3>Account & Connection Info</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              <div className="wp-meta-row">
                <span>Account Email</span>
                <strong style={{ color: "#28134b" }}>
                  {currentUser?.email || "Guest mode"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>Role</span>
                <span className="wp-badge">
                  {currentUser?.role || "guest"}
                </span>
              </div>
              <div className="wp-meta-row">
                <span>Backend API</span>
                <strong style={{ color: "#28134b" }}>{API_BASE_URL}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Database</span>
                <strong style={{ color: "#047857" }}>MongoDB Atlas (commu_platform)</strong>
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
