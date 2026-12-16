import { useState } from "react";
import "./Sidebar.css";

type SidebarProps = {
  onLogout: () => void;
  onDashboardClick?: () => void;
  onCampusClick?: () => void;
  onCommunitiesClick?: () => void;
  onChatClick?: () => void;
  activePage?: "dashboard" | "campus" | "communities" | "chat";
};

function Sidebar({
  onLogout,
  onDashboardClick,
  onCampusClick,
  onCommunitiesClick,
  onChatClick,
  activePage = "dashboard",
}: SidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <button
        className="mobile-menu-button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation menu"
      >
        <span>{menuOpen ? "✕" : "☰"}</span>
        <span>{menuOpen ? "CLOSE" : "MENU"}</span>
      </button>

      {menuOpen && (
        <div className="sidebar-overlay" onClick={closeMenu} />
      )}

      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-logo">
          <div className="logo-icon">SC</div>
          <h2>Student Community</h2>
        </div>

        <nav className="sidebar-menu">
          <a href="/dashboard" className={`sidebar-link ${activePage === "dashboard" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              closeMenu();
              onDashboardClick?.();
            }}>
            <span>⌂</span> Dashboard
          </a>

          <a href="/campus" className={`sidebar-link ${activePage === "campus" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              closeMenu();
              onCampusClick?.();
            }}>
            <span>▦</span> Campus Explorer
          </a>

          <a href="/communities" className={`sidebar-link ${activePage === "communities" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              closeMenu();
              onCommunitiesClick?.();
            }}>
            <span>♧</span> Communities
          </a>

          <a href="/chat" className={`sidebar-link ${activePage === "chat" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              closeMenu();
              onChatClick?.();
            }}>
            <span>▤</span> Direct / Group Chat
          </a>

          <a href="/files" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>▣</span> Files / Notes
          </a>

          <a href="/profile" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>♙</span> Student Profile
          </a>

          <a href="/announcements" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>♢</span> Announcements
          </a>

          <a href="/rooms" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>◉</span> Voice / Video Room
          </a>
<a
  href="/ai-assistant"
  className="sidebar-link"
  onClick={(event) => {
    event.preventDefault();
    window.dispatchEvent(new Event("open-ai-assistant"));
  }}
>
  <span>✧</span> AI Assistant
</a>

          <a href="/admin" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>♧</span> Admin / Teacher
          </a>

          <a href="/settings" className="sidebar-link" onClick={(event) => event.preventDefault()}>
            <span>⚙</span> Settings
          </a>
        </nav>

        <div className="sidebar-logout">
          <button type="button" onClick={onLogout}>
            <span>↪</span> Logout
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;