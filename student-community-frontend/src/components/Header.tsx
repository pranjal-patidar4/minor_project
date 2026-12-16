
import "./Header.css";

function Header() {
  return (
    <header className="header">
      <h2 className="logo">🎓 Student Community</h2>

      <nav className="navigation">
        <a href="/">Home</a>
        <a href="/communities">Communities</a>
        <a href="/resources">Resources</a>
      </nav>

      <div className="header-actions">
        <button aria-label="Search">🔍</button>
        <button aria-label="Notifications">🔔</button>
        <button aria-label="Profile">👤</button>
      </div>
    </header>
  );
}

export default Header;