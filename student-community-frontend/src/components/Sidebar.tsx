import { useEffect, useState } from "react";
import { fetchNotificationsSummary, getStoredToken } from "../lib/api";
import "./Sidebar.css";

export type SidebarPage =
  | "dashboard"
  | "campus"
  | "communities"
  | "chat"
  | "files"
  | "profile"
  | "announcements"
  | "notifications"
  | "ai-assistant"
  | "admin"
  | "settings";

type SidebarProps = {
  onLogout: () => void;
  onDashboardClick?: () => void;
  onCampusClick?: () => void;
  onCommunitiesClick?: () => void;
  onChatClick?: () => void;
  onProfileClick?: () => void;
  activePage?: SidebarPage;
};

function Sidebar({
  onLogout,
  onDashboardClick,
  onCampusClick,
  onCommunitiesClick,
  onChatClick,
  onProfileClick,
  activePage = "dashboard",
}: SidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    let active = true;

    const refreshCount = () => {
      if (!getStoredToken()) {
        if (active) setPendingCount(0);
        return;
      }
      fetchNotificationsSummary()
        .then((summary) => {
          if (!active) return;
          setPendingCount(summary.totalBadge);
        })
        .catch(() => {
          // Keep current count if offline
        });
    };

    refreshCount();
    const timer = window.setInterval(refreshCount, 5000);
    window.addEventListener("requests-updated", refreshCount);
    window.addEventListener("notifications-updated", refreshCount);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("requests-updated", refreshCount);
      window.removeEventListener("notifications-updated", refreshCount);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);

  const navigate = (page: SidebarPage, fallback?: () => void) => {
    closeMenu();
    if (fallback) {
      fallback();
    } else {
      window.dispatchEvent(new CustomEvent("navigate-page", { detail: page }));
    }
  };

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

      {menuOpen && <div className="sidebar-overlay" onClick={closeMenu} />}

      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-logo">
          <div className="logo-icon">SC</div>
          <h2>Student Community</h2>
        </div>

        <nav className="sidebar-menu">
          <a
            href="/dashboard"
            className={`sidebar-link ${activePage === "dashboard" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("dashboard", onDashboardClick);
            }}
          >
            <span>⌂</span> Dashboard
          </a>

          <a
            href="/campus"
            className={`sidebar-link ${activePage === "campus" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("campus", onCampusClick);
            }}
          >
            <span>▦</span> Campus Explorer
          </a>

          <a
            href="/communities"
            className={`sidebar-link ${activePage === "communities" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("communities", onCommunitiesClick);
            }}
          >
            <span>♧</span> Communities
          </a>

          <a
            href="/chat"
            className={`sidebar-link ${activePage === "chat" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("chat", onChatClick);
            }}
          >
            <span>▤</span> Direct / Group Chat
          </a>

          <a
            href="/files"
            className={`sidebar-link ${activePage === "files" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("files");
            }}
          >
            <span>▣</span> Files / Notes
          </a>

          <a
            href="/profile"
            className={`sidebar-link ${activePage === "profile" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("profile", onProfileClick);
            }}
          >
            <span>♙</span> Student Profile
          </a>

          <a
            href="/announcements"
            className={`sidebar-link ${activePage === "announcements" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("announcements");
            }}
          >
            <span>♢</span> Announcements
          </a>

          <a
            href="/notifications"
            className={`sidebar-link ${activePage === "notifications" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("notifications");
            }}
          >
            <span>🔔</span> Notifications
            {pendingCount > 0 && (
              <span className="sidebar-notif-badge">{pendingCount}</span>
            )}
          </a>

          <a
            href="/ai-assistant"
            className={`sidebar-link ${activePage === "ai-assistant" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              closeMenu();
              window.dispatchEvent(new Event("open-ai-assistant"));
            }}
          >
            <span>✧</span> AI Assistant
          </a>

          <a
            href="/admin"
            className={`sidebar-link ${activePage === "admin" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("admin");
            }}
          >
            <span>♧</span> Admin / Teacher
          </a>

          <a
            href="/settings"
            className={`sidebar-link ${activePage === "settings" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("settings");
            }}
          >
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
