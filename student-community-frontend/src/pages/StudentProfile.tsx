import { useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  fetchStudents,
  type AuthUser,
  type Student,
} from "../lib/api";
import "./StudentProfile.css";

export type { Student };

type StudentProfileProps = {
  isVisible: boolean;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
  onEditMyProfile?: () => void;
  onViewStudent: (student: Student) => void;
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
};

const knownColleges = [
  "Acropolis Institute",
  "Devi Ahilya Vishwavidyalaya",
  "IIT Indore",
  "IIM Indore",
];

function StudentProfile({
  isVisible,
  currentUser,
  isGuest = false,
  onEditMyProfile,
  onViewStudent,
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
}: StudentProfileProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [college, setCollege] = useState("All Colleges");
  const [department, setDepartment] = useState("All Departments");
  const [year, setYear] = useState("All Years");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    if (!isVisible) return;
    fetchStudents()
      .then(setStudents)
      .catch(() => {
        setStudents([]);
      })
      .finally(() => setLoading(false));
  }, [isVisible]);

  const collegeOptions = useMemo(() => {
    const items = new Set([...knownColleges, ...students.map((s) => s.college)]);
    return ["All Colleges", ...Array.from(items)];
  }, [students]);

  const departmentOptions = useMemo(() => {
    const items = new Set([
      "Computer Science",
      "Information Technology",
      "Electrical Engineering",
      ...students.map((s) => s.department),
    ]);
    return ["All Departments", ...Array.from(items)];
  }, [students]);

  const yearOptions = useMemo(() => {
    const items = new Set([
      "1st Year",
      "2nd Year",
      "3rd Year",
      "4th Year",
      "Class 9",
      "Class 10",
      "Class 11",
      "Class 12",
      "Fresher",
      "0–2 yrs",
      "2–5 yrs",
      "5+ yrs",
      ...students.map((s) => s.year),
    ]);
    return ["All Years", ...Array.from(items)];
  }, [students]);

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((student) => {
      const searchMatch =
        !term ||
        student.name.toLowerCase().includes(term) ||
        student.college.toLowerCase().includes(term) ||
        (student.city || "").toLowerCase().includes(term) ||
        (student.state || "").toLowerCase().includes(term) ||
        student.skills.some((skill) => skill.toLowerCase().includes(term));

      const collegeMatch =
        college === "All Colleges" ||
        student.college.toLowerCase() === college.toLowerCase() ||
        (college === "Devi Ahilya Vishwavidyalaya" &&
          student.college.toUpperCase() === "DAVV");

      const departmentMatch =
        department === "All Departments" ||
        student.department.toLowerCase() === department.toLowerCase();

      const yearMatch = year === "All Years" || student.year === year;

      return searchMatch && collegeMatch && departmentMatch && yearMatch;
    }).sort((a, b) => Number(Boolean(b.isRegistered)) - Number(Boolean(a.isRegistered)));
  }, [students, search, college, department, year]);

  const DEFAULT_VISIBLE_PROFILES = 12;
  const hasActiveFilter =
    Boolean(search.trim()) ||
    college !== "All Colleges" ||
    department !== "All Departments" ||
    year !== "All Years";
  const displayedStudents = hasActiveFilter
    ? filteredStudents
    : filteredStudents.slice(0, DEFAULT_VISIBLE_PROFILES);
  const isCappedToDefault =
    !hasActiveFilter && filteredStudents.length > DEFAULT_VISIBLE_PROFILES;

  const handleMyProfileClick = () => {
    if (isGuest || !currentUser) {
      setFeedback({
        type: "error",
        text: "Please sign up or log in first to create your verified student profile.",
      });
      return;
    }
    setFeedback(null);
    onEditMyProfile?.();
  };

  return (
    <div
      className="student-profile-page"
      style={{ display: isVisible ? "flex" : "none" }}
    >
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        onProfileClick={onProfile}
        activePage="profile"
      />

      <main className="student-profile-main">
        <div className="student-profile-heading">
          <div>
            <span>CAMPUS HUB</span>
            <h1>Student Directory</h1>
            <p>Discover and connect with students in your campus community.</p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="student-view-button"
              style={{ width: "auto", padding: "11px 18px" }}
              onClick={handleMyProfileClick}
            >
              {currentUser?.profileCompleted
                ? "✎ Edit My Profile"
                : "+ Complete My Profile"}
            </button>

            <div className="directory-count">
              <strong>{filteredStudents.length}</strong>
              <small>{loading ? "Loading..." : "Students found"}</small>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            style={{
              marginBottom: "16px",
              padding: "12px 16px",
              borderRadius: "12px",
              background: feedback.type === "success" ? "var(--sc-success-bg)" : "var(--sc-error-bg)",
              border: `1px solid ${feedback.type === "success" ? "var(--sc-success-border)" : "var(--sc-error-border)"}`,
              color: feedback.type === "success" ? "var(--sc-success-text)" : "var(--sc-error-text)",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            {feedback.text}
          </div>
        )}

        <section className="directory-search-section">
          <div className="directory-search">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search by name, campus, city, state or skills..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="directory-filters">
            <select value={college} onChange={(e) => setCollege(e.target.value)}>
              {collegeOptions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              {departmentOptions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select value={year} onChange={(e) => setYear(e.target.value)}>
              {yearOptions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </section>

        <section className="directory-results">
          <div className="directory-results-heading">
            <h2>Explore Students</h2>
            <span>
              {isCappedToDefault
                ? `Showing ${displayedStudents.length} of ${filteredStudents.length} · Search or filter to find more`
                : `${filteredStudents.length} results`}
            </span>
          </div>

          {displayedStudents.length > 0 ? (
            <div className="student-directory-grid">
              {displayedStudents.map((student) => (
                <article className="student-directory-card" key={student.id}>
                  <div className="student-card-top">
                    <div className="student-card-avatar">
                      {student.initials}
                    </div>
                    <span className="student-card-badge">
                      {student.isRegistered ? "✓ Registered" : "Student"}
                    </span>
                  </div>

                  <h3>{student.name}</h3>
                  <p className="student-card-department">
                    {student.department}
                  </p>

                  <div className="student-card-education">
                    <span>
                      {student.institutionType === "professional"
                        ? "💼"
                        : student.institutionType === "school"
                          ? "🏫"
                          : "🎓"}{" "}
                      {student.college}
                    </span>
                    <span>
                      {student.institutionType === "professional" ? "⏱" : "📚"}{" "}
                      {student.year}
                    </span>
                    {(student.city || student.state) && (
                      <span>
                        ⌖ {[student.city, student.state].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </div>

                  <div className="student-card-skills">
                    {student.skills.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="student-view-button"
                    onClick={() => onViewStudent(student)}
                  >
                    View Profile →
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="directory-empty">
              <span>⌕</span>
              <h3>{loading ? "Loading students..." : "No students found"}</h3>
              <p>
                {loading
                  ? "Fetching student profiles from MongoDB."
                  : "Try changing your search or filters."}
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default StudentProfile;
