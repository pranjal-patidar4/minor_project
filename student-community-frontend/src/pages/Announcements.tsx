import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  createAnnouncement,
  createEvent,
  fetchAnnouncementsPage,
  type AnnouncementItem,
  type AuthUser,
  type CampusEvent,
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
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("Campus Update");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    fetchAnnouncementsPage()
      .then((data) => {
        setAnnouncements(data.announcements);
        setEvents(data.events);
      })
      .catch(() => {
        setAnnouncements([]);
        setEvents([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePublishAnnouncement = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login to post an announcement." });
      return;
    }

    try {
      const created = await createAnnouncement({
        title: title.trim(),
        tag: tag.trim() || "Campus Update",
      });
      setAnnouncements((prev) => [created, ...prev]);
      setTitle("");
      setNotice({ type: "success", text: "Announcement published to MongoDB!" });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to publish.",
      });
    }
  };

  const handleCreateEvent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login to add an upcoming event." });
      return;
    }

    try {
      const created = await createEvent({
        title: eventTitle.trim(),
        date: eventDate.trim(),
        location: eventLocation.trim(),
      });
      setEvents((prev) => [...prev, created]);
      setEventTitle("");
      setEventDate("");
      setEventLocation("");
      setNotice({ type: "success", text: "Upcoming event added to MongoDB!" });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to add event.",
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
            <h2>Announcements & Events</h2>
            <p>Latest campus notices, deadlines, and workshops</p>
          </div>
          <span className="wp-badge">
            {announcements.length} Announcements · {events.length} Events
          </span>
        </header>

        <section className="wp-banner">
          <div>
            <span className="wp-banner-tag">CAMPUS NOTICE BOARD</span>
            <h1>Stay Updated With Everything On Campus</h1>
            <p>
              Real-time announcements and upcoming college workshops synced with
              MongoDB Atlas.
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
                <p>No announcements yet.</p>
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
                        <span className="wp-badge">{item.tag}</span>
                        <span>{item.time}</span>
                      </div>
                      <strong style={{ color: "var(--sc-text)", fontSize: "15px" }}>
                        {item.title}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isGuest && currentUser && (
              <form className="wp-form-card" onSubmit={handlePublishAnnouncement}>
                <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
                  Post Announcement
                </h3>
                <div className="wp-form-grid">
                  <div>
                    <label className="wp-label" htmlFor="ann-title">Message</label>
                    <input
                      id="ann-title"
                      className="wp-input"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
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
                      placeholder="e.g. Hackathon, Exam"
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="wp-primary-btn">
                  Publish Announcement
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
                      <strong style={{ color: "var(--sc-text)", display: "block", marginBottom: "4px" }}>
                        📅 {event.title}
                      </strong>
                      <span style={{ fontSize: "13px", color: "var(--sc-text-soft)" }}>
                        {event.date} · {event.location}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!isGuest && currentUser && (
              <form className="wp-form-card" onSubmit={handleCreateEvent}>
                <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>Add Event</h3>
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
          </section>
        </div>
      </main>
    </div>
  );
}

export default Announcements;
