import { useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  canManageTarget,
  fetchNotifications,
  fetchUploadRequests,
  isAnyAdmin,
  markAllNotificationsRead,
  markNotificationRead,
  resolveApiUrl,
  reviewUploadRequest,
  type AuthUser,
  type UploadRequestItem,
  type UserNotification,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type NotificationsProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
};

function Notifications({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
}: NotificationsProps) {
  const isAdmin = !isGuest && isAnyAdmin(currentUser);

  const [requests, setRequests] = useState<UploadRequestItem[]>([]);
  const [alerts, setAlerts] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "join" | "file" | "announcement" | "creation"
  >("all");
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const loadRequests = () => {
    if (isGuest || !currentUser) {
      setLoading(false);
      return;
    }
    Promise.all([
      fetchUploadRequests("all").catch(() => [] as UploadRequestItem[]),
      fetchNotifications().catch(() => [] as UserNotification[]),
    ])
      .then(([reqs, notifs]) => {
        setRequests(reqs);
        setAlerts(notifs);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    if (isGuest || !currentUser) {
      return () => {
        active = false;
      };
    }

    Promise.all([
      fetchUploadRequests("all").catch(() => [] as UploadRequestItem[]),
      fetchNotifications().catch(() => [] as UserNotification[]),
    ])
      .then(([reqs, notifs]) => {
        if (!active) return;
        setRequests(reqs);
        setAlerts(notifs);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser, isGuest]);

  const visibleRequests = useMemo(
    () => (!isGuest && currentUser ? requests : []),
    [isGuest, currentUser, requests]
  );

  const visibleAlerts = useMemo(
    () => (!isGuest && currentUser ? alerts : []),
    [isGuest, currentUser, alerts]
  );

  const unreadAlertsCount = useMemo(
    () => visibleAlerts.filter((a) => !a.read).length,
    [visibleAlerts]
  );

  const handleMarkRead = async (notifId: number) => {
    try {
      await markNotificationRead(notifId);
      setAlerts((prev) =>
        prev.map((item) => (item.id === notifId ? { ...item, read: true } : item))
      );
      window.dispatchEvent(new Event("notifications-updated"));
    } catch {
      // Ignore transient error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setAlerts((prev) => prev.map((item) => ({ ...item, read: true })));
      window.dispatchEvent(new Event("notifications-updated"));
    } catch {
      // Ignore transient error
    }
  };

  const alertCategoryBadge = (category: string) => {
    if (category === "admin") return "👑 Admin Update";
    if (category === "request") return "✅ Request Update";
    if (category === "incoming_request") return "📩 Incoming Request";
    if (category === "file") return "📁 New File";
    if (category === "announcement") return "📢 Announcement";
    if (category === "event") return "📅 Event";
    if (category === "chat") return "💬 Chat";
    return "🔔 Alert";
  };

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of visibleRequests) {
      if (r.status === "pending") pending += 1;
      else if (r.status === "approved") approved += 1;
      else if (r.status === "rejected") rejected += 1;
    }
    return { total: visibleRequests.length, pending, approved, rejected };
  }, [visibleRequests]);

  const filteredRequests = useMemo(() => {
    return visibleRequests.filter((req) => {
      if (statusFilter !== "all" && req.status !== statusFilter) return false;
      if (typeFilter === "creation") {
        return (
          req.requestType === "create_community" ||
          req.requestType === "create_university"
        );
      }
      if (typeFilter !== "all" && req.requestType !== typeFilter) return false;
      return true;
    });
  }, [visibleRequests, statusFilter, typeFilter]);

  const handleReview = async (requestId: number, action: "approve" | "reject") => {
    setReviewingId(requestId);
    setFeedback(null);
    try {
      const result = await reviewUploadRequest(requestId, action);
      setRequests((prev) =>
        prev.map((item) => (item.id === requestId ? result.request : item))
      );
      window.dispatchEvent(new Event("requests-updated"));
      window.dispatchEvent(new Event("notifications-updated"));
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
        text: err instanceof Error ? err.message : "Could not update request.",
      });
    } finally {
      setReviewingId(null);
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
        activePage="notifications"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Notifications &amp; Requests</h2>
            <p>
              {isAdmin
                ? "All incoming join, file upload, and announcement requests sent to College & Community admins"
                : "Track all join, file upload, and announcement requests you submitted to admins"}
            </p>
          </div>
          <div className="wp-header-actions">
            {!isGuest && currentUser && (
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={loadRequests}
              >
                Refresh
              </button>
            )}
            <span className="wp-badge">
              {unreadAlertsCount + counts.pending} Unread / Pending
            </span>
          </div>
        </header>

        <section className="wp-banner">
          <div>
            <span className="wp-banner-tag">NOTIFICATION &amp; REQUEST CENTER</span>
            <h1>
              {isAdmin ? "All Alerts &amp; Approval Requests" : "Your Alerts &amp; Request Updates"}
            </h1>
            <p>
              {isAdmin
                ? "Get admin role alerts, community updates, and review student join, file, or announcement requests."
                : "See admin promotions, request approvals, college/community updates, and chat alerts in one place."}
            </p>
          </div>
          <div className="wp-badge" style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}>
            {visibleAlerts.length} Alerts · {counts.total} Requests
          </div>
        </section>

        {feedback && (
          <div className={`wp-notice ${feedback.type}`}>{feedback.text}</div>
        )}

        <section className="dashboard-stats" style={{ marginBottom: "20px" }}>
          <div className="dashboard-card">
            <div className="stat-icon purple">🔔</div>
            <h3>Unread Alerts</h3>
            <h2>{unreadAlertsCount.toString().padStart(2, "0")}</h2>
            <p>Admin, upload &amp; approval alerts</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon orange">⏳</div>
            <h3>Pending Requests</h3>
            <h2>{counts.pending.toString().padStart(2, "0")}</h2>
            <p>Waiting for admin review</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon green">✅</div>
            <h3>Approved</h3>
            <h2>{counts.approved.toString().padStart(2, "0")}</h2>
            <p>Published to students</p>
          </div>
          <div className="dashboard-card">
            <div className="stat-icon blue">❌</div>
            <h3>Rejected</h3>
            <h2>{counts.rejected.toString().padStart(2, "0")}</h2>
            <p>Declined by admin</p>
          </div>
        </section>

        {!isGuest && currentUser && visibleAlerts.length > 0 && (
          <section className="wp-card" style={{ marginBottom: "22px" }}>
            <div className="wp-meta-row" style={{ marginBottom: "12px", flexWrap: "wrap" }}>
              <div>
                <h3 style={{ margin: 0 }}>Activity &amp; Admin Notifications</h3>
                <small style={{ color: "var(--sc-text-soft)" }}>
                  Role changes, approvals, new notes, announcements, events and group invites
                </small>
              </div>
              {unreadAlertsCount > 0 && (
                <button
                  type="button"
                  className="wp-secondary-btn"
                  onClick={handleMarkAllRead}
                >
                  Mark All Read ({unreadAlertsCount})
                </button>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {visibleAlerts.map((notif) => (
                <div
                  key={notif.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: notif.read ? "var(--sc-surface-alt)" : "var(--sc-accent-soft)",
                    border: notif.read
                      ? "1px solid var(--sc-border)"
                      : "1px solid var(--sc-accent)",
                  }}
                >
                  <div className="wp-meta-row" style={{ marginBottom: "6px", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span className="wp-badge">{alertCategoryBadge(notif.category)}</span>
                      {notif.targetName && (
                        <span className="wp-badge">
                          {notif.targetType === "community" ? "👥" : "🏫"} {notif.targetName}
                        </span>
                      )}
                      {!notif.read && <span className="wp-badge">NEW</span>}
                    </div>
                    <span>{notif.createdAt}</span>
                  </div>
                  <strong style={{ color: "var(--sc-text)", display: "block", marginBottom: "4px" }}>
                    {notif.title}
                  </strong>
                  <p style={{ margin: "0 0 8px", fontSize: "13px" }}>{notif.message}</p>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {notif.linkPage && notif.linkPage !== "notifications" && (
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        onClick={() => {
                          if (!notif.read) void handleMarkRead(notif.id);
                          window.dispatchEvent(
                            new CustomEvent("navigate-page", { detail: notif.linkPage })
                          );
                        }}
                      >
                        Open →
                      </button>
                    )}
                    {!notif.read && (
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        onClick={() => handleMarkRead(notif.id)}
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {!isGuest && currentUser && (
          <div className="wp-toolbar">
            <div className="wp-chips">
              {(["all", "pending", "approved", "rejected"] as const).map((status) => (
                <button
                  type="button"
                  key={status}
                  className={`wp-chip ${statusFilter === status ? "active" : ""}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>

            <div className="wp-chips">
              {(
                [
                  { id: "all", label: "All Types" },
                  { id: "creation", label: "Create Requests" },
                  { id: "join", label: "Join Requests" },
                  { id: "file", label: "File Requests" },
                  { id: "announcement", label: "Announcements" },
                ] as const
              ).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`wp-chip ${typeFilter === item.id ? "active" : ""}`}
                  onClick={() => setTypeFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isGuest || !currentUser ? (
          <div className="wp-card">
            <h3>Sign in to view notifications</h3>
            <p>
              Login with your student or admin account to view file and announcement requests.
            </p>
            <button type="button" className="wp-primary-btn" onClick={onLogout}>
              Go to Login →
            </button>
          </div>
        ) : loading ? (
          <div className="wp-card">
            <h3>Loading request notifications...</h3>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="wp-card">
            <h3>No requests found</h3>
            <p>
              {isAdmin
                ? "No student file or announcement requests match this filter yet."
                : "You have not submitted any requests matching this filter yet. You can request uploads from Files / Notes or Announcements."}
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("navigate-page", { detail: "files" }))
                }
              >
                Open Files / Notes →
              </button>
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("navigate-page", { detail: "announcements" })
                  )
                }
              >
                Open Announcements →
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {filteredRequests.map((req) => (
              <article className="wp-card" key={req.id}>
                <div className="wp-meta-row" style={{ marginBottom: "8px", flexWrap: "wrap" }}>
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
                    <span className="wp-badge">{req.status.toUpperCase()}</span>
                  </div>
                  <span>
                    From {req.requestedBy} ({req.requestedByEmail}) · {req.createdAt}
                  </span>
                </div>

                <h3>{req.title}</h3>
                <p style={{ marginBottom: "10px" }}>
                  {req.requestType === "join"
                    ? `${req.requestedBy} wants to join ${req.targetName} (${req.targetType}).`
                    : req.requestType === "create_community"
                      ? `New Community · Category: ${req.category || "Technology"}${req.description ? ` — ${req.description}` : ""}`
                      : req.requestType === "create_university"
                        ? `New University · ${req.location || "India"} (${req.orgType || "Institute"})${req.description ? ` — ${req.description}` : ""}`
                        : req.requestType === "file"
                          ? `${req.subject || "General"} · ${req.fileType || "PDF"} (${req.size || "1.0 MB"})${req.description ? ` — ${req.description}` : ""}`
                          : `Tag: ${req.tag || "Campus Update"}`}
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
                      ↓ Download File
                    </a>
                  </div>
                )}

                {req.status !== "pending" && req.reviewedBy && (
                  <div className="wp-meta-row">
                    <span>
                      Reviewed by {req.reviewedBy}
                      {req.reviewedAt ? ` on ${req.reviewedAt}` : ""}
                    </span>
                    {req.reviewNote && <span>Note: {req.reviewNote}</span>}
                  </div>
                )}

                {!isGuest &&
                  req.status === "pending" &&
                  ((req.requestType === "create_community" ||
                    req.requestType === "create_university")
                    ? currentUser?.role === "admin"
                    : canManageTarget(currentUser, req.targetType, req.targetName)) && (
                  <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                    <button
                      type="button"
                      className="wp-primary-btn"
                      disabled={reviewingId === req.id}
                      onClick={() => handleReview(req.id, "approve")}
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
                      onClick={() => handleReview(req.id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default Notifications;
