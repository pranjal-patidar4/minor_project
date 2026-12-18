import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  canManageTarget,
  cleanupFakeContent,
  createAnnouncement,
  fetchAdminOverview,
  isAnyAdmin,
  resolveApiUrl,
  reviewUploadRequest,
  updateUserAdminScopes,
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
  onUserUpdated?: (user: AuthUser) => void;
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
  onUserUpdated,
}: AdminPanelProps) {
  const isGlobalAdmin = !isGuest && currentUser?.role === "admin";
  const hasAnyAdminRole = !isGuest && isAnyAdmin(currentUser);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [noticeText, setNoticeText] = useState("");
  const [noticeTag, setNoticeTag] = useState("College Notice");
  const [sourceType, setSourceType] = useState<"college" | "community">("college");
  const [sourceName, setSourceName] = useState("Acropolis Institute");
  const [cleaning, setCleaning] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [assignedColleges, setAssignedColleges] = useState<string[]>([]);
  const [assignedCommunities, setAssignedCommunities] = useState<string[]>([]);
  const [savingScopes, setSavingScopes] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const syncScopeSelection = (user: AuthUser | undefined) => {
    if (!user) return;
    setSelectedUserId(user.id);
    setAssignedColleges(user.adminColleges || []);
    setAssignedCommunities(user.adminCommunities || []);
  };

  const loadOverview = () => {
    fetchAdminOverview()
      .then((data) => {
        setOverview(data);
        const firstCollege = data.universities?.[0]?.name;
        if (firstCollege) {
          setSourceName((prev) => prev || firstCollege);
        }
        if (data.users.length > 0) {
          setSelectedUserId((prevId) => {
            const target =
              data.users.find((u) => u.id === prevId) ??
              data.users.find((u) => u.id === currentUser?.id) ??
              data.users[0];
            if (target) {
              setAssignedColleges(target.adminColleges || []);
              setAssignedCommunities(target.adminCommunities || []);
              return target.id;
            }
            return prevId;
          });
        }
      })
      .catch(() => setOverview(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectUserForScopes = (userId: string) => {
    const found = overview?.users.find((u) => u.id === userId);
    syncScopeSelection(found);
  };

  const toggleCollegeAssignment = (collegeName: string) => {
    setAssignedColleges((prev) =>
      prev.includes(collegeName)
        ? prev.filter((item) => item !== collegeName)
        : [...prev, collegeName]
    );
  };

  const toggleCommunityAssignment = (communityName: string) => {
    setAssignedCommunities((prev) =>
      prev.includes(communityName)
        ? prev.filter((item) => item !== communityName)
        : [...prev, communityName]
    );
  };

  const handleSaveScopes = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setFeedback({ type: "error", text: "Please login first to assign admins." });
      return;
    }
    if (!selectedUserId) return;

    setSavingScopes(true);
    setFeedback(null);
    try {
      const updated = await updateUserAdminScopes(selectedUserId, {
        adminColleges: assignedColleges,
        adminCommunities: assignedCommunities,
      });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
            }
          : prev
      );
      if (currentUser.id === updated.id) {
        onUserUpdated?.(updated);
      }
      window.dispatchEvent(new Event("requests-updated"));
      setFeedback({
        type: "success",
        text: `Updated admin assignments for ${updated.full_name || updated.username}!`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save admin assignments.",
      });
    } finally {
      setSavingScopes(false);
    }
  };

  const handleCleanupFake = async () => {
    if (!isGlobalAdmin) {
      setFeedback({ type: "error", text: "Only super admins can remove fake demo content." });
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
    if (!hasAnyAdminRole) {
      setFeedback({ type: "error", text: "Only College or Community admins can review requests." });
      return;
    }
    setReviewingId(requestId);
    setFeedback(null);
    try {
      await reviewUploadRequest(requestId, action);
      loadOverview();
      window.dispatchEvent(new Event("requests-updated"));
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
      if (currentUser.id === updated.id) {
        onUserUpdated?.(updated);
      }
      window.dispatchEvent(new Event("requests-updated"));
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

  const canPublishSelectedTarget =
    !isGuest && canManageTarget(currentUser, sourceType, sourceName);

  const handleBroadcast = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canPublishSelectedTarget) {
      setFeedback({
        type: "error",
        text: `You must be an admin of ${sourceName} (or Super Admin) to publish directly.`,
      });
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

  const collegeOptions = (overview?.universities ?? []).map((u) => u.name);
  const communityOptions = (overview?.communities ?? []).map((c) => c.name);
  const targetOptions = sourceType === "college" ? collegeOptions : communityOptions;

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
            <p>Decide admins for each College &amp; Community, approve requests, and publish notices</p>
          </div>
          <div className="wp-header-actions">
            {isGlobalAdmin && (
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

        {/* Assign Admins for Colleges & Communities */}
        <section className="wp-card" style={{ marginBottom: "20px" }}>
          <div className="wp-meta-row" style={{ marginBottom: "10px", flexWrap: "wrap" }}>
            <div>
              <h3 style={{ margin: 0 }}>Assign Admins for Colleges &amp; Communities</h3>
              <p style={{ margin: "4px 0 0" }}>
                Choose a user and assign which Colleges and Communities they can manage directly.
              </p>
            </div>
            <span className="wp-badge">{overview?.users.length ?? 0} Users</span>
          </div>

          {loading ? (
            <p>Loading users, colleges, and communities...</p>
          ) : !overview || overview.users.length === 0 ? (
            <p>No registered users found yet.</p>
          ) : (
            <form onSubmit={handleSaveScopes}>
              <div style={{ marginBottom: "14px" }}>
                <label className="wp-label" htmlFor="assign-user-select">
                  Select Member / Admin
                </label>
                <select
                  id="assign-user-select"
                  className="wp-select"
                  value={selectedUserId}
                  onChange={(e) => handleSelectUserForScopes(e.target.value)}
                >
                  {overview.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name || u.username} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="wp-two-col" style={{ marginBottom: "14px" }}>
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "12px",
                    background: "var(--sc-surface-alt)",
                    border: "1px solid var(--sc-border)",
                  }}
                >
                  <strong style={{ color: "var(--sc-text)", display: "block", marginBottom: "10px" }}>
                    🏫 College Admin Access
                  </strong>
                  {collegeOptions.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "13px" }}>No colleges found.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      {collegeOptions.map((college) => {
                        const checked = assignedColleges.includes(college);
                        return (
                          <label
                            key={college}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              fontSize: "13px",
                              color: "var(--sc-text)",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCollegeAssignment(college)}
                            />
                            <span>{college}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "12px",
                    background: "var(--sc-surface-alt)",
                    border: "1px solid var(--sc-border)",
                  }}
                >
                  <strong style={{ color: "var(--sc-text)", display: "block", marginBottom: "10px" }}>
                    👥 Community Admin Access
                  </strong>
                  {communityOptions.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "13px" }}>No communities found.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      {communityOptions.map((comm) => {
                        const checked = assignedCommunities.includes(comm);
                        return (
                          <label
                            key={comm}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              fontSize: "13px",
                              color: "var(--sc-text)",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCommunityAssignment(comm)}
                            />
                            <span>{comm}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <button type="submit" className="wp-primary-btn" disabled={savingScopes}>
                {savingScopes ? "Saving Assignments..." : "Save College & Community Admins"}
              </button>
            </form>
          )}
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
              {pendingRequests.map((req) => {
                const canReviewThis =
                  !isGuest && canManageTarget(currentUser, req.targetType, req.targetName);
                return (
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
                          {req.requestType === "join"
                            ? "👋 Join Request"
                            : req.requestType === "file"
                              ? "📁 File Request"
                              : "📢 Announcement Request"}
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
                      {req.requestType === "join"
                        ? `${req.requestedBy} wants to join ${req.targetName} (${req.targetType}).`
                        : req.requestType === "file"
                          ? `${req.subject} · ${req.fileType} (${req.size})${req.description ? ` — ${req.description}` : ""}`
                          : `Tag: ${req.tag}`}
                    </p>
                    {req.url && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
                        <a
                          href={resolveApiUrl(req.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="wp-secondary-btn"
                          style={{ textDecoration: "none", fontSize: "12px" }}
                        >
                          Open Attachment →
                        </a>
                        <a
                          href={resolveApiUrl(req.url, true)}
                          download={req.title}
                          className="wp-secondary-btn"
                          style={{ textDecoration: "none", fontSize: "12px" }}
                        >
                          ↓ Download
                        </a>
                      </div>
                    )}
                    {canReviewThis && (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="wp-primary-btn"
                          disabled={reviewingId === req.id}
                          onClick={() => handleReviewRequest(req.id, "approve")}
                        >
                          {reviewingId === req.id
                            ? "Processing..."
                            : req.requestType === "join"
                              ? "Approve Join"
                              : "Approve & Publish"}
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
                );
              })}
            </div>
          )}
        </section>

        <div className="wp-two-col">
          <section className="wp-card">
            <h3>Registered Accounts &amp; Assigned Scopes</h3>
            <p>Global role plus assigned College &amp; Community admin permissions.</p>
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
                      <th>Role</th>
                      <th>Assigned Colleges / Communities</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <div>{user.full_name || user.username}</div>
                          <small style={{ color: "var(--sc-text-muted)" }}>{user.email}</small>
                        </td>
                        <td>
                          <span className="wp-badge">{user.role}</span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                            {(user.adminColleges ?? []).map((c) => (
                              <span className="wp-badge" key={`col-${c}`}>🏫 {c}</span>
                            ))}
                            {(user.adminCommunities ?? []).map((cm) => (
                              <span className="wp-badge" key={`com-${cm}`}>👥 {cm}</span>
                            ))}
                            {(user.adminColleges?.length ?? 0) === 0 &&
                              (user.adminCommunities?.length ?? 0) === 0 && (
                                <small style={{ color: "var(--sc-text-muted)" }}>
                                  {user.role === "admin" ? "All (Super Admin)" : "None"}
                                </small>
                              )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="wp-secondary-btn"
                              onClick={() => handleToggleRole(user)}
                            >
                              {user.role === "admin" ? "Set member" : "Set super admin"}
                            </button>
                            <button
                              type="button"
                              className="wp-secondary-btn"
                              onClick={() => syncScopeSelection(user)}
                            >
                              Assign
                            </button>
                          </div>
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
                    const nextList = nextType === "college" ? collegeOptions : communityOptions;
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
                <button type="submit" className="wp-primary-btn" disabled={!canPublishSelectedTarget}>
                  {canPublishSelectedTarget ? "Publish Official Notice" : "Admin Access Required for Target"}
                </button>
              </div>
            </form>

            <div className="wp-card">
              <h3>College &amp; Community Admins Overview</h3>
              <p>Assigned admins per community and college.</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {collegeOptions.map((college) => {
                  const admins = (overview?.users ?? [])
                    .filter((u) => u.role === "admin" || (u.adminColleges ?? []).includes(college))
                    .map((u) => u.full_name || u.username);
                  return (
                    <div className="wp-meta-row" key={`ov-col-${college}`}>
                      <strong style={{ color: "var(--sc-text)" }}>🏫 {college}</strong>
                      <span>{admins.length > 0 ? admins.join(", ") : "No admin assigned"}</span>
                    </div>
                  );
                })}
                {communityOptions.map((comm) => {
                  const admins = (overview?.users ?? [])
                    .filter((u) => u.role === "admin" || (u.adminCommunities ?? []).includes(comm))
                    .map((u) => u.full_name || u.username);
                  return (
                    <div className="wp-meta-row" key={`ov-com-${comm}`}>
                      <strong style={{ color: "var(--sc-text)" }}>👥 {comm}</strong>
                      <span>{admins.length > 0 ? admins.join(", ") : "No admin assigned"}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default AdminPanel;
