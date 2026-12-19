import { useEffect, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  fetchCampus,
  fetchDashboard,
  getStoredLoginTime,
  updateCurrentUser,
  type AuthUser,
  type DashboardData,
  type University,
} from "../lib/api";
import type { ThemeMode } from "../lib/theme";
import "./Dashboard.css";
import "./WorkspacePages.css";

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

type SettingsProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  onUserUpdated?: (user: AuthUser) => void;
  onEditMyProfile?: () => void;
};

function Settings({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
  theme,
  onThemeChange,
  onUserUpdated,
}: SettingsProps) {
  const isDark = theme === "dark";
  const [stats, setStats] = useState<DashboardData["stats"] | null>(null);
  const [campuses, setCampuses] = useState<University[]>([]);
  const loginTimeIso = getStoredLoginTime();

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [institutionType, setInstitutionType] = useState<ProfileKind>(
    resolveProfileKind(currentUser?.institutionType)
  );
  const [fullName, setFullName] = useState(
    currentUser?.full_name || currentUser?.username || ""
  );
  const [campusName, setCampusName] = useState(currentUser?.college || "");
  const [city, setCity] = useState(currentUser?.city || "");
  const [stateName, setStateName] = useState(currentUser?.state || "");
  const [course, setCourse] = useState(currentUser?.department || "");
  const [classOrYear, setClassOrYear] = useState(
    currentUser?.year ||
      getDefaultYear(resolveProfileKind(currentUser?.institutionType))
  );
  const [skillsInput, setSkillsInput] = useState(
    currentUser?.skills?.length ? currentUser.skills.join(", ") : ""
  );
  const [bio, setBio] = useState(currentUser?.bio || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((data) => {
        if (active) setStats(data.stats);
      })
      .catch(() => {
        // Keep graceful fallback if backend is unreachable
      });
    fetchCampus()
      .then((data) => {
        if (active && data.universities?.length) {
          setCampuses(data.universities);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentUser?.email, isGuest]);

  const syncFormFromUser = (user: AuthUser | null | undefined) => {
    const nextType = resolveProfileKind(user?.institutionType);
    setInstitutionType(nextType);
    setFullName(user?.full_name || user?.username || "");
    setCampusName(user?.college || "");
    setCity(user?.city || "");
    setStateName(user?.state || "");
    setCourse(user?.department || "");
    setClassOrYear(user?.year || getDefaultYear(nextType));
    setSkillsInput(user?.skills?.length ? user.skills.join(", ") : "");
    setBio(user?.bio || "");
  };

  useEffect(() => {
    if (!isEditingProfile) {
      syncFormFromUser(currentUser);
    }
  }, [currentUser, isEditingProfile]);

  const handleTypeChange = (nextType: ProfileKind) => {
    setInstitutionType(nextType);
    const options = getYearOptions(nextType);
    if (!options.includes(classOrYear)) {
      setClassOrYear(getDefaultYear(nextType));
    }
  };

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileNotice(null);

    if (
      !fullName.trim() ||
      !campusName.trim() ||
      !city.trim() ||
      !stateName.trim() ||
      !course.trim()
    ) {
      setProfileNotice({
        type: "error",
        text: "Please fill in your name, campus/school name, city, state, and course/stream.",
      });
      return;
    }

    setSavingProfile(true);
    try {
      const skills = skillsInput
        .split(",")
        .map((s) => s.trim())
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

      onUserUpdated?.(updatedUser);
      setIsEditingProfile(false);
      setProfileNotice({
        type: "success",
        text: "Student profile updated! Changes are synced with your University/Campus section and Chat.",
      });
      fetchDashboard()
        .then((data) => setStats(data.stats))
        .catch(() => undefined);
    } catch (err) {
      setProfileNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not save your student profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const formattedLoginTime = isGuest
    ? "Guest session"
    : loginTimeIso
      ? new Date(loginTimeIso).toLocaleString()
      : "Active session";

  const formattedMemberSince =
    !isGuest && currentUser?.created_at
      ? new Date(currentUser.created_at).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "--";

  const accountRoleText = isGuest
    ? "Guest"
    : currentUser?.role === "admin"
      ? "Global Admin"
      : (currentUser?.adminColleges?.length ?? 0) > 0 ||
          (currentUser?.adminCommunities?.length ?? 0) > 0
        ? "Campus / Community Admin"
        : "Registered Student";

  const connectedCommunitiesText = stats
    ? `${stats.communities} of ${stats.totalCommunities}`
    : "--";
  const messagesCountText = stats ? String(stats.messages ?? 0) : "--";
  const sharedFilesText = stats ? String(stats.sharedFiles ?? 0) : "--";

  const isSchoolUser = currentUser?.institutionType === "school";
  const isProfessionalUser = currentUser?.institutionType === "professional";
  const isSchoolForm = institutionType === "school";
  const isProfessionalForm = institutionType === "professional";
  const yearOptions = getYearOptions(institutionType);

  return (
    <div className="dashboard-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        onProfileClick={onProfile}
        activePage="settings"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Settings</h2>
            <p>Manage your student profile details, theme appearance, and account summary</p>
          </div>
          <span className="wp-badge">
            {isGuest ? "Guest Session" : `@${currentUser?.username || "student"}`}
          </span>
        </header>

        {/* Student Profile Details & Inline Editor */}
        <section className="wp-card" style={{ marginBottom: "20px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              marginBottom: "14px",
            }}
          >
            <div>
              <h3 style={{ margin: 0 }}>Student Profile Details</h3>
              <p style={{ margin: "4px 0 0" }}>
                {isGuest
                  ? "Sign up or log in to create and edit your verified student profile."
                  : "Shown automatically in your Campus / University section, Student Directory, and Chat."}
              </p>
            </div>
            {!isGuest && currentUser && (
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                {currentUser.profileCompleted && (
                  <span className="wp-badge">✓ Registered</span>
                )}
                {!isEditingProfile && (
                  <button
                    type="button"
                    className="wp-primary-btn"
                    onClick={() => {
                      syncFormFromUser(currentUser);
                      setProfileNotice(null);
                      setIsEditingProfile(true);
                    }}
                  >
                    {currentUser.profileCompleted ? "✎ Edit Profile" : "+ Complete Profile"}
                  </button>
                )}
              </div>
            )}
          </div>

          {profileNotice && (
            <div
              className={`wp-notice ${profileNotice.type}`}
              role="status"
              style={{ marginBottom: "14px" }}
            >
              {profileNotice.text}
            </div>
          )}

          {isGuest || !currentUser ? (
            <button type="button" className="wp-secondary-btn" onClick={onLogout}>
              Login / Sign Up →
            </button>
          ) : isEditingProfile ? (
            <form onSubmit={handleSaveProfile}>
              <div style={{ marginBottom: "16px" }}>
                <span className="wp-label" style={{ display: "block", marginBottom: "8px" }}>
                  Institution Type
                </span>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={`wp-chip ${institutionType === "college" ? "active" : ""}`}
                    onClick={() => handleTypeChange("college")}
                  >
                    🎓 College / University
                  </button>
                  <button
                    type="button"
                    className={`wp-chip ${isSchoolForm ? "active" : ""}`}
                    onClick={() => handleTypeChange("school")}
                  >
                    🏫 School
                  </button>
                  <button
                    type="button"
                    className={`wp-chip ${isProfessionalForm ? "active" : ""}`}
                    onClick={() => handleTypeChange("professional")}
                  >
                    💼 Working Professional
                  </button>
                </div>
              </div>

              <div className="wp-form-grid">
                <div>
                  <label className="wp-label" htmlFor="st-fullname">
                    Full Name *
                  </label>
                  <input
                    id="st-fullname"
                    className="wp-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="wp-label" htmlFor="st-campus">
                    {isProfessionalForm
                      ? "Company / Organization *"
                      : isSchoolForm
                        ? "School Name *"
                        : "College / University Name *"}
                  </label>
                  <input
                    id="st-campus"
                    className="wp-input"
                    list={isProfessionalForm ? undefined : "st-campus-list"}
                    value={campusName}
                    onChange={(e) => setCampusName(e.target.value)}
                    placeholder={
                      isProfessionalForm
                        ? "e.g. TCS, Infosys, Freelancer"
                        : isSchoolForm
                          ? "e.g. Delhi Public School"
                          : "e.g. Acropolis Institute"
                    }
                    required
                  />
                  {!isProfessionalForm && (
                    <datalist id="st-campus-list">
                      {campuses.map((c) => (
                        <option key={c.id} value={c.name} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label className="wp-label" htmlFor="st-city">
                    City *
                  </label>
                  <input
                    id="st-city"
                    className="wp-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Indore"
                    required
                  />
                </div>

                <div>
                  <label className="wp-label" htmlFor="st-state">
                    State *
                  </label>
                  <input
                    id="st-state"
                    className="wp-input"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Madhya Pradesh"
                    required
                  />
                </div>

                <div>
                  <label className="wp-label" htmlFor="st-course">
                    {isProfessionalForm
                      ? "Job Role / Field *"
                      : isSchoolForm
                        ? "Stream / Section *"
                        : "Course / Branch *"}
                  </label>
                  <input
                    id="st-course"
                    className="wp-input"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder={
                      isProfessionalForm
                        ? "e.g. Software Engineer, Data Analyst"
                        : isSchoolForm
                          ? "e.g. Science (PCM)"
                          : "e.g. Computer Science"
                    }
                    required
                  />
                </div>

                <div>
                  <label className="wp-label" htmlFor="st-year">
                    {isProfessionalForm
                      ? "Experience *"
                      : isSchoolForm
                        ? "Class *"
                        : "Academic Year *"}
                  </label>
                  <select
                    id="st-year"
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

              <div style={{ marginTop: "12px" }}>
                <label className="wp-label" htmlFor="st-skills">
                  Skills / Interests (comma separated)
                </label>
                <input
                  id="st-skills"
                  className="wp-input"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="e.g. Python, React, Robotics"
                />
              </div>

              <div style={{ marginTop: "12px", marginBottom: "16px" }}>
                <label className="wp-label" htmlFor="st-bio">
                  About / Bio
                </label>
                <textarea
                  id="st-bio"
                  className="wp-textarea"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Short introduction about yourself..."
                  maxLength={500}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="submit"
                  className="wp-primary-btn"
                  disabled={savingProfile}
                >
                  {savingProfile ? "Saving..." : "Save Profile Changes"}
                </button>
                <button
                  type="button"
                  className="wp-secondary-btn"
                  onClick={() => {
                    syncFormFromUser(currentUser);
                    setIsEditingProfile(false);
                    setProfileNotice(null);
                  }}
                  disabled={savingProfile}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "12px",
              }}
            >
              <div className="wp-meta-row">
                <span>Full Name</span>
                <strong className="wp-meta-value">
                  {currentUser.full_name || currentUser.username}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>Profile Type</span>
                <strong className="wp-meta-value">
                  {currentUser.institutionType
                    ? isProfessionalUser
                      ? "Working Professional"
                      : isSchoolUser
                        ? "School"
                        : "College / University"
                    : "Not set"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>
                  {isProfessionalUser
                    ? "Company / Organization"
                    : isSchoolUser
                      ? "School Name"
                      : "College / Campus"}
                </span>
                <strong className="wp-meta-value">
                  {currentUser.college || "Not set"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>City &amp; State</span>
                <strong className="wp-meta-value">
                  {[currentUser.city, currentUser.state].filter(Boolean).join(", ") || "Not set"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>
                  {isProfessionalUser
                    ? "Job Role / Field"
                    : isSchoolUser
                      ? "Stream / Section"
                      : "Course / Branch"}
                </span>
                <strong className="wp-meta-value">
                  {currentUser.department || "Not set"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>
                  {isProfessionalUser
                    ? "Experience"
                    : isSchoolUser
                      ? "Class"
                      : "Year"}
                </span>
                <strong className="wp-meta-value">
                  {currentUser.year || "Not set"}
                </strong>
              </div>
              <div className="wp-meta-row" style={{ gridColumn: "1 / -1" }}>
                <span>Skills / Interests</span>
                <strong className="wp-meta-value">
                  {currentUser.skills?.length ? currentUser.skills.join(", ") : "Student"}
                </strong>
              </div>
              <div className="wp-meta-row" style={{ gridColumn: "1 / -1" }}>
                <span>About / Bio</span>
                <strong className="wp-meta-value">
                  {currentUser.bio || "Not added yet"}
                </strong>
              </div>
            </div>
          )}
        </section>

        <div className="wp-two-col">
          <section className="wp-card">
            <div className="wp-theme-header">
              <div>
                <h3>Appearance &amp; Theme</h3>
                <p>
                  Switch between Light and Dark theme across the entire Campus Hub
                  platform. Your choice is saved automatically.
                </p>
              </div>
              <span className="wp-badge">
                {isDark ? "🌙 Dark Active" : "☀️ Light Active"}
              </span>
            </div>

            <div className="wp-theme-options" role="radiogroup" aria-label="Theme selection">
              <button
                type="button"
                role="radio"
                aria-checked={!isDark}
                className={`wp-theme-option ${!isDark ? "active" : ""}`}
                onClick={() => onThemeChange("light")}
              >
                <span className="wp-theme-icon" aria-hidden="true">☀️</span>
                <div>
                  <strong>Light Theme</strong>
                  <small>Bright lavender workspace for daytime reading</small>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={isDark}
                className={`wp-theme-option ${isDark ? "active" : ""}`}
                onClick={() => onThemeChange("dark")}
              >
                <span className="wp-theme-icon" aria-hidden="true">🌙</span>
                <div>
                  <strong>Dark Theme</strong>
                  <small>Low-glare deep slate surface for comfortable night study</small>
                </div>
              </button>
            </div>

            <div className="wp-theme-footer">
              <div>
                <strong className="wp-meta-value">Student Directory</strong>
                <p style={{ margin: "4px 0 0" }}>
                  Browse all registered students and campus profiles across colleges and schools.
                </p>
              </div>
              <button type="button" className="wp-secondary-btn" onClick={onProfile}>
                Open Directory →
              </button>
            </div>
          </section>

          <section className="wp-card">
            <h3>Account &amp; Activity Info</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              <div className="wp-meta-row">
                <span>Username</span>
                <strong className="wp-meta-value">
                  {isGuest ? "Guest User" : `@${currentUser?.username || "student"}`}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>Email</span>
                <strong className="wp-meta-value">
                  {currentUser?.email || "Guest mode"}
                </strong>
              </div>
              <div className="wp-meta-row">
                <span>Account Role</span>
                <strong className="wp-meta-value">{accountRoleText}</strong>
              </div>
              {!isGuest && (
                <div className="wp-meta-row">
                  <span>Profile Status</span>
                  <strong
                    className="wp-meta-value"
                    style={{
                      color: currentUser?.profileCompleted
                        ? "var(--sc-success-text)"
                        : "var(--sc-accent-text)",
                    }}
                  >
                    {currentUser?.profileCompleted ? "✓ Completed" : "Incomplete"}
                  </strong>
                </div>
              )}
              <div className="wp-meta-row">
                <span>Member Since</span>
                <strong className="wp-meta-value">{formattedMemberSince}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Last Login</span>
                <strong className="wp-meta-value">{formattedLoginTime}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Communities Joined</span>
                <strong className="wp-meta-value">{connectedCommunitiesText}</strong>
              </div>
              <div className="wp-meta-row">
                <span>Messages / Shared Files</span>
                <strong className="wp-meta-value">
                  {messagesCountText} · {sharedFilesText}
                </strong>
              </div>
            </div>

            <div style={{ marginTop: "20px" }}>
              <button type="button" className="wp-secondary-btn" onClick={onLogout}>
                Sign Out / Switch Account
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default Settings;
