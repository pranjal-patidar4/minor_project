import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  canManageTarget,
  createAnnouncement,
  createEvent,
  deleteAnnouncement,
  deleteEvent,
  fetchAnnouncementsPage,
  fetchCampus,
  fetchCommunities,
  fetchUploadRequests,
  submitUploadRequest,
  type AnnouncementItem,
  type AuthUser,
  type CampusEvent,
  type UploadRequestItem,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type AnnouncementsProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
};

function Announcements({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
}: AnnouncementsProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [myRequests, setMyRequests] = useState<UploadRequestItem[]>([]);
  const [collegeNames, setCollegeNames] = useState<string[]>(["Acropolis Institute"]);
  const [communityNames, setCommunityNames] = useState<string[]>(["Coding & Development"]);
  const [loading, setLoading] = useState(true);

  const [targetType, setTargetType] = useState<"college" | "community">("college");
  const [targetName, setTargetName] = useState("Acropolis Institute");
  const isAdmin = !isGuest && canManageTarget(currentUser, targetType, targetName);
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("Campus Update");
  const [submittingAnn, setSubmittingAnn] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [notice, setNotice] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);

  useEffect(() => {
    let active = true;

    fetchAnnouncementsPage()
      .then((data) => {
        if (!active) return;
        setAnnouncements(data.announcements);
        setEvents(data.events);
      })
      .catch(() => {
        if (!active) return;
        setAnnouncements([]);
        setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    Promise.all([
      fetchCampus().catch(() => ({ universities: [], communities: [], students: [] })),
      fetchCommunities().catch(() => []),
    ]).then(([campus, comms]) => {
      if (!active) return;
      const colNames = campus.universities.map((u) => u.name).filter(Boolean);
      const commNames = comms.map((c) => c.name).filter(Boolean);
      if (colNames.length > 0) setCollegeNames(colNames);
      if (commNames.length > 0) setCommunityNames(commNames);

      if (currentUser && currentUser.role !== "admin") {
        const managedCol = colNames.find((c) => canManageTarget(currentUser, "college", c));
        const managedComm = commNames.find((c) => canManageTarget(currentUser, "community", c));
        if (managedCol) {
          setTargetType("college");
          setTargetName(managedCol);
        } else if (managedComm) {
          setTargetType("community");
          setTargetName(managedComm);
        } else if (colNames[0]) {
          setTargetName((prev) => (prev ? prev : colNames[0]));
        }
      } else if (colNames.length > 0) {
        setTargetName((prev) => (prev ? prev : colNames[0]));
      }
    });

    if (!isGuest && currentUser) {
      fetchUploadRequests("announcement")
        .then((reqs) => {
          if (active) setMyRequests(reqs);
        })
        .catch(() => {
          if (active) setMyRequests([]);
        });
    }

    return () => {
      active = false;
    };
  }, [currentUser, isGuest]);

  const targetOptions = targetType === "college" ? collegeNames : communityNames;

  const handleTargetTypeChange = (nextType: "college" | "community") => {
    setTargetType(nextType);
    const list = nextType === "college" ? collegeNames : communityNames;
    const preferred =
      list.find((n) => canManageTarget(currentUser, nextType, n)) || list[0] || "";
    setTargetName(preferred);
  };

  const handleAnnouncementSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login to submit an announcement." });
      return;
    }

    const trimmed = title.trim();
    if (trimmed.length < 3) {
      setNotice({ type: "error", text: "Announcement message must be at least 3 characters." });
      return;
    }

    setSubmittingAnn(true);
    setNotice(null);
    try {
      if (isAdmin) {
        const created = await createAnnouncement({
          title: trimmed,
          tag: tag.trim() || "Campus Update",
          sourceType: targetType,
          sourceName: targetName.trim(),
        });
        setAnnouncements((prev) => [created, ...prev]);
        window.dispatchEvent(new Event("notifications-updated"));
        setNotice({ type: "success", text: `Announcement published under ${targetName}!` });
      } else {
        const createdReq = await submitUploadRequest({
          requestType: "announcement",
          targetType,
          targetName: targetName.trim(),
          title: trimmed,
          tag: tag.trim() || "Campus Update",
        });
        setMyRequests((prev) => [createdReq, ...prev]);
        window.dispatchEvent(new Event("requests-updated"));
        window.dispatchEvent(new Event("notifications-updated"));
        setNotice({
          type: "info",
          text: `Announcement request sent to ${targetName} (${targetType} admin). It will appear once approved.`,
        });
      }
      setTitle("");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to submit announcement.",
      });
    } finally {
      setSubmittingAnn(false);
    }
  };

  const handleCreateEvent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login to schedule an event." });
      return;
    }

    try {
      const created = await createEvent({
        title: eventTitle.trim(),
        date: eventDate.trim(),
        location: eventLocation.trim(),
        sourceType: targetType,
        sourceName: targetName.trim(),
      });
      setEvents((prev) => [...prev, created]);
      setEventTitle("");
      setEventDate("");
      setEventLocation("");
      setNotice({ type: "success", text: "Event scheduled!" });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to add event.",
      });
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    try {
      await deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((item) => item.id !== id));
      setNotice({ type: "success", text: "Announcement removed." });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete announcement.",
      });
    }
  };

  const handleDeleteEvent = async (id: number) => {
    try {
      await deleteEvent(id);
      setEvents((prev) => prev.filter((item) => item.id !== id));
      setNotice({ type: "success", text: "Event removed." });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete event.",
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
        activePage="announcements"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Announcements &amp; Events</h2>
            <p>
              Verified notices from Colleges &amp; Communities — students can request approval
              from admins
            </p>
          </div>
          <span className="wp-badge">
            {announcements.length} Announcements · {events.length} Events
          </span>
        </header>

        <section className="wp-banner">
          <div>
            <span className="wp-banner-tag">VERIFIED NOTICE BOARD</span>
            <h1>College &amp; Community Announcements</h1>
            <p>
              Official announcements published by Colleges and Communities. Other users can
              submit announcement requests to College or Community admins.
            </p>
          </div>
        </section>

        {notice && (
          <div className={`wp-notice ${notice.type}`}>{notice.text}</div>
        )}

        <div className="wp-two-col">
          <section>
            <div className="wp-card" style={{ marginBottom: "18px" }}>
              <h3>Latest Announcements</h3>
              {loading ? (
                <p>Loading announcements...</p>
              ) : announcements.length === 0 ? (
                <p>
                  No announcements published yet.{" "}
                  {isAdmin
                    ? "Publish an official College or Community announcement below."
                    : "Submit an announcement request below for College or Community admin approval."}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "14px" }}>
                  {announcements.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        padding: "14px",
                        borderRadius: "12px",
                        background: "var(--sc-surface-alt)",
                        border: "1px solid var(--sc-border)",
                      }}
                    >
                      <div className="wp-meta-row" style={{ marginBottom: "6px" }}>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <span className="wp-badge">{item.tag}</span>
                          {item.sourceName && (
                            <span className="wp-badge">
                              {item.sourceType === "community" ? "👥" : "🏫"} {item.sourceName}
                            </span>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          <span>{item.time}</span>
                          {!isGuest &&
                            canManageTarget(currentUser, item.sourceType, item.sourceName) && (
                              <button
                                type="button"
                                className="wp-secondary-btn"
                                onClick={() => handleDeleteAnnouncement(item.id)}
                              >
                                Delete
                              </button>
                            )}
                        </div>
                      </div>
                      <strong style={{ color: "var(--sc-text)", fontSize: "15px", display: "block" }}>
                        {item.title}
                      </strong>
                      {item.author && (
                        <small style={{ color: "var(--sc-text-soft)", display: "block", marginTop: "6px" }}>
                          Published by {item.author}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isGuest && currentUser && (
              <form className="wp-form-card" onSubmit={handleAnnouncementSubmit}>
                <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
                  {isAdmin
                    ? "Publish College / Community Announcement"
                    : "Request Announcement Approval"}
                </h3>
                <div className="wp-form-grid">
                  <div>
                    <label className="wp-label" htmlFor="ann-target-type">
                      {isAdmin ? "Publish As" : "Send Request To"}
                    </label>
                    <select
                      id="ann-target-type"
                      className="wp-select"
                      value={targetType}
                      onChange={(e) =>
                        handleTargetTypeChange(e.target.value as "college" | "community")
                      }
                    >
                      <option value="college">College Admin</option>
                      <option value="community">Community Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="wp-label" htmlFor="ann-target-name">
                      {targetType === "college" ? "Select College" : "Select Community"}
                    </label>
                    <select
                      id="ann-target-name"
                      className="wp-select"
                      value={targetName}
                      onChange={(e) => setTargetName(e.target.value)}
                      required
                    >
                      {targetOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="wp-label" htmlFor="ann-title">Message ({title.length}/1000)</label>
                    <input
                      id="ann-title"
                      className="wp-input"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      minLength={3}
                      maxLength={1000}
                      placeholder="Write campus announcement..."
                      required
                    />
                  </div>
                  <div>
                    <label className="wp-label" htmlFor="ann-tag">Category Tag</label>
                    <input
                      id="ann-tag"
                      className="wp-input"
                      value={tag}
                      onChange={(e) => setTag(e.target.value)}
                      maxLength={40}
                      placeholder="e.g. Hackathon, Exam"
                      required
                    />
                  </div>
                </div>
                {notice && (
                  <div className={`wp-notice ${notice.type}`} style={{ marginBottom: "12px" }}>
                    {notice.text}
                  </div>
                )}
                <button type="submit" className="wp-primary-btn" disabled={submittingAnn}>
                  {submittingAnn
                    ? "Submitting..."
                    : isAdmin
                      ? "Publish Announcement"
                      : "Send Request to Admin"}
                </button>
              </form>
            )}
          </section>

          <section>
            <div className="wp-card" style={{ marginBottom: "18px" }}>
              <h3>Upcoming Events</h3>
              {loading ? (
                <p>Loading events...</p>
              ) : events.length === 0 ? (
                <p>No upcoming events scheduled.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "14px" }}>
                  {events.map((event) => (
                    <div
                      key={event.id}
                      style={{
                        padding: "14px",
                        borderRadius: "12px",
                        background: "var(--sc-surface-alt)",
                        border: "1px solid var(--sc-border)",
                      }}
                    >
                      <div className="wp-meta-row" style={{ marginBottom: "4px" }}>
                        <strong style={{ color: "var(--sc-text)" }}>
                          📅 {event.title}
                        </strong>
                        {!isGuest &&
                          canManageTarget(currentUser, event.sourceType, event.sourceName) && (
                            <button
                              type="button"
                              className="wp-secondary-btn"
                              onClick={() => handleDeleteEvent(event.id)}
                            >
                              Delete
                            </button>
                          )}
                      </div>
                      <span style={{ fontSize: "13px", color: "var(--sc-text-soft)" }}>
                        {event.date} · {event.location}
                        {event.sourceName ? ` · ${event.sourceName}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isAdmin && (
              <form className="wp-form-card" onSubmit={handleCreateEvent}>
                <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>Add Official Event</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <input
                    className="wp-input"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event title..."
                    required
                  />
                  <input
                    className="wp-input"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    placeholder="Date (e.g. Dec 28, 2026)"
                    required
                  />
                  <input
                    className="wp-input"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="Location (e.g. Seminar Hall)"
                    required
                  />
                  <button type="submit" className="wp-primary-btn">
                    Schedule Event
                  </button>
                </div>
              </form>
            )}

            {!isGuest && currentUser && myRequests.length > 0 && (
              <div className="wp-card">
                <h3>{isAdmin ? "Recent Announcement Requests" : "My Announcement Requests"}</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        padding: "12px",
                        borderRadius: "10px",
                        background: "var(--sc-surface-alt)",
                        border: "1px solid var(--sc-border)",
                      }}
                    >
                      <div className="wp-meta-row" style={{ marginBottom: "4px" }}>
                        <span className="wp-badge">
                          {req.targetType === "community" ? "👥" : "🏫"} {req.targetName}
                        </span>
                        <span className="wp-badge">{req.status.toUpperCase()}</span>
                      </div>
                      <strong style={{ color: "var(--sc-text)", fontSize: "13px" }}>
                        {req.title}
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "12px" }}>
                        {req.tag} · {req.createdAt}
                        {req.reviewNote ? ` · Note: ${req.reviewNote}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default Announcements;
