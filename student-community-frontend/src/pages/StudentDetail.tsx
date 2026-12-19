import Sidebar from "../components/Sidebar";
import type { Student } from "./StudentProfile";
import "./StudentDetail.css";

type StudentDetailProps = {
  student: Student;
  onBack: () => void;
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
};

function StudentDetail({
  student,
  onBack,
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
}: StudentDetailProps) {
  return (
    <div className="student-detail-page">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        onProfileClick={onProfile}
        activePage="profile"
      />

      <main className="student-detail-main">
        <button className="student-detail-back" onClick={onBack} type="button">
          ← Back to Students
        </button>

        <section className="student-detail-header">
          <div className="student-detail-identity">
            <div className="student-detail-initials">{student.initials}</div>

            <div>
              <span className="student-detail-eyebrow">
                {student.institutionType === "professional"
                  ? "PROFESSIONAL PROFILE"
                  : "STUDENT PROFILE"}
              </span>
              <h1>{student.name}</h1>
              <p>{student.department}</p>
              <div className="student-detail-tags">
                <span>{student.college}</span>
                <span>{student.year}</span>
                {(student.city || student.state) && (
                  <span>{[student.city, student.state].filter(Boolean).join(", ")}</span>
                )}
              </div>
            </div>
          </div>
          <span className="student-detail-status">
            {student.institutionType === "professional"
              ? student.isRegistered
                ? "✓ Professional"
                : "Professional"
              : student.isRegistered
                ? "✓ Registered"
                : "Student"}
          </span>
        </section>

        <div className="student-detail-grid">
          <section className="student-detail-card student-detail-about">
            <h2>About</h2>
            <p>
              {student.about ||
                "No introduction added yet. This student can add a short bio to tell others about their interests and academic journey."}
            </p>
          </section>

          <section className="student-detail-card">
            <h2>
              {student.institutionType === "professional" ? "Work & Experience" : "Education"}
            </h2>
            <div className="student-detail-info">
              <span>
                {student.institutionType === "professional"
                  ? "Company / Organization"
                  : student.institutionType === "school"
                    ? "School"
                    : "College / Campus"}
              </span>
              <strong>{student.college}</strong>
            </div>
            {(student.city || student.state) && (
              <div className="student-detail-info">
                <span>Location</span>
                <strong>{[student.city, student.state].filter(Boolean).join(", ")}</strong>
              </div>
            )}
            <div className="student-detail-info">
              <span>
                {student.institutionType === "professional"
                  ? "Job Role / Field"
                  : student.institutionType === "school"
                    ? "Stream / Section"
                    : "Course / Department"}
              </span>
              <strong>{student.department}</strong>
            </div>
            <div className="student-detail-info">
              <span>
                {student.institutionType === "professional"
                  ? "Experience"
                  : student.institutionType === "school"
                    ? "Class"
                    : "Academic Year"}
              </span>
              <strong>{student.year}</strong>
            </div>
          </section>

          <section className="student-detail-card">
            <h2>Skills</h2>
            <div className="student-detail-skills">
              {student.skills.map((skill) => (
                <span key={skill}>{skill}</span>
              ))}
            </div>
          </section>

          <section className="student-detail-card">
            <h2>Projects</h2>
            {student.projects && student.projects.length > 0 ? (
              student.projects.map((project) => (
                <div className="student-detail-info" key={project.name}>
                  <span>{project.name}</span>
                  <strong>{project.tech}</strong>
                </div>
              ))
            ) : (
              <div className="student-detail-empty">
                <span>▣</span>
                <p>No projects added yet.</p>
              </div>
            )}
          </section>

          <section className="student-detail-card">
            <h2>GitHub Profile</h2>
            {student.github ? (
              <div className="student-detail-info">
                <span>Repository Link</span>
                <a href={student.github} target="_blank" rel="noreferrer">
                  {student.github}
                </a>
              </div>
            ) : (
              <div className="student-detail-empty">
                <span>⌘</span>
                <p>GitHub profile not added yet.</p>
              </div>
            )}
          </section>

          <section className="student-detail-card">
            <h2>Achievements</h2>
            {student.achievements && student.achievements.length > 0 ? (
              <div className="student-detail-skills">
                {student.achievements.map((item) => (
                  <span key={item}>✦ {item}</span>
                ))}
              </div>
            ) : (
              <div className="student-detail-empty">
                <span>✦</span>
                <p>No achievements added yet.</p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default StudentDetail;
