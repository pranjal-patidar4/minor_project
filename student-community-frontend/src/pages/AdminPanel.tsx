import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  canManageTarget,
  cleanupFakeContent,
  createAnnouncement,
  deleteAdminUser,
  fetchAdminOverview,
  isAnyAdmin,
  resolveApiUrl,
  reviewUploadRequest,
  submitUploadRequest,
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
  const [targetPickedManually, setTargetPickedManually] = useState(false);
  const [publishingNotice, setPublishingNotice] = useState(false);
  const [noticeFeedback, setNoticeFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [assignedColleges, setAssignedColleges] = useState<string[]>([]);
  const [assignedCommunities, setAssignedCommunities] = useState<string[]>([]);
  const [savingScopes, setSavingScopes] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [emailSearch, setEmailSearch] = useState("");
  const [emailPage, setEmailPage] = useState(1);
  const EMAILS_PER_PAGE = 10;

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
        const colNames = (data.universities ?? []).map((u) => u.name).filter(Boolean);
        const commNames = (data.communities ?? []).map((c) => c.name).filter(Boolean);
        if (currentUser && currentUser.role !== "admin") {
          const managedCol = colNames.find((c) => canManageTarget(currentUser, "college", c));
          const managedComm = commNames.find((c) => canManageTarget(currentUser, "community", c));
          if (managedCol) {
            setSourceType("college");
            setSourceName(managedCol);
          } else if (managedComm) {
            setSourceType("community");
            setSourceName(managedComm);
          } else if (colNames[0]) {
            setSourceName((prev) => prev || colNames[0]);
          }
        } else if (colNames[0]) {
          setSourceName((prev) => prev || colNames[0]);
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

  const handleDeleteUser = async (user: AuthUser) => {
    if (!isGlobalAdmin || !currentUser) {
      setFeedback({ type: "error", text: "Only Super Admin can delete accounts." });
      return;
    }
    const label = user.full_name || user.username || user.email;
    const confirmed = window.confirm(
      `Delete account for ${label} (${user.email})?\nThis will permanently remove their login and student profile.`
    );
    if (!confirmed) return;

    setDeletingUserId(user.id);
    setFeedback(null);
    try {
      await deleteAdminUser(user.id);
      setOverview((prev) => {
        if (!prev) return prev;
        const nextUsers = prev.users.filter((u) => u.id !== user.id);
        return {
          ...prev,
          users: nextUsers,
          counts: {
            ...prev.counts,
            users: Math.max(0, nextUsers.length),
          },
        };
      });
      if (selectedUserId === user.id) {
        const remaining = (overview?.users ?? []).filter((u) => u.id !== user.id);
        syncScopeSelection(remaining[0]);
      }
      setFeedback({
        type: "success",
        text: `Deleted account ${user.email}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete account.",
      });
    } finally {
      setDeletingUserId(null);
    }
  };

  const collegeOptions = (overview?.universities ?? []).map((u) => u.name);
  const communityOptions = (overview?.communities ?? []).map((c) => c.name);

  let effectiveSourceType = sourceType;
  let effectiveSourceName = sourceName;
  if (!targetPickedManually && currentUser && currentUser.role !== "admin") {
    const managedCol =
      collegeOptions.find((c) => canManageTarget(currentUser, "college", c)) ||
      currentUser.adminColleges?.[0];
    const managedComm =
      communityOptions.find((c) => canManageTarget(currentUser, "community", c)) ||
      currentUser.adminCommunities?.[0];
    if (managedCol) {
      effectiveSourceType = "college";
      effectiveSourceName = managedCol;
    } else if (managedComm) {
      effectiveSourceType = "community";
      effectiveSourceName = managedComm;
    }
  }

  const canPublishSelectedTarget =
    !isGuest && canManageTarget(currentUser, effectiveSourceType, effectiveSourceName);

  const handleBroadcast = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNoticeFeedback(null);
    if (isGuest || !currentUser) {
      const msg = "Please login first to publish or request an announcement.";
      setNoticeFeedback({ type: "error", text: msg });
      setFeedback({ type: "error", text: msg });
      return;
    }
    const trimmedTitle = noticeText.trim();
    if (trimmedTitle.length < 3) {
      const msg = "Please enter at least 3 characters for the announcement.";
      setNoticeFeedback({ type: "error", text: msg });
      setFeedback({ type: "error", text: msg });
      return;
    }
    setPublishingNotice(true);
    try {
      if (canPublishSelectedTarget) {
        const created = await createAnnouncement({
          title: trimmedTitle,
          tag: noticeTag.trim() || "College Notice",
          sourceType: effectiveSourceType,
          sourceName: effectiveSourceName.trim(),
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
        window.dispatchEvent(new Event("notifications-updated"));
        const okMsg = `Official notice published under ${effectiveSourceName}!`;
        setNoticeFeedback({ type: "success", text: okMsg });
        setFeedback({ type: "success", text: okMsg });
      } else {
        const createdReq = await submitUploadRequest({
          requestType: "announcement",
          targetType: effectiveSourceType,
          targetName: effectiveSourceName.trim(),
          title: trimmedTitle,
          tag: noticeTag.trim() || "College Notice",
        });
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                counts: {
                  ...prev.counts,
                  pendingRequests: (prev.counts.pendingRequests ?? 0) + 1,
                },
                requests: [createdReq, ...(prev.requests ?? [])],
              }
            : prev
        );
        window.dispatchEvent(new Event("requests-updated"));
        window.dispatchEvent(new Event("notifications-updated"));
        const reqMsg = `Announcement request sent to ${effectiveSourceName} admins! It will appear once approved.`;
        setNoticeFeedback({ type: "success", text: reqMsg });
        setFeedback({ type: "success", text: reqMsg });
      }
      setNoticeText("");
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Could not submit notice.";
      setNoticeFeedback({ type: "error", text: errMsg });
      setFeedback({ type: "error", text: errMsg });
    } finally {
      setPublishingNotice(false);
    }
  };

  const targetOptions = effectiveSourceType === "college" ? collegeOptions : communityOptions;

  const pendingRequests = (overview?.requests ?? []).filter((r) => r.status === "pending");

  const filteredEmailUsers = (overview?.users ?? []).filter((u) => {
    const term = emailSearch.trim().toLowerCase();
    if (!term) return true;
    const name = (u.full_name || u.username || "").toLowerCase();
    const email = (u.email || "").toLowerCase();
    return name.includes(term) || email.includes(term);
  });
  const totalEmailPages = Math.max(1, Math.ceil(filteredEmailUsers.length / EMAILS_PER_PAGE));
  const safeEmailPage = Math.min(emailPage, totalEmailPages);
  const pageStartIndex = (safeEmailPage - 1) * EMAILS_PER_PAGE;
  const paginatedEmailUsers = filteredEmailUsers.slice(
    pageStartIndex,
    pageStartIndex + EMAILS_PER_PAGE
  );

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

        {/* Assign Admins for Colleges & Communities (Super Admin only) */}
        {isGlobalAdmin && (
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

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                <button type="submit" className="wp-primary-btn" disabled={savingScopes}>
                  {savingScopes ? "Saving Assignments..." : "Save College & Community Admins"}
                </button>
                {(() => {
                  const selectedUser = overview.users.find((u) => u.id === selectedUserId);
                  if (!selectedUser) return null;
                  return (
                    <button
                      type="button"
                      className="wp-secondary-btn"
                      onClick={() => handleToggleRole(selectedUser)}
                    >
                      {selectedUser.role === "admin"
                        ? "Set Selected as Member"
                        : "Set Selected as Super Admin"}
                    </button>
                  );
                })()}
              </div>
            </form>
          )}
        </section>
        )}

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
                  !isGuest &&
                  ((req.requestType === "create_community" ||
                    req.requestType === "create_university")
                    ? currentUser?.role === "admin"
                    : canManageTarget(currentUser, req.targetType, req.targetName));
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
                              : req.requestType === "create_community"
                                ? "✨ New Community Request"
                                : req.requestType === "create_university"
                                  ? "🏛 New University Request"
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
                        : req.requestType === "create_community"
                          ? `New Community · Category: ${req.category || "Technology"}${req.description ? ` — ${req.description}` : ""}`
                          : req.requestType === "create_university"
                            ? `New University · ${req.location || "India"} (${req.orgType || "Institute"})${req.description ? ` — ${req.description}` : ""}`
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
                              : req.requestType === "create_community" ||
                                  req.requestType === "create_university"
                                ? "Approve & Create"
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
            <div className="wp-meta-row" style={{ marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <h3 style={{ margin: 0 }}>Registered Emails</h3>
                <p style={{ margin: "4px 0 0" }}>
                  {isGlobalAdmin
                    ? "All registered accounts across Campus Hub (Super Admin view)."
                    : "Registered students in your assigned colleges & communities."}
                </p>
              </div>
              <span className="wp-badge">
                {filteredEmailUsers.length} {filteredEmailUsers.length === 1 ? "Student" : "Students"}
              </span>
            </div>

            <div style={{ marginBottom: "12px" }}>
              <input
                type="text"
                className="wp-input"
                value={emailSearch}
                onChange={(e) => {
                  setEmailSearch(e.target.value);
                  setEmailPage(1);
                }}
                placeholder="Search by name or email..."
              />
            </div>

            {loading ? (
              <p>Loading registered emails...</p>
            ) : filteredEmailUsers.length === 0 ? (
              <p>No registered emails found.</p>
            ) : (
              <>
                <div className="wp-table-wrap">
                  <table className="wp-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        {isGlobalAdmin && <th style={{ textAlign: "right" }}>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedEmailUsers.map((user) => {
                        const isProtected =
                          user.id === currentUser?.id ||
                          user.email.toLowerCase() === "pranjal@example.com" ||
                          user.email.toLowerCase() === "pranjal@exmaple.com";
                        return (
                          <tr key={user.id}>
                            <td>{user.full_name || user.username}</td>
                            <td style={{ color: "var(--sc-text-muted)" }}>{user.email}</td>
                            {isGlobalAdmin && (
                              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                {isProtected ? (
                                  <small style={{ color: "var(--sc-text-muted)" }}>Protected</small>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={deletingUserId === user.id}
                                    onClick={() => handleDeleteUser(user)}
                                    style={{
                                      padding: "5px 11px",
                                      borderRadius: "8px",
                                      border: "1px solid var(--sc-error-border)",
                                      background: "var(--sc-error-bg)",
                                      color: "var(--sc-error-text)",
                                      fontSize: "12px",
                                      fontWeight: 600,
                                      cursor: deletingUserId === user.id ? "not-allowed" : "pointer",
                                      opacity: deletingUserId === user.id ? 0.6 : 1,
                                    }}
                                  >
                                    {deletingUserId === user.id ? "Deleting..." : "Delete"}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalEmailPages > 1 && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                      marginTop: "14px",
                    }}
                  >
                    <small style={{ color: "var(--sc-text-muted)" }}>
                      Showing {pageStartIndex + 1}–
                      {Math.min(pageStartIndex + EMAILS_PER_PAGE, filteredEmailUsers.length)} of{" "}
                      {filteredEmailUsers.length}
                    </small>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        disabled={safeEmailPage <= 1}
                        onClick={() => setEmailPage((p) => Math.max(1, p - 1))}
                      >
                        ← Prev
                      </button>
                      {Array.from({ length: totalEmailPages }, (_, idx) => idx + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          className={
                            pageNum === safeEmailPage ? "wp-primary-btn" : "wp-secondary-btn"
                          }
                          style={{ padding: "6px 12px", minWidth: "34px" }}
                          onClick={() => setEmailPage(pageNum)}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        disabled={safeEmailPage >= totalEmailPages}
                        onClick={() => setEmailPage((p) => Math.min(totalEmailPages, p + 1))}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          <section>
            <form className="wp-form-card" onSubmit={handleBroadcast}>
              <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
                {canPublishSelectedTarget
                  ? "Publish Official College / Community Notice"
                  : `Request Announcement for ${effectiveSourceName}`}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <select
                  className="wp-select"
                  value={effectiveSourceType}
                  onChange={(e) => {
                    const nextType = e.target.value as "college" | "community";
                    setTargetPickedManually(true);
                    setSourceType(nextType);
                    const nextList = nextType === "college" ? collegeOptions : communityOptions;
                    const preferred =
                      nextList.find((n) => canManageTarget(currentUser, nextType, n)) ||
                      nextList[0] ||
                      "";
                    setSourceName(preferred);
                  }}
                >
                  <option value="college">College</option>
                  <option value="community">Community</option>
                </select>
                {targetOptions.length > 0 ? (
                  <select
                    className="wp-select"
                    value={effectiveSourceName}
                    onChange={(e) => {
                      setTargetPickedManually(true);
                      setSourceName(e.target.value);
                    }}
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
                    value={effectiveSourceName}
                    onChange={(e) => {
                      setTargetPickedManually(true);
                      setSourceName(e.target.value);
                    }}
                    placeholder="College or Community name"
                  />
                )}
                <input
                  className="wp-input"
                  value={noticeTag}
                  onChange={(e) => setNoticeTag(e.target.value)}
                  maxLength={40}
                  placeholder="Tag (e.g. College Notice)"
                />
                <textarea
                  className="wp-textarea"
                  rows={3}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  minLength={3}
                  maxLength={1000}
                  placeholder="Write an official announcement for students..."
                  required
                />
                <div className="wp-meta-row" style={{ fontSize: "11px" }}>
                  <span>Min 3 characters · Max 1000 characters</span>
                  <span>{noticeText.length}/1000</span>
                </div>
                {noticeFeedback && (
                  <div className={`wp-notice ${noticeFeedback.type}`} style={{ marginBottom: 0 }}>
                    {noticeFeedback.text}
                  </div>
                )}
                <button
                  type="submit"
                  className="wp-primary-btn"
                  disabled={publishingNotice}
                >
                  {publishingNotice
                    ? "Submitting..."
                    : canPublishSelectedTarget
                      ? "Publish Official Notice"
                      : "Send Announcement Request to Target Admin"}
                </button>
              </div>
            </form>

            <div className="wp-card">
              <h3>College &amp; Community Admins Overview</h3>
              <p>
                {isGlobalAdmin
                  ? "All campuses and communities under your Super Admin access, plus explicitly assigned admins."
                  : "Campuses and communities where you are an assigned admin."}
              </p>
              {(() => {
                const superAdminUsers = (overview?.users ?? []).filter(
                  (u) => u.role === "admin"
                );
                const formatAdminNames = (assignedUsers: AuthUser[], includeSuperAdmins: boolean) => {
                  const labels: string[] = [];
                  const seen = new Set<string>();
                  for (const u of assignedUsers) {
                    const key = u.email.toLowerCase();
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const name = u.full_name || u.username;
                    labels.push(u.role === "admin" ? `${name} (Super Admin)` : name);
                  }
                  if (includeSuperAdmins) {
                    for (const u of superAdminUsers) {
                      const key = u.email.toLowerCase();
                      if (seen.has(key)) continue;
                      seen.add(key);
                      labels.push(`${u.full_name || u.username} (Super Admin)`);
                    }
                  }
                  return labels;
                };

                const visibleColleges = isGlobalAdmin
                  ? collegeOptions
                  : collegeOptions.filter((college) =>
                      (currentUser?.adminColleges ?? []).includes(college)
                    );
                const visibleCommunities = isGlobalAdmin
                  ? communityOptions
                  : communityOptions.filter((comm) =>
                      (currentUser?.adminCommunities ?? []).includes(comm)
                    );

                const collegeRows = visibleColleges.map((college) => {
                  const explicitAdmins = (overview?.users ?? []).filter((u) =>
                    (u.adminColleges ?? []).includes(college)
                  );
                  return {
                    name: college,
                    admins: formatAdminNames(explicitAdmins, isGlobalAdmin),
                  };
                });

                const communityRows = visibleCommunities.map((comm) => {
                  const explicitAdmins = (overview?.users ?? []).filter((u) =>
                    (u.adminCommunities ?? []).includes(comm)
                  );
                  return {
                    name: comm,
                    admins: formatAdminNames(explicitAdmins, isGlobalAdmin),
                  };
                });

                if (collegeRows.length === 0 && communityRows.length === 0) {
                  return (
                    <p style={{ margin: 0 }}>
                      No campuses or communities assigned to your account yet.
                    </p>
                  );
                }

                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {collegeRows.map((row) => (
                      <div className="wp-meta-row" key={`ov-col-${row.name}`}>
                        <strong style={{ color: "var(--sc-text)" }}>🏫 {row.name}</strong>
                        <span>
                          {row.admins.length > 0 ? row.admins.join(", ") : "Assigned to you"}
                        </span>
                      </div>
                    ))}
                    {communityRows.map((row) => (
                      <div className="wp-meta-row" key={`ov-com-${row.name}`}>
                        <strong style={{ color: "var(--sc-text)" }}>👥 {row.name}</strong>
                        <span>
                          {row.admins.length > 0 ? row.admins.join(", ") : "Assigned to you"}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default AdminPanel;
