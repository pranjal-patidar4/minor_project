import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  createStudentProfile,
  fetchUniversitiesWithStudents,
  type Student,
  type UniversityDetail,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type UniversitiesProps = {
  initialUniversityId?: number | null;
  onBackToCampus: () => void;
  onViewStudent: (student: Student) => void;
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
};

function Universities({
  initialUniversityId = null,
  onBackToCampus,
  onViewStudent,
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
}: UniversitiesProps) {
  const [universities, setUniversities] = useState<UniversityDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUniId, setSelectedUniId] = useState<number>(
    initialUniversityId ?? 1
  );
  const [selectedYear, setSelectedYear] = useState("All Years");
  const [selectedDepartment, setSelectedDepartment] = useState("All Departments");
  const [searchStudent, setSearchStudent] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [departmentName, setDepartmentName] = useState("Computer Science");
  const [studentYear, setStudentYear] = useState("1st Year");
  const [skillsInput, setSkillsInput] = useState("Python, React");
  const [aboutInput, setAboutInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const refreshUniversities = () => {
    fetchUniversitiesWithStudents()
      .then((data) => {
        setUniversities(data);
        if (data.length > 0) {
          setSelectedUniId((prev) =>
            data.some((uni) => uni.id === prev) ? prev : data[0].id
          );
        }
      })
      .catch(() => setUniversities([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    fetchUniversitiesWithStudents()
      .then((data) => {
        if (!active) return;
        setUniversities(data);
        if (data.length > 0 && initialUniversityId) {
          setSelectedUniId(initialUniversityId);
        }
      })
      .catch(() => {
        if (active) setUniversities([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialUniversityId]);

  const selectedUniversity =
    universities.find((uni) => uni.id === selectedUniId) ?? universities[0];

  const filteredDepartments = useMemo(() => {
    if (!selectedUniversity) return [];
    const term = searchStudent.trim().toLowerCase();

    return selectedUniversity.departments
      .filter(
        (dept) =>
          selectedDepartment === "All Departments" ||
          dept.name === selectedDepartment
      )
      .map((dept) => {
        const matchingStudents = dept.students.filter((student) => {
          const yearOk =
            selectedYear === "All Years" || student.year === selectedYear;
          const searchOk =
            !term ||
            student.name.toLowerCase().includes(term) ||
            student.skills.some((skill) =>
              skill.toLowerCase().includes(term)
            );
          return yearOk && searchOk;
        });

        return {
          ...dept,
          filteredStudents: matchingStudents,
        };
      });
  }, [selectedUniversity, selectedDepartment, selectedYear, searchStudent]);

  const handleAddStudent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniversity || !studentName.trim()) return;

    setSubmitting(true);
    setNotice(null);
    try {
      const skills = skillsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      await createStudentProfile({
        name: studentName.trim(),
        college: selectedUniversity.name,
        department: departmentName.trim() || "Computer Science",
        year: studentYear,
        skills,
        about: aboutInput.trim() || undefined,
      });

      setStudentName("");
      setAboutInput("");
      setShowAddForm(false);
      setNotice({
        type: "success",
        text: `Student added under ${selectedUniversity.name} → ${departmentName}!`,
      });
      refreshUniversities();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not add student.",
      });
    } finally {
      setSubmitting(false);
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
        activePage="campus"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Universities & Departments</h2>
            <p>
              Browse every university&apos;s branches, academic years, and student
              names by department
            </p>
          </div>
          <div className="wp-header-actions">
            <button
              type="button"
              className="wp-secondary-btn"
              onClick={onBackToCampus}
            >
              ← Back to Campus Explorer
            </button>
            {selectedUniversity && (
              <button
                type="button"
                className="wp-primary-btn"
                onClick={() => setShowAddForm((prev) => !prev)}
              >
                {showAddForm
                  ? "Close Form"
                  : `+ Add Student to ${selectedUniversity.short}`}
              </button>
            )}
          </div>
        </header>

        {/* University Selector Grid */}
        <div className="wp-grid" style={{ marginBottom: "24px" }}>
          {universities.map((uni) => {
            const isSelected = selectedUniversity?.id === uni.id;
            return (
              <article
                key={uni.id}
                className="wp-card"
                onClick={() => {
                  setSelectedUniId(uni.id);
                  setSelectedDepartment("All Departments");
                  setSelectedYear("All Years");
                }}
                style={{
                  cursor: "pointer",
                  borderColor: isSelected ? "#7545d6" : undefined,
                  boxShadow: isSelected
                    ? "0 10px 26px rgba(117, 69, 214, 0.16)"
                    : undefined,
                }}
              >
                <div className="wp-meta-row" style={{ marginBottom: "8px" }}>
                  <span className="wp-badge">{uni.short}</span>
                  <span>{uni.type}</span>
                </div>
                <h3>{uni.name}</h3>
                <p style={{ marginBottom: "10px" }}>⌖ {uni.location}</p>
                <div className="wp-meta-row">
                  <span>{uni.totalBranches} Branches</span>
                  <span>{uni.years.length} Years</span>
                  <strong style={{ color: "var(--sc-accent-text)" }}>
                    {uni.totalStudentsInDirectory} Students
                  </strong>
                </div>
              </article>
            );
          })}
        </div>

        {notice && (
          <div className={`wp-notice ${notice.type}`}>{notice.text}</div>
        )}

        {showAddForm && selectedUniversity && (
          <form className="wp-form-card" onSubmit={handleAddStudent}>
            <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
              Add Student to {selectedUniversity.name}
            </h3>
            <div className="wp-form-grid">
              <div>
                <label className="wp-label" htmlFor="uni-stu-name">
                  Student Name
                </label>
                <input
                  id="uni-stu-name"
                  className="wp-input"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Aditya Verma"
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="uni-stu-dept">
                  Department / Branch
                </label>
                <input
                  id="uni-stu-dept"
                  className="wp-input"
                  list="uni-dept-suggestions"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="e.g. Computer Science"
                  required
                />
                <datalist id="uni-dept-suggestions">
                  {selectedUniversity.departments.map((d) => (
                    <option value={d.name} key={d.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="wp-label" htmlFor="uni-stu-year">
                  Academic Year
                </label>
                <select
                  id="uni-stu-year"
                  className="wp-select"
                  value={studentYear}
                  onChange={(e) => setStudentYear(e.target.value)}
                >
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>4th Year</option>
                </select>
              </div>
              <div>
                <label className="wp-label" htmlFor="uni-stu-skills">
                  Skills (comma separated)
                </label>
                <input
                  id="uni-stu-skills"
                  className="wp-input"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Python, React, MongoDB"
                />
              </div>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label className="wp-label" htmlFor="uni-stu-about">
                About (optional)
              </label>
              <input
                id="uni-stu-about"
                className="wp-input"
                value={aboutInput}
                onChange={(e) => setAboutInput(e.target.value)}
                placeholder="Short student intro..."
              />
            </div>

            <button type="submit" className="wp-primary-btn" disabled={submitting}>
              {submitting ? "Saving to MongoDB..." : "Save Student Profile"}
            </button>
          </form>
        )}

        {loading && !selectedUniversity ? (
          <div className="wp-card">
            <h3>Loading universities from MongoDB...</h3>
          </div>
        ) : (
          selectedUniversity && (
            <>
              <section className="wp-banner">
                <div>
                  <span className="wp-banner-tag">
                    {selectedUniversity.type.toUpperCase()}
                  </span>
                  <h1>{selectedUniversity.name}</h1>
                  <p>
                    {selectedUniversity.location} · {selectedUniversity.description}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <span
                    className="wp-badge"
                    style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                  >
                    {selectedUniversity.totalBranches} Branches
                  </span>
                  <span
                    className="wp-badge"
                    style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                  >
                    {selectedUniversity.years.length} Years (1st–4th)
                  </span>
                  <span
                    className="wp-badge"
                    style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                  >
                    {selectedUniversity.totalStudentsInDirectory} Directory Students
                  </span>
                </div>
              </section>

              {/* Year Summary & Filters */}
              <section className="dashboard-stats" style={{ marginBottom: "22px" }}>
                {selectedUniversity.years.map((yearLabel) => (
                  <div
                    className="dashboard-card"
                    key={yearLabel}
                    onClick={() =>
                      setSelectedYear((prev) =>
                        prev === yearLabel ? "All Years" : yearLabel
                      )
                    }
                    style={{
                      cursor: "pointer",
                      border:
                        selectedYear === yearLabel
                          ? "2px solid #7545d6"
                          : undefined,
                    }}
                  >
                    <div className="stat-icon purple">🎓</div>
                    <h3>{yearLabel}</h3>
                    <h2>
                      {(selectedUniversity.yearCounts[yearLabel] ?? 0)
                        .toString()
                        .padStart(2, "0")}
                    </h2>
                    <p>Click to filter by {yearLabel}</p>
                  </div>
                ))}
              </section>

              <div className="wp-toolbar">
                <div className="wp-search">
                  <span>⌕</span>
                  <input
                    type="text"
                    value={searchStudent}
                    onChange={(e) => setSearchStudent(e.target.value)}
                    placeholder="Search student name or skill in this university..."
                  />
                </div>

                <select
                  className="wp-select"
                  style={{ width: "auto", minWidth: "180px" }}
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                >
                  <option>All Departments</option>
                  {selectedUniversity.departments.map((dept) => (
                    <option key={dept.name} value={dept.name}>
                      {dept.name}
                    </option>
                  ))}
                </select>

                <select
                  className="wp-select"
                  style={{ width: "auto", minWidth: "140px" }}
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                >
                  <option>All Years</option>
                  {selectedUniversity.years.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Departments & Students List */}
              <div className="wp-grid">
                {filteredDepartments.map((dept) => (
                  <article className="wp-card" key={dept.name}>
                    <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                      <span className="wp-badge">Branch / Dept</span>
                      <span>
                        {dept.filteredStudents.length} student
                        {dept.filteredStudents.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <h3>{dept.name}</h3>

                    {Object.keys(dept.years).length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "6px",
                          marginBottom: "12px",
                        }}
                      >
                        {Object.entries(dept.years).map(([yr, count]) => (
                          <span
                            key={yr}
                            style={{
                              fontSize: "11px",
                              padding: "3px 8px",
                              borderRadius: "999px",
                              background: "var(--sc-accent-soft)",
                              color: "var(--sc-accent-text)",
                              fontWeight: 600,
                            }}
                          >
                            {yr}: {count}
                          </span>
                        ))}
                      </div>
                    )}

                    {dept.filteredStudents.length > 0 ? (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          marginTop: "8px",
                        }}
                      >
                        {dept.filteredStudents.map((student) => (
                          <button
                            type="button"
                            key={student.id}
                            onClick={() => onViewStudent(student)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "10px 12px",
                              borderRadius: "10px",
                              border: "1px solid var(--sc-border)",
                              background: "var(--sc-surface-alt)",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            <div>
                              <strong
                                style={{
                                  display: "block",
                                  color: "var(--sc-text)",
                                  fontSize: "14px",
                                }}
                              >
                                {student.name}
                              </strong>
                              <small style={{ color: "var(--sc-text-muted)", fontSize: "12px" }}>
                                {student.year} · {student.skills.slice(0, 3).join(", ")}
                              </small>
                            </div>
                            <span style={{ color: "var(--sc-accent)", fontWeight: 700 }}>
                              →
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p style={{ marginTop: "8px", fontSize: "13px" }}>
                        No students matching the selected filter in this department yet.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </>
          )
        )}
      </main>
    </div>
  );
}

export default Universities;
