import { useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import { fetchStudents, type Student } from "../lib/api";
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

  useEffect(() => {
    fetchStudents()
      .then(setStudents)
      .catch(() => {
        setStudents([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const searchMatch =
        student.name.toLowerCase().includes(search.toLowerCase()) ||
        student.skills.some((skill) =>
          skill.toLowerCase().includes(search.toLowerCase())
        );

      const collegeMatch =
        college === "All Colleges" || student.college === college;

      const departmentMatch =
        department === "All Departments" ||
        student.department === department;

      const yearMatch = year === "All Years" || student.year === year;

      return searchMatch && collegeMatch && departmentMatch && yearMatch;
    });
  }, [students, search, college, department, year]);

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

          <div className="directory-count">
            <strong>{filteredStudents.length}</strong>
            <small>{loading ? "Loading..." : "Students found"}</small>
          </div>
        </div>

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
              <option>All Colleges</option>
              <option>Acropolis Institute</option>
              <option>IIT Indore</option>
            </select>

            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option>All Departments</option>
              <option>Computer Science</option>
              <option>Information Technology</option>
              <option>Electrical Engineering</option>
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
