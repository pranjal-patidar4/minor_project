import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  createStudentProfile,
  fetchStudents,
  type Student,
} from "../lib/api";
import "./StudentProfile.css";

export type { Student };

type StudentProfileProps = {
  isVisible: boolean;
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

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCollege, setNewCollege] = useState("Acropolis Institute");
  const [newDepartment, setNewDepartment] = useState("Computer Science");
  const [newYear, setNewYear] = useState("1st Year");
  const [newSkills, setNewSkills] = useState("Python, React");
  const [newAbout, setNewAbout] = useState("");
  const [newGithub, setNewGithub] = useState("");
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    fetchStudents()
      .then(setStudents)
      .catch(() => {
        setStudents([]);
      })
      .finally(() => setLoading(false));
  }, []);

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

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const searchMatch =
        student.name.toLowerCase().includes(search.toLowerCase()) ||
        student.skills.some((skill) =>
          skill.toLowerCase().includes(search.toLowerCase())
        );

      const collegeMatch =
        college === "All Colleges" ||
        student.college.toLowerCase() === college.toLowerCase() ||
        (college === "Devi Ahilya Vishwavidyalaya" &&
          student.college.toUpperCase() === "DAVV");

      const departmentMatch =
        department === "All Departments" ||
        student.department === department;

      const yearMatch = year === "All Years" || student.year === year;

      return searchMatch && collegeMatch && departmentMatch && yearMatch;
    });
  }, [students, search, college, department, year]);

  const handleCreateProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newName.trim() || !newCollege.trim() || !newDepartment.trim()) return;

    setCreating(true);
    setFeedback(null);
    try {
      const created = await createStudentProfile({
        name: newName.trim(),
        college: newCollege.trim(),
        department: newDepartment.trim(),
        year: newYear,
        skills: newSkills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        about: newAbout.trim() || undefined,
        github: newGithub.trim() || undefined,
      });
      setStudents((prev) => [...prev, created]);
      setNewName("");
      setNewAbout("");
      setNewGithub("");
      setShowCreateForm(false);
      setFeedback({
        type: "success",
        text: `${created.name} ka Student Profile MongoDB mein save ho gaya!`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not create student profile.",
      });
    } finally {
      setCreating(false);
    }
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
            <span>STUDENT COMMUNITY</span>
            <h1>Student Directory</h1>
            <p>Discover and connect with students in your campus community.</p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="student-view-button"
              style={{ width: "auto", padding: "11px 18px" }}
              onClick={() => setShowCreateForm((prev) => !prev)}
            >
              {showCreateForm ? "Close Form" : "+ Create Student Profile"}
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

        {showCreateForm && (
          <form
            onSubmit={handleCreateProfile}
            style={{
              background: "var(--sc-surface)",
              border: "1px solid var(--sc-border)",
              borderRadius: "18px",
              padding: "20px",
              marginBottom: "20px",
            }}
          >
            <h2 style={{ margin: "0 0 14px", fontSize: "18px", color: "var(--sc-text)" }}>
              Create New Student Profile
            </h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "12px",
                marginBottom: "12px",
              }}
            >
              <input
                type="text"
                placeholder="Full Name (e.g. Sneha Tiwari)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              />
              <input
                type="text"
                list="college-list"
                placeholder="University / College"
                value={newCollege}
                onChange={(e) => setNewCollege(e.target.value)}
                required
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              />
              <datalist id="college-list">
                {knownColleges.map((c) => (
                  <option value={c} key={c} />
                ))}
              </datalist>
              <input
                type="text"
                placeholder="Department / Branch (e.g. Computer Science)"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                required
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              />
              <select
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              >
                <option>1st Year</option>
                <option>2nd Year</option>
                <option>3rd Year</option>
                <option>4th Year</option>
              </select>
              <input
                type="text"
                placeholder="Skills (comma separated)"
                value={newSkills}
                onChange={(e) => setNewSkills(e.target.value)}
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              />
              <input
                type="url"
                placeholder="GitHub URL (optional)"
                value={newGithub}
                onChange={(e) => setNewGithub(e.target.value)}
                style={{ padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--sc-border-strong)", background: "var(--sc-surface-alt)", color: "var(--sc-text)" }}
              />
            </div>
            <textarea
              rows={2}
              placeholder="Short introduction / about..."
              value={newAbout}
              onChange={(e) => setNewAbout(e.target.value)}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "10px 12px",
                borderRadius: "10px",
                border: "1px solid var(--sc-border-strong)",
                background: "var(--sc-surface-alt)",
                color: "var(--sc-text)",
                marginBottom: "12px",
              }}
            />
            <button
              type="submit"
              className="student-view-button"
              style={{ width: "auto", padding: "10px 20px" }}
              disabled={creating}
            >
              {creating ? "Saving Profile..." : "Save Student Profile →"}
            </button>
          </form>
        )}

        <section className="directory-search-section">
          <div className="directory-search">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search by student name or skills..."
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
              <option>All Years</option>
              <option>1st Year</option>
              <option>2nd Year</option>
              <option>3rd Year</option>
              <option>4th Year</option>
            </select>
          </div>
        </section>

        <section className="directory-results">
          <div className="directory-results-heading">
            <h2>Explore Students</h2>
            <span>{filteredStudents.length} results</span>
          </div>

          {filteredStudents.length > 0 ? (
            <div className="student-directory-grid">
              {filteredStudents.map((student) => (
                <article className="student-directory-card" key={student.id}>
                  <div className="student-card-top">
                    <div className="student-card-avatar">
                      {student.initials}
                    </div>
                    <span className="student-card-badge">Student</span>
                  </div>

                  <h3>{student.name}</h3>
                  <p className="student-card-department">
                    {student.department}
                  </p>

                  <div className="student-card-education">
                    <span>🎓 {student.college}</span>
                    <span>📚 {student.year}</span>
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
