import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  fetchCampus,
  updateCurrentUser,
  type AuthUser,
  type University,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type CompleteProfileProps = {
  currentUser: AuthUser | null;
  isOnboarding?: boolean;
  onCompleted: (updatedUser: AuthUser) => void;
  onSkip?: () => void;
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
};

const COLLEGE_YEARS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Postgraduate",
  "Other",
];

const SCHOOL_CLASSES = [
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Other",
];

const EXPERIENCE_LEVELS = [
  "Fresher",
  "0–2 yrs",
  "2–5 yrs",
  "5+ yrs",
  "Other",
];

type ProfileKind = "college" | "school" | "professional";

function resolveProfileKind(raw: string | null | undefined): ProfileKind {
  if (raw === "school") return "school";
  if (raw === "professional") return "professional";
  return "college";
}

function getYearOptions(kind: ProfileKind): string[] {
  if (kind === "school") return SCHOOL_CLASSES;
  if (kind === "professional") return EXPERIENCE_LEVELS;
  return COLLEGE_YEARS;
}

function getDefaultYear(kind: ProfileKind): string {
  if (kind === "school") return "Class 10";
  if (kind === "professional") return "0–2 yrs";
  return "1st Year";
}

function CompleteProfile({
  currentUser,
  isOnboarding = false,
  onCompleted,
  onSkip,
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
}: CompleteProfileProps) {
  const initialType = resolveProfileKind(currentUser?.institutionType);

  const [institutionType, setInstitutionType] =
    useState<ProfileKind>(initialType);
  const [fullName, setFullName] = useState(
    currentUser?.full_name || currentUser?.username || ""
  );
  const [campusName, setCampusName] = useState(currentUser?.college || "");
  const [city, setCity] = useState(currentUser?.city || "");
  const [stateName, setStateName] = useState(currentUser?.state || "");
  const [course, setCourse] = useState(currentUser?.department || "");
  const [classOrYear, setClassOrYear] = useState(
    currentUser?.year || getDefaultYear(initialType)
  );
  const [skillsInput, setSkillsInput] = useState(
    currentUser?.skills?.length ? currentUser.skills.join(", ") : ""
  );
  const [bio, setBio] = useState(currentUser?.bio || "");

  const [campuses, setCampuses] = useState<University[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchCampus()
      .then((data) => {
        if (data.universities?.length) {
          setCampuses(data.universities);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    const nextType = resolveProfileKind(currentUser.institutionType);
    setInstitutionType(nextType);
    setFullName(currentUser.full_name || currentUser.username || "");
    setCampusName(currentUser.college || "");
    setCity(currentUser.city || "");
    setStateName(currentUser.state || "");
    setCourse(currentUser.department || "");
    setClassOrYear(currentUser.year || getDefaultYear(nextType));
    setSkillsInput(currentUser.skills?.length ? currentUser.skills.join(", ") : "");
    setBio(currentUser.bio || "");
  }, [currentUser]);

  const handleTypeChange = (nextType: ProfileKind) => {
    setInstitutionType(nextType);
    const options = getYearOptions(nextType);
    if (!options.includes(classOrYear)) {
      setClassOrYear(getDefaultYear(nextType));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (
      !fullName.trim() ||
      !campusName.trim() ||
      !city.trim() ||
      !stateName.trim() ||
      !course.trim()
    ) {
      setFeedback({
        type: "error",
        text: "Please fill in your name, campus name, city, state, and course/stream.",
      });
      return;
    }

    setSaving(true);
    try {
      const skills = skillsInput
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const updatedUser = await updateCurrentUser({
        full_name: fullName.trim(),
        institutionType,
        college: campusName.trim(),
        city: city.trim(),
        state: stateName.trim(),
        department: course.trim(),
        year: classOrYear,
        skills: skills.length ? skills : ["Student"],
        bio: bio.trim() || undefined,
      });

      setFeedback({
        type: "success",
        text: "Your default student profile is saved! You now appear in your campus section and chat.",
      });
      onCompleted(updatedUser);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not save your profile details.",
      });
    } finally {
      setSaving(false);
    }
  };

  const isSchool = institutionType === "school";
  const isProfessional = institutionType === "professional";
  const yearOptions = getYearOptions(institutionType);

  const formContent = (
    <div style={{ maxWidth: "760px", margin: isOnboarding ? "0 auto" : "0" }}>
      <section className="wp-banner" style={{ marginBottom: "20px" }}>
        <div>
          <span className="wp-banner-tag">
            {isOnboarding ? "STEP 2 OF 2 · WELCOME" : "MY PROFILE"}
          </span>
          <h1>
            {isOnboarding
              ? "Tell us about yourself"
              : "Edit Your Profile"}
          </h1>
          <p>
            {isOnboarding
              ? "Whether you're a college student, school student, or working professional — we'll create your default profile so people can find you in the right hub and chat."
              : "Update your campus or company, location, course/role, and year/experience. Changes sync automatically across the platform."}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          className={`wp-notice ${feedback.type}`}
          role="status"
          style={{ marginBottom: "16px" }}
        >
          {feedback.text}
        </div>
      )}

      <form className="wp-form-card" onSubmit={handleSubmit}>
        <div style={{ marginBottom: "18px" }}>
          <span className="wp-label" style={{ display: "block", marginBottom: "8px" }}>
            I am a...
          </span>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`wp-chip ${institutionType === "college" ? "active" : ""}`}
              onClick={() => handleTypeChange("college")}
            >
              🎓 College / University Student
            </button>
            <button
              type="button"
              className={`wp-chip ${isSchool ? "active" : ""}`}
              onClick={() => handleTypeChange("school")}
            >
              🏫 School Student
            </button>
            <button
              type="button"
              className={`wp-chip ${isProfessional ? "active" : ""}`}
              onClick={() => handleTypeChange("professional")}
            >
              💼 Working Professional
            </button>
          </div>
        </div>

        <div className="wp-form-grid">
          <div>
            <label className="wp-label" htmlFor="cp-fullname">
              Full Name *
            </label>
            <input
              id="cp-fullname"
              className="wp-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              required
            />
          </div>

          <div>
            <label className="wp-label" htmlFor="cp-campus">
              {isProfessional
                ? "Company / Organization *"
                : isSchool
                  ? "School Name *"
                  : "College / University Name *"}
            </label>
            <input
              id="cp-campus"
              className="wp-input"
              list={isProfessional ? undefined : "cp-campus-suggestions"}
              value={campusName}
              onChange={(e) => setCampusName(e.target.value)}
              placeholder={
                isProfessional
                  ? "e.g. TCS, Infosys, Freelancer"
                  : isSchool
                    ? "e.g. Delhi Public School"
                    : "e.g. Acropolis Institute"
              }
              required
            />
            {!isProfessional && (
              <datalist id="cp-campus-suggestions">
                {campuses.map((c) => (
                  <option value={c.name} key={c.id} />
                ))}
              </datalist>
            )}
            <small style={{ color: "var(--sc-text-muted)", fontSize: "11px" }}>
              {isProfessional
                ? "Your profile will appear under Professionals & Alumni — separate from student counts."
                : "Pick an official campus or type your own — unlisted campuses show under Other Universities / Other Schools until approved by Global Admin."}
            </small>
          </div>

          <div>
            <label className="wp-label" htmlFor="cp-city">
              City *
            </label>
            <input
              id="cp-city"
              className="wp-input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Indore"
              required
            />
          </div>

          <div>
            <label className="wp-label" htmlFor="cp-state">
              State *
            </label>
            <input
              id="cp-state"
              className="wp-input"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="e.g. Madhya Pradesh"
              required
            />
          </div>

          <div>
            <label className="wp-label" htmlFor="cp-course">
              {isProfessional
                ? "Job Role / Field *"
                : isSchool
                  ? "Stream / Section *"
                  : "Course / Branch *"}
            </label>
            <input
              id="cp-course"
              className="wp-input"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder={
                isProfessional
                  ? "e.g. Software Engineer, Data Analyst"
                  : isSchool
                    ? "e.g. Science (PCM), Commerce, Arts"
                    : "e.g. Computer Science, B.Tech, BCA"
              }
              required
            />
          </div>

          <div>
            <label className="wp-label" htmlFor="cp-year">
              {isProfessional
                ? "Experience *"
                : isSchool
                  ? "Class *"
                  : "Academic Year *"}
            </label>
            <select
              id="cp-year"
              className="wp-select"
              value={classOrYear}
              onChange={(e) => setClassOrYear(e.target.value)}
            >
              {yearOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: "14px" }}>
          <label className="wp-label" htmlFor="cp-skills">
            Skills / Interests (optional, comma separated)
          </label>
          <input
            id="cp-skills"
            className="wp-input"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            placeholder={
              isSchool
                ? "e.g. Maths, Robotics, Debate"
                : "e.g. Python, React, Data Science"
            }
          />
        </div>

        <div style={{ marginTop: "14px", marginBottom: "18px" }}>
          <label className="wp-label" htmlFor="cp-bio">
            Short Bio / About (optional)
          </label>
          <textarea
            id="cp-bio"
            className="wp-textarea"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell classmates a bit about yourself..."
            maxLength={500}
          />
        </div>

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
          <button type="submit" className="wp-primary-btn" disabled={saving}>
            {saving
              ? "Saving Profile..."
              : isOnboarding
                ? "Save & Enter Campus Hub →"
                : "Save Profile Changes"}
          </button>

          {isOnboarding && onSkip && (
            <button
              type="button"
              className="wp-secondary-btn"
              onClick={onSkip}
              disabled={saving}
            >
              Skip for now
            </button>
          )}
        </div>
      </form>
    </div>
  );

  if (isOnboarding) {
    return (
      <main
        style={{
          minHeight: "100vh",
          padding: "40px 20px",
          background: "var(--sc-bg)",
          boxSizing: "border-box",
        }}
      >
        {formContent}
      </main>
    );
  }

  return (
    <div className="dashboard-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        onProfileClick={onProfile}
        activePage="profile"
      />
      <main className="dashboard-main">{formContent}</main>
    </div>
  );
}

export default CompleteProfile;
