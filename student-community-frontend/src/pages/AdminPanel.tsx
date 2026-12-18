import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  cleanupFakeContent,
  createAnnouncement,
  fetchAdminOverview,
  reviewUploadRequest,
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
  const isAdmin = !isGuest && currentUser?.role === "admin";

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [noticeText, setNoticeText] = useState("");
  const [noticeTag, setNoticeTag] = useState("College Notice");
  const [sourceType, setSourceType] = useState<"college" | "community">("college");
  const [sourceName, setSourceName] = useState("Acropolis Institute");
  const [cleaning, setCleaning] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const loadOverview = () => {
    fetchAdminOverview()
      .then((data) => {
        setOverview(data);
        const firstCollege = data.universities?.[0]?.name;
        if (firstCollege) {
          setSourceName((prev) => prev || firstCollege);
        }
      })
      .catch(() => setOverview(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleCleanupFake = async () => {
    if (!isAdmin) {
      setFeedback({ type: "error", text: "Only admins can remove fake demo content." });
      return;
    }
    setCleaning(true);
    setFeedback(null);
    try {
      const res = await cleanupFakeContent();
      loadOverview();
      const totalRemoved = Object.values(res.removed).reduce((a, b) => a + b, 0);
      setFeedback({
        type: "success",
        text:
          totalRemoved > 0
            ? `Removed ${totalRemoved} legacy fake items (files: ${res.removed.files ?? 0}, announcements: ${res.removed.announcements ?? 0}, events: ${res.removed.events ?? 0}).`
            : "No legacy fake demo notes or announcements found in MongoDB.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not clean fake demo content.",
      });
    } finally {
      setCleaning(false);
    }
  };

  const handleReviewRequest = async (requestId: number, action: "approve" | "reject") => {
    if (!isAdmin) {
      setFeedback({ type: "error", text: "Only College or Community admins can review requests." });
      return;
    }
    setReviewingId(requestId);
    setFeedback(null);
    try {
      await reviewUploadRequest(requestId, action);
      loadOverview();
      setFeedback({
        type: "success",
        text:
          action === "approve"
            ? "Request approved and published!"
            : "Request rejected.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not review request.",
      });
    } finally {
      setReviewingId(null);
    }
  };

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
    if (!isAdmin) {
      setFeedback({ type: "error", text: "Only admins can broadcast official notices directly." });
      return;
    }
    try {
      const created = await createAnnouncement({
        title: noticeText.trim(),
        tag: noticeTag.trim() || "College Notice",
        sourceType,
        sourceName: sourceName.trim(),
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
      setFeedback({ type: "success", text: `Official notice published under ${sourceName}!` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not broadcast notice.",
      });
    }
  };

  const targetOptions =
    sourceType === "college"
      ? (overview?.universities ?? []).map((u) => u.name)
      : (overview?.communities ?? []).map((c) => c.name);

  const pendingRequests = (overview?.requests ?? []).filter((r) => r.status === "pending");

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
            <h2>College &amp; Community Admin Panel</h2>
            <p>Approve student upload requests, manage roles, and publish verified notices</p>
          </div>
          <div className="wp-header-actions">
            {isAdmin && (
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={handleCleanupFake}
                disabled={cleaning}
              >
                {cleaning ? "Cleaning..." : "Remove Fake Demo Items"}
              </button>
            )}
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
            <div className="stat-icon purple">📥</div>
            <h3>Pending Requests</h3>
            <h2>{(overview?.counts.pendingRequests ?? 0).toString().padStart(2, "0")}</h2>
            <p>Files &amp; announcements awaiting review</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon blue">🎓</div>
            <h3>Student Profiles</h3>
            <h2>{(overview?.counts.students ?? 0).toString().padStart(2, "0")}</h2>
            <p>Directory profiles</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon orange">📁</div>
            <h3>Approved Files</h3>
            <h2>{(overview?.counts.files ?? 0).toString().padStart(2, "0")}</h2>
            <p>College &amp; community notes</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon green">📢</div>
            <h3>Notices</h3>
            <h2>{(overview?.counts.announcements ?? 0).toString().padStart(2, "0")}</h2>
            <p>Verified announcements</p>
          </div>
        </section>

        <section className="wp-card" style={{ marginBottom: "20px" }}>
          <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
            <h3 style={{ margin: 0 }}>Pending File &amp; Announcement Requests</h3>
            <span className="wp-badge">{pendingRequests.length} Pending</span>
          </div>
          {pendingRequests.length === 0 ? (
            <p style={{ margin: 0 }}>
              No pending upload or announcement requests right now.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    padding: "14px",
                    borderRadius: "12px",
                    background: "var(--sc-surface-alt)",
                    border: "1px solid var(--sc-border)",
                  }}
                >
                  <div className="wp-meta-row" style={{ marginBottom: "6px", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <span className="wp-badge">
                        {req.requestType === "file" ? "📁 File Request" : "📢 Announcement Request"}
                      </span>
                      <span className="wp-badge">
                        {req.targetType === "community" ? "👥" : "🏫"} {req.targetName}
                      </span>
                    </div>
                    <span>
                      From {req.requestedBy} ({req.requestedByEmail}) · {req.createdAt}
                    </span>
                  </div>
                  <strong style={{ color: "var(--sc-text)", display: "block", marginBottom: "4px" }}>
                    {req.title}
                  </strong>
                  <p style={{ margin: "0 0 10px", fontSize: "13px" }}>
                    {req.requestType === "file"
                      ? `${req.subject} · ${req.fileType} (${req.size})${req.description ? ` — ${req.description}` : ""}`
                      : `Tag: ${req.tag}`}
                  </p>
                  {isAdmin && (
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="wp-primary-btn"
                        disabled={reviewingId === req.id}
                        onClick={() => handleReviewRequest(req.id, "approve")}
                      >
                        {reviewingId === req.id ? "Processing..." : "Approve & Publish"}
                      </button>
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        disabled={reviewingId === req.id}
                        onClick={() => handleReviewRequest(req.id, "reject")}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="wp-two-col">
          <section className="wp-card">
            <h3>Registered Accounts</h3>
            <p>Manage member and college/community admin roles.</p>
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
                Publish Official College / Community Notice
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <select
                  className="wp-select"
                  value={sourceType}
                  onChange={(e) => {
                    const nextType = e.target.value as "college" | "community";
                    setSourceType(nextType);
                    const nextList =
                      nextType === "college"
                        ? (overview?.universities ?? []).map((u) => u.name)
                        : (overview?.communities ?? []).map((c) => c.name);
                    setSourceName(nextList[0] || "");
                  }}
                >
                  <option value="college">College</option>
                  <option value="community">Community</option>
                </select>
                {targetOptions.length > 0 ? (
                  <select
                    className="wp-select"
                    value={sourceName}
                    onChange={(e) => setSourceName(e.target.value)}
                  >
                    {targetOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="wp-input"
                    value={sourceName}
                    onChange={(e) => setSourceName(e.target.value)}
                    placeholder="College or Community name"
                  />
                )}
                <input
                  className="wp-input"
                  value={noticeTag}
                  onChange={(e) => setNoticeTag(e.target.value)}
                  placeholder="Tag (e.g. College Notice)"
                />
                <textarea
                  className="wp-textarea"
                  rows={3}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder="Write an official announcement for students..."
                  required
                />
                <button type="submit" className="wp-primary-btn" disabled={!isAdmin}>
                  {isAdmin ? "Publish Official Notice" : "Admin Role Required"}
                </button>
              </div>
            </form>

            <div className="wp-card">
              <h3>Active Communities</h3>
              <p>Monitored student groups.</p>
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
