import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  createUniversity,
  fetchCampus,
  submitUploadRequest,
  type AuthUser,
  type Community,
  type Student,
  type University,
} from "../lib/api";
import "./CampusExplorer.css";
import "./WorkspacePages.css";

type CampusExplorerProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCommunities: () => void;
  onChat: () => void;
  isGuest?: boolean;
  currentUser?: AuthUser | null;
  onUserUpdated?: (user: AuthUser) => void;
};

const fallbackUniversities: University[] = [
  {
    id: 1,
    name: "Acropolis Institute",
    short: "AI",
    location: "Indore, Madhya Pradesh",
    type: "Private Institute",
    color: "acropolis",
    description: "Discover students and campus communities.",
    filterCategory: "Technology",
  },
];

const communityPreviews = [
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

function CampusExplorer({
  onLogout,
  onDashboard,
  onCommunities,
  onChat,
  isGuest = false,
  currentUser,
  onUserUpdated,
}: CampusExplorerProps) {
  const [universities, setUniversities] = useState<University[]>(fallbackUniversities);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [loading, setLoading] = useState(true);

  const [showCreateCampusForm, setShowCreateCampusForm] = useState(false);
  const [campusName, setCampusName] = useState("");
  const [campusShort, setCampusShort] = useState("");
  const [campusLocation, setCampusLocation] = useState("");
  const [campusType, setCampusType] = useState("Private Institute");
  const [campusCategory, setCampusCategory] = useState("Technology");
  const [campusDesc, setCampusDesc] = useState("");
  const [submittingCampus, setSubmittingCampus] = useState(false);
  const [campusNotice, setCampusNotice] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);

  const isGlobalAdmin = !isGuest && currentUser?.role === "admin";

  useEffect(() => {
    fetchCampus()
      .then((data) => {
        if (data.universities?.length) {
          setUniversities(data.universities);
        }
        if (data.communities?.length) {
          setCommunities(data.communities);
        }
        if (data.students?.length) {
          setStudents(data.students);
        }
      })
      .catch(() => {
        // Keep fallback
      })
      .finally(() => setLoading(false));
  }, []);

  const handleCreateOrRequestCampus = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setCampusNotice({
        type: "error",
        text: "Please login first to create or request a campus.",
      });
      return;
    }

    const cleanName = campusName.trim().replace(/\s+/g, " ");
    if (cleanName.length < 2) {
      setCampusNotice({ type: "error", text: "Campus name must be at least 2 characters." });
      return;
    }
    if (
      universities.some(
        (u) => u.name.trim().replace(/\s+/g, " ").toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setCampusNotice({
        type: "error",
        text: `Campus '${cleanName}' already exists. One name cannot be used twice.`,
      });
      return;
    }

    setSubmittingCampus(true);
    setCampusNotice(null);
    try {
      if (isGlobalAdmin) {
        const res = await createUniversity({
          name: cleanName,
          short: campusShort.trim(),
          location: campusLocation.trim(),
          type: campusType,
          filterCategory: campusCategory,
          description: campusDesc.trim(),
        });
        setUniversities((prev) => [...prev, res.university]);
        onUserUpdated?.(res.user);
        setCampusNotice({
          type: "success",
          text: `Campus '${res.university.name}' created and you are set as its Admin!`,
        });
      } else {
        await submitUploadRequest({
          requestType: "create_university",
          targetType: "college",
          targetName: cleanName,
          title: cleanName,
          short: campusShort.trim(),
          location: campusLocation.trim(),
          orgType: campusType,
          filterCategory: campusCategory,
          description: campusDesc.trim(),
        });
        window.dispatchEvent(new Event("requests-updated"));
        window.dispatchEvent(new Event("notifications-updated"));
        setCampusNotice({
          type: "info",
          text: `Request to create '${cleanName}' sent to Global Admin (Pranjal)! Once approved, you will become its Admin.`,
        });
      }
      setCampusName("");
      setCampusShort("");
      setCampusLocation("");
      setCampusDesc("");
      setShowCreateCampusForm(false);
    } catch (err) {
      setCampusNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not process campus request.",
      });
    } finally {
      setSubmittingCampus(false);
    }
  };

  const filteredUniversities = useMemo(() => {
    return universities.filter((university) => {
      return (
        university.name.toLowerCase().includes(search.toLowerCase()) ||
        university.location.toLowerCase().includes(search.toLowerCase()) ||
        university.type.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [universities, search]);

  const openUniversityPage = (universityId: number) => {
    window.dispatchEvent(
      new CustomEvent("open-university", { detail: universityId })
    );
  };

  const displayName =
    currentUser?.full_name ||
    currentUser?.username ||
    (isGuest ? "Guest User" : "Student");

  return (
    <div className="dashboard-layout campus-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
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
                <small>{loading ? "Syncing MongoDB..." : "Live MongoDB data"}</small>
              </div>
            </div>

            <div className="dashboard-user">
              <div className="user-avatar">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <strong>{displayName}</strong>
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
              <h2>Explore Campuses</h2>
              <p>Find your institute and explore its student network.</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="wp-primary-btn"
                onClick={() => {
                  if (isGuest || !currentUser) {
                    setCampusNotice({
                      type: "error",
                      text: "Please login first to create or request a campus.",
                    });
                    return;
                  }
                  setCampusNotice(null);
                  setShowCreateCampusForm((prev) => !prev);
                }}
              >
                {showCreateCampusForm ? "Close Form" : "+ Create Campus"}
              </button>
              <span className="campus-result-count">
                {filteredUniversities.length} Campuses
              </span>
            </div>
          </div>

          {campusNotice && (
            <div className={`wp-notice ${campusNotice.type}`} style={{ marginBottom: "16px" }}>
              {campusNotice.text}
            </div>
          )}

          {showCreateCampusForm && (
            <form
              className="wp-form-card"
              onSubmit={handleCreateOrRequestCampus}
              style={{ marginBottom: "18px" }}
            >
              <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
                {isGlobalAdmin
                  ? "Create New Campus / University"
                  : "Request New Campus / University (Global Admin Approval)"}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: "13px", color: "var(--sc-text-soft)" }}>
                {isGlobalAdmin
                  ? "Duplicate names across Campuses or Communities are not allowed."
                  : "Your request will go to the Global Admin (Pranjal). Once approved, you automatically become this campus's Admin."}
              </p>
              <div className="wp-form-grid">
                <div>
                  <label className="wp-label" htmlFor="new-campus-name">
                    Campus / University Name (Unique)
                  </label>
                  <input
                    id="new-campus-name"
                    className="wp-input"
                    value={campusName}
                    onChange={(e) => setCampusName(e.target.value)}
                    placeholder="e.g. SGSITS Indore"
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </div>
                <div>
                  <label className="wp-label" htmlFor="new-campus-short">
                    Short Name (optional)
                  </label>
                  <input
                    id="new-campus-short"
                    className="wp-input"
                    value={campusShort}
                    onChange={(e) => setCampusShort(e.target.value)}
                    placeholder="e.g. SGSITS"
                    maxLength={12}
                  />
                </div>
                <div>
                  <label className="wp-label" htmlFor="new-campus-location">
                    Location
                  </label>
                  <input
                    id="new-campus-location"
                    className="wp-input"
                    value={campusLocation}
                    onChange={(e) => setCampusLocation(e.target.value)}
                    placeholder="e.g. Indore, Madhya Pradesh"
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </div>
                <div>
                  <label className="wp-label" htmlFor="new-campus-type">
                    Institution Type
                  </label>
                  <select
                    id="new-campus-type"
                    className="wp-select"
                    value={campusType}
                    onChange={(e) => setCampusType(e.target.value)}
                  >
                    <option value="Private Institute">Private Institute</option>
                    <option value="State University">State University</option>
                    <option value="Institute of National Importance">
                      Institute of National Importance
                    </option>
                    <option value="Autonomous College">Autonomous College</option>
                  </select>
                </div>
                <div>
                  <label className="wp-label" htmlFor="new-campus-cat">
                    Category
                  </label>
                  <select
                    id="new-campus-cat"
                    className="wp-select"
                    value={campusCategory}
                    onChange={(e) => setCampusCategory(e.target.value)}
                  >
                    <option value="Technology">Technology</option>
                    <option value="Universities">Universities</option>
                    <option value="Management">Management</option>
                  </select>
                </div>
              </div>
              <div style={{ marginBottom: "14px" }}>
                <label className="wp-label" htmlFor="new-campus-desc">
                  Description
                </label>
                <textarea
                  id="new-campus-desc"
                  className="wp-textarea"
                  rows={2}
                  value={campusDesc}
                  onChange={(e) => setCampusDesc(e.target.value)}
                  placeholder="Brief details about this campus/university..."
                  maxLength={500}
                />
              </div>
              <button type="submit" className="wp-primary-btn" disabled={submittingCampus}>
                {submittingCampus
                  ? "Submitting..."
                  : isGlobalAdmin
                    ? "Create Campus"
                    : "Send Request to Global Admin"}
              </button>
            </form>
          )}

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
            {["All", "Universities", "Technology", "Management", "School", "Professionals"].map((filter) => (
              <button
                type="button"
                key={filter}
                className={`campus-filter ${activeFilter === filter ? "selected" : ""}`}
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
        </section>

        {/* University Cards */}
        <section className="campus-university-section">
          <div className="campus-university-grid">
            {filteredUniversities
              .filter((university) => {
                if (activeFilter === "All" || activeFilter === "Universities") {
                  return activeFilter === "All"
                    ? true
                    : university.filterCategory !== "School" &&
                        university.type !== "School" &&
                        university.filterCategory !== "Professionals" &&
                        university.type !== "Professionals";
                }
                if (activeFilter === "School") {
                  return (
                    university.filterCategory === "School" ||
                    university.type === "School"
                  );
                }
                if (activeFilter === "Professionals") {
                  return (
                    university.filterCategory === "Professionals" ||
                    university.type === "Professionals"
                  );
                }
                if (activeFilter === "Technology") {
                  return (
                    university.filterCategory === "Technology" ||
                    university.id === 1 ||
                    university.id === 3
                  );
                }
                if (activeFilter === "Management") {
                  return (
                    university.filterCategory === "Management" ||
                    university.id === 4
                  );
                }
                return true;
              })
              .map((university) => (
                <article
                  className="university-card"
                  key={university.id}
                  style={{ cursor: "pointer" }}
                  onClick={() => openUniversityPage(university.id)}
                >
                  <div className={`university-card-cover ${university.color}`}>
                    <div className="university-monogram">{university.short}</div>
                    <span className="university-card-type">{university.type}</span>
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
                    {university.isOtherHub &&
                      university.campusNames &&
                      university.campusNames.length > 0 && (
                        <p
                          className="university-location"
                          style={{
                            marginTop: "6px",
                            fontSize: "12px",
                            fontWeight: 600,
                            color: "var(--sc-accent-text)",
                          }}
                        >
                          {university.type === "Professionals"
                            ? "💼"
                            : university.type === "School"
                              ? "🏫"
                              : "🎓"}{" "}
                          {university.campusNames.slice(0, 3).join(", ")}
                          {university.campusNames.length > 3
                            ? ` +${university.campusNames.length - 3} more`
                            : ""}
                        </p>
                      )}

                    <div className="university-card-footer">
                      <span className="university-status">
                        <i />
                        {(() => {
                          const count =
                            university.registeredStudentCount ??
                            university.studentCount ??
                            0;
                          if (university.type === "Professionals") {
                            return `${count} registered member${count === 1 ? "" : "s"}`;
                          }
                          return `${count} registered student${count === 1 ? "" : "s"}`;
                        })()}
                      </span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openUniversityPage(university.id);
                        }}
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
              <button type="button" onClick={() => setSearch("")}>
                Clear Search
              </button>
            </div>
          )}
        </section>

        {/* Communities */}
        <section className="campus-discovery-section">
          <div className="campus-section-heading">
            <div>
              <span className="campus-eyebrow">CONNECT & COLLABORATE</span>
              <h2>Discover Communities</h2>
              <p>Find groups built around your interests.</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={onCommunities}
              >
                + Create Community
              </button>
              <span className="campus-view-label">Community Preview</span>
            </div>
          </div>

          <div className="campus-community-grid">
            {(communities.length > 0
              ? communities.map((c, idx) => ({
                  icon: c.initials || "⌘",
                  name: c.name,
                  category: c.category,
                  members: `${c.members} members`,
                  color: ["community-purple", "community-blue", "community-orange"][idx % 3],
                }))
              : communityPreviews
            ).map((community) => (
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
                  onClick={onCommunities}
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
              <p>Explore student profiles stored in MongoDB.</p>
            </div>
            <span className="campus-view-label">Public Profiles</span>
          </div>

          <div className="campus-student-grid">
            {students.map((student, index) => {
              const avatarColors = ["avatar-purple", "avatar-blue", "avatar-orange"];
              return (
                <article className="campus-student-card" key={student.id}>
                  <div className={`student-avatar ${avatarColors[index % avatarColors.length]}`}>
                    {student.initials}
                  </div>
                  <h3>{student.name}</h3>
                  <p className="student-course">{student.department}</p>
                  <p className="student-college">{student.college}</p>

                  <div className="student-skills">
                    {student.skills.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>

                  <button type="button" onClick={onDashboard}>
                    Back to Dashboard <span>→</span>
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="campus-footer">
          <span>Campus Hub</span>
          <span>Discover · Connect · Grow</span>
        </footer>
      </main>
    </div>
  );
}

export default CampusExplorer;
