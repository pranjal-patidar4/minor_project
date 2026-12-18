import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  createAnnouncement,
  fetchAdminOverview,
  seedPresentationDemoData,
  updateUserRole,
  type AdminOverview,
  type AuthUser,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type AdminPanelProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
};

function AdminPanel({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
}: AdminPanelProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [noticeText, setNoticeText] = useState("");
  const [noticeTag, setNoticeTag] = useState("Teacher Notice");
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      const res = await seedPresentationDemoData();
      loadOverview();
      setFeedback({
        type: "success",
        text: `Presentation data ready in MongoDB (${res.totals.students ?? 0} students, ${res.totals.communities ?? 0} communities, ${res.totals.files ?? 0} files).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not seed demo data.",
      });
    } finally {
      setSeeding(false);
    }
  };

  const loadOverview = () => {
    fetchAdminOverview()
      .then(setOverview)
      .catch(() => setOverview(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleToggleRole = async (user: AuthUser) => {
    if (isGuest || !currentUser) {
      setFeedback({ type: "error", text: "Please login to manage user roles." });
      return;
    }

    const nextRole = user.role === "admin" ? "member" : "admin";
    try {
      const updated = await updateUserRole(user.id, nextRole);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
            }
          : prev
      );
      setFeedback({
        type: "success",
        text: `Updated ${updated.username} role to ${updated.role}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update role.",
      });
    }
  };

  const handleBroadcast = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setFeedback({ type: "error", text: "Please login to post official notices." });
      return;
    }
    try {
      const created = await createAnnouncement({
        title: noticeText.trim(),
        tag: noticeTag.trim() || "Teacher Notice",
      });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              counts: { ...prev.counts, announcements: prev.counts.announcements + 1 },
              announcements: [created, ...prev.announcements],
            }
          : prev
      );
      setNoticeText("");
      setFeedback({ type: "success", text: "Official notice broadcast to students!" });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not broadcast notice.",
      });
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
        activePage="admin"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Admin / Teacher Workspace</h2>
            <p>Manage registered campus accounts, communities, and official notices</p>
          </div>
          <div className="wp-header-actions">
            <button
              type="button"
              className="wp-primary-btn"
              onClick={handleSeedDemo}
              disabled={seeding}
            >
              {seeding ? "Loading..." : "Load Presentation Demo Data"}
            </button>
            <span className="wp-badge">
              Role: {isGuest ? "Guest Preview" : currentUser?.role || "member"}
            </span>
          </div>
        </header>

        {feedback && (
          <div className={`wp-notice ${feedback.type}`}>{feedback.text}</div>
        )}

        <section className="dashboard-stats">
          <div className="dashboard-card">
            <div className="stat-icon purple">👤</div>
            <h3>Registered Users</h3>
            <h2>{(overview?.counts.users ?? 0).toString().padStart(2, "0")}</h2>
            <p>Auth accounts in MongoDB</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon blue">🎓</div>
            <h3>Student Profiles</h3>
            <h2>{(overview?.counts.students ?? 0).toString().padStart(2, "0")}</h2>
            <p>Directory profiles</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon orange">📁</div>
            <h3>Shared Files</h3>
            <h2>{(overview?.counts.files ?? 0).toString().padStart(2, "0")}</h2>
            <p>Study notes uploaded</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon green">📢</div>
            <h3>Notices</h3>
            <h2>{(overview?.counts.announcements ?? 0).toString().padStart(2, "0")}</h2>
            <p>Campus announcements</p>
          </div>
        </section>

        <div className="wp-two-col">
          <section className="wp-card">
            <h3>Registered Accounts</h3>
            <p>Users stored in the MongoDB `users` collection.</p>
            {loading ? (
              <p>Loading accounts...</p>
            ) : !overview || overview.users.length === 0 ? (
              <p>No registered accounts found.</p>
            ) : (
              <div className="wp-table-wrap">
                <table className="wp-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.full_name || user.username}</td>
                        <td>{user.email}</td>
                        <td>
                          <span className="wp-badge">{user.role}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="wp-secondary-btn"
                            onClick={() => handleToggleRole(user)}
                          >
                            Switch to {user.role === "admin" ? "member" : "admin"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <form className="wp-form-card" onSubmit={handleBroadcast}>
              <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
                Quick Teacher / Admin Notice
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <input
                  className="wp-input"
                  value={noticeTag}
                  onChange={(e) => setNoticeTag(e.target.value)}
                  placeholder="Tag (e.g. Teacher Notice)"
                />
                <textarea
                  className="wp-textarea"
                  rows={3}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder="Write an official announcement for students..."
                  required
                />
                <button type="submit" className="wp-primary-btn">
                  Broadcast Notice
                </button>
              </div>
            </form>

            <div className="wp-card">
              <h3>Active Communities</h3>
              <p>Monitored student groups in MongoDB.</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(overview?.communities ?? []).map((community) => (
                  <div className="wp-meta-row" key={community.id}>
                    <strong style={{ color: "var(--sc-text)" }}>{community.name}</strong>
                    <span>{community.members.toLocaleString()} members</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default AdminPanel;
