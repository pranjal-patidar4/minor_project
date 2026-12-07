import { useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import "./CampusExplorer.css";

type CampusExplorerProps = {
  onLogout: () => void;
  onDashboard: () => void;
  isGuest?: boolean;
};

const universities = [
  {
    id: 1,
    name: "Acropolis Institute",
    short: "AI",
    location: "Indore, Madhya Pradesh",
    type: "Private Institute",
    color: "acropolis",
    description: "Discover students and campus communities.",
  },
  {
    id: 2,
    name: "Devi Ahilya Vishwavidyalaya",
    short: "DAVV",
    location: "Indore, Madhya Pradesh",
    type: "State University",
    color: "davv",
    description: "Explore academic communities and connections.",
  },
  {
    id: 3,
    name: "IIT Indore",
    short: "IIT",
    location: "Simrol, Indore",
    type: "Institute of Technology",
    color: "iit",
    description: "Connect with the campus student network.",
  },
  {
    id: 4,
    name: "IIM Indore",
    short: "IIM",
    location: "Rau, Indore",
    type: "Management Institute",
    color: "iim",
    description: "Explore campus connections and communities.",
  },
];

const communities = [
  {
    icon: "⌘",
    name: "Coding & Development",
    category: "Technology",
    members: "Community",
    color: "community-purple",
  },
  {
    icon: "◈",
    name: "Data Science Hub",
    category: "Technology",
    members: "Community",
    color: "community-blue",
  },
  {
    icon: "✦",
    name: "Design & Creativity",
    category: "Creative",
    members: "Community",
    color: "community-orange",
  },
];

const studentProfiles = [
  {
    initials: "AS",
    name: "Student Member 01",
    course: "Computer Science",
    college: "Acropolis Institute",
    skills: ["Python", "SQL"],
    color: "avatar-purple",
  },
  {
    initials: "RK",
    name: "Student Member 02",
    course: "Data Science",
    college: "DAVV",
    skills: ["Data Analysis", "Excel"],
    color: "avatar-blue",
  },
  {
    initials: "PM",
    name: "Student Member 03",
    course: "Engineering",
    college: "IIT Indore",
    skills: ["Programming", "Projects"],
    color: "avatar-orange",
  },
];

function CampusExplorer({
  onLogout,
  onDashboard,
  isGuest = false,
}: CampusExplorerProps) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [selectedUniversity, setSelectedUniversity] = useState<number | null>(
    null
  );

  const filteredUniversities = useMemo(() => {
    return universities.filter((university) => {
      const matchesSearch =
        university.name.toLowerCase().includes(search.toLowerCase()) ||
        university.location.toLowerCase().includes(search.toLowerCase()) ||
        university.type.toLowerCase().includes(search.toLowerCase());

      return matchesSearch;
    });
  }, [search]);

  const selected = universities.find(
    (university) => university.id === selectedUniversity
  );

  return (
    <div className="dashboard-layout campus-layout">
     <Sidebar
  onLogout={onLogout}
  onDashboardClick={() => {
    onDashboard();
  }}
  activePage="campus"
/>

      <main className="dashboard-main campus-main">
        {/* Top Navbar */}
        <header className="dashboard-header campus-header">
          <div className="dashboard-title">
            <h2>Campus Explorer</h2>
            <p>Discover universities, communities and students</p>
          </div>

          <div className="campus-header-actions">
            <div className="campus-location">
              <span>⌖</span>
              <div>
                <strong>Explore Campuses</strong>
                <small>Discover your network</small>
              </div>
            </div>

            <div className="dashboard-user">
              <div className="user-avatar">S</div>
              <div>
                <strong>{isGuest ? "Guest User" : "Student"}</strong>
                <small>{isGuest ? "Guest Access" : "Member"}</small>
              </div>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="campus-hero">
          <div className="campus-hero-content">
            <span className="campus-hero-tag">YOUR CAMPUS NETWORK</span>
            <h1>Find Your Campus. Find Your Community.</h1>
            <p>
              Explore universities, discover student communities and connect
              with people who share your interests.
            </p>
          </div>

          <div className="campus-hero-art" aria-hidden="true">
            <div className="campus-art-circle">
              <span>⌂</span>
            </div>
            <div className="campus-art-dot dot-one" />
            <div className="campus-art-dot dot-two" />
            <div className="campus-art-dot dot-three" />
          </div>
        </section>

        {/* Guest Notice */}
        {isGuest && (
          <div className="campus-guest-notice">
            <span>ⓘ</span>
            <p>
              You are exploring as a guest. Public campus information is
              available; joining and interacting require an account.
            </p>
          </div>
        )}

        {/* Search Section */}
        <section className="campus-search-section">
          <div className="campus-section-heading">
            <div>
              <span className="campus-eyebrow">DISCOVER PLACES</span>
              <h2>Explore Universities</h2>
              <p>Find your institute and explore its student network.</p>
            </div>
            <span className="campus-result-count">
              {filteredUniversities.length} Institutes
            </span>
          </div>

          <div className="campus-search-box">
            <span className="campus-search-icon">⌕</span>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search university, city or institute type..."
              aria-label="Search universities"
            />
            {search && (
              <button
                type="button"
                className="campus-clear-search"
                onClick={() => setSearch("")}
              >
                Clear
              </button>
            )}
          </div>

          <div className="campus-filter-row">
            {["All", "Universities", "Technology", "Management"].map(
              (filter) => (
                <button
                  type="button"
                  key={filter}
                  className={`campus-filter ${
                    activeFilter === filter ? "selected" : ""
                  }`}
                  onClick={() => setActiveFilter(filter)}
                >
                  {filter}
                </button>
              )
            )}
          </div>
        </section>

        {/* University Cards */}
        <section className="campus-university-section">
          <div className="campus-university-grid">
            {filteredUniversities
              .filter((university) => {
                if (activeFilter === "All" || activeFilter === "Universities") {
                  return true;
                }
                if (activeFilter === "Technology") {
                  return university.id === 1 || university.id === 3;
                }
                if (activeFilter === "Management") {
                  return university.id === 4;
                }
                return true;
              })
              .map((university) => (
                <article className="university-card" key={university.id}>
                  <div className={`university-card-cover ${university.color}`}>
                    <div className="university-monogram">
                      {university.short}
                    </div>
                    <span className="university-card-type">
                      {university.type}
                    </span>
                    <div className="university-cover-decoration">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>

                  <div className="university-card-content">
                    <h3>{university.name}</h3>
                    <p className="university-location">
                      <span>⌖</span> {university.location}
                    </p>
                    <p className="university-description">
                      {university.description}
                    </p>

                    <div className="university-card-footer">
                      <span className="university-status">
                        <i />
                        Campus listing
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedUniversity(university.id)
                        }
                      >
                        Explore <span>→</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
          </div>

          {filteredUniversities.length === 0 && (
            <div className="campus-no-results">
              <span>⌕</span>
              <h3>No universities found</h3>
              <p>Try searching with another university or location.</p>
              <button
                type="button"
                onClick={() => setSearch("")}
              >
                Clear Search
              </button>
            </div>
          )}
        </section>

        {/* Selected University Details */}
        {selected && (
          <section className="campus-selected-detail">
            <div>
              <span className="campus-eyebrow">SELECTED INSTITUTE</span>
              <h2>{selected.name}</h2>
              <p>{selected.location} · {selected.type}</p>
              <small>
                This is a university directory preview. Verified campus
                information and student listings can be connected through the
                backend later.
              </small>
            </div>
            <button
              type="button"
              onClick={() => setSelectedUniversity(null)}
            >
              Close ×
            </button>
          </section>
        )}

        {/* Communities */}
        <section className="campus-discovery-section">
          <div className="campus-section-heading">
            <div>
              <span className="campus-eyebrow">CONNECT & COLLABORATE</span>
              <h2>Discover Communities</h2>
              <p>Find groups built around your interests.</p>
            </div>
            <span className="campus-view-label">Community Preview</span>
          </div>

          <div className="campus-community-grid">
            {communities.map((community) => (
              <article className="campus-community-card" key={community.name}>
                <div className={`community-icon ${community.color}`}>
                  {community.icon}
                </div>
                <div className="community-info">
                  <span>{community.category}</span>
                  <h3>{community.name}</h3>
                  <p>{community.members}</p>
                </div>
                <button
                  type="button"
                  className="community-arrow"
                  aria-label={`Explore ${community.name}`}
                  onClick={() => {
                    if (isGuest) {
                      alert("Please create an account to join communities.");
                    } else {
                      alert("Community connection will be added with the backend.");
                    }
                  }}
                >
                  →
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Student Discovery */}
        <section className="campus-discovery-section student-discovery">
          <div className="campus-section-heading">
            <div>
              <span className="campus-eyebrow">MEET YOUR NETWORK</span>
              <h2>Discover Students</h2>
              <p>Explore public student profile previews.</p>
            </div>
            <span className="campus-view-label">Public Profiles</span>
          </div>

          <div className="campus-student-grid">
            {studentProfiles.map((student) => (
              <article className="campus-student-card" key={student.initials}>
                <div className={`student-avatar ${student.color}`}>
                  {student.initials}
                </div>
                <h3>{student.name}</h3>
                <p className="student-course">{student.course}</p>
                <p className="student-college">{student.college}</p>

                <div className="student-skills">
                  {student.skills.map((skill) => (
                    <span key={skill}>{skill}</span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) {
                      alert("Please log in to interact with student profiles.");
                    } else {
                      alert("Student profile details will be connected with the backend.");
                    }
                  }}
                >
                  View Profile <span>→</span>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="campus-footer">
          <span>Student Community Platform</span>
          <span>Discover · Connect · Grow</span>
        </footer>
      </main>
    </div>
  );
}

export default CampusExplorer;