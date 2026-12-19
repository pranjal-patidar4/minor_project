import { useEffect, useMemo, useState, type FormEvent } from "react";
import AdminManagerBox from "../components/AdminManagerBox";
import FileAttachmentPicker from "../components/FileAttachmentPicker";
import Sidebar from "../components/Sidebar";
import {
  canManageTarget,
  createAnnouncement,
  createFile,
  fetchAnnouncementsPage,
  fetchFiles,
  fetchUniversitiesWithStudents,
  fetchUploadRequests,
  resolveApiUrl,
  submitUploadRequest,
  toggleJoinUniversity,
  uploadDeviceFile,
  type AnnouncementItem,
  type AuthUser,
  type Student,
  type StudyFile,
  type UniversityDetail,
  type UploadRequestItem,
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
  onEditMyProfile?: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
  onUserUpdated?: (user: AuthUser) => void;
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
  onEditMyProfile,
  currentUser,
  isGuest = false,
  onUserUpdated,
}: UniversitiesProps) {
  const [universities, setUniversities] = useState<UniversityDetail[]>([]);
  const [collegeAnnouncements, setCollegeAnnouncements] = useState<AnnouncementItem[]>([]);
  const [collegeFiles, setCollegeFiles] = useState<StudyFile[]>([]);
  const [joinRequests, setJoinRequests] = useState<UploadRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUniId, setSelectedUniId] = useState<number>(
    initialUniversityId ?? 1
  );
  const [selectedYear, setSelectedYear] = useState("All Years");
  const [selectedDepartment, setSelectedDepartment] = useState("All Departments");
  const [searchStudent, setSearchStudent] = useState("");

  const [activeForm, setActiveForm] = useState<
    "none" | "announcement" | "file" | "admins"
  >("none");

  const [annTitle, setAnnTitle] = useState("");
  const [annTag, setAnnTag] = useState("College Notice");
  const [fileTitle, setFileTitle] = useState("");
  const [fileSubject, setFileSubject] = useState("Computer Science");
  const [fileFormat, setFileFormat] = useState("PDF");
  const [fileSize, setFileSize] = useState("1.5 MB");
  const [fileUrl, setFileUrl] = useState("");
  const [fileDesc, setFileDesc] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);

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

    fetchAnnouncementsPage()
      .then((data) => {
        if (active) setCollegeAnnouncements(data.announcements);
      })
      .catch(() => undefined);

    fetchFiles()
      .then((list) => {
        if (active) setCollegeFiles(list);
      })
      .catch(() => undefined);

    if (!isGuest && currentUser) {
      fetchUploadRequests("join")
        .then((reqs) => {
          if (active) setJoinRequests(reqs);
        })
        .catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [initialUniversityId, currentUser, isGuest]);

  const selectedUniversity =
    universities.find((uni) => uni.id === selectedUniId) ?? universities[0];
  const isAdmin =
    !isGuest &&
    canManageTarget(currentUser, "college", selectedUniversity?.name);

  const isOtherHubSelected = Boolean(selectedUniversity?.isOtherHub);
  const isOtherSchoolHub =
    isOtherHubSelected && selectedUniversity?.type === "School";
  const isOtherProfessionalHub =
    isOtherHubSelected && selectedUniversity?.type === "Professionals";

  const displayGroups = useMemo(() => {
    if (!selectedUniversity) return [];
    const term = searchStudent.trim().toLowerCase();

    if (selectedUniversity.isOtherHub) {
      const campusMap = new Map<string, Student[]>();
      for (const st of selectedUniversity.students) {
        const campusLabel = (st.college || "").trim() || (
          isOtherProfessionalHub
            ? "Independent / Freelancer"
            : isOtherSchoolHub
              ? "Unnamed School"
              : "Unnamed College"
        );
        const list = campusMap.get(campusLabel) || [];
        list.push(st);
        campusMap.set(campusLabel, list);
      }

      return Array.from(campusMap.entries())
        .filter(
          ([campusName]) =>
            selectedDepartment === "All Departments" ||
            campusName === selectedDepartment
        )
        .map(([campusName, studentsInCampus]) => {
          const years: Record<string, number> = {};
          for (const st of studentsInCampus) {
            const yr = st.year || "Unspecified";
            years[yr] = (years[yr] || 0) + 1;
          }
          const matchingStudents = studentsInCampus.filter((student) => {
            const yearOk =
              selectedYear === "All Years" || student.year === selectedYear;
            const searchOk =
              !term ||
              student.name.toLowerCase().includes(term) ||
              (student.college || "").toLowerCase().includes(term) ||
              (student.department || "").toLowerCase().includes(term) ||
              (student.city || "").toLowerCase().includes(term) ||
              student.skills.some((skill) =>
                skill.toLowerCase().includes(term)
              );
            return yearOk && searchOk;
          });
          return {
            name: campusName,
            studentCount: studentsInCampus.length,
            years,
            filteredStudents: matchingStudents,
          };
        })
        .filter((group) => group.filteredStudents.length > 0 || !term);
    }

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
            (student.college || "").toLowerCase().includes(term) ||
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
  }, [selectedUniversity, selectedDepartment, selectedYear, searchStudent, isOtherSchoolHub, isOtherProfessionalHub]);

  const filterGroupOptions = useMemo(() => {
    if (!selectedUniversity) return [];
    if (selectedUniversity.isOtherHub) {
      return selectedUniversity.campusNames?.length
        ? selectedUniversity.campusNames
        : Array.from(
            new Set(
              selectedUniversity.students
                .map((s) => (s.college || "").trim())
                .filter(Boolean)
            )
          );
    }
    return selectedUniversity.departments.map((d) => d.name);
  }, [selectedUniversity]);

  const handleCollegeAnnouncement = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniversity) return;
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login first to post or request a college announcement." });
      return;
    }

    const trimmed = annTitle.trim();
    if (trimmed.length < 3) {
      setNotice({ type: "error", text: "Announcement message must be at least 3 characters." });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      if (isAdmin) {
        const created = await createAnnouncement({
          title: trimmed,
          tag: annTag.trim() || "College Notice",
          sourceType: "college",
          sourceName: selectedUniversity.name,
        });
        setCollegeAnnouncements((prev) => [created, ...prev]);
        window.dispatchEvent(new Event("notifications-updated"));
        setNotice({
          type: "success",
          text: `Announcement published for ${selectedUniversity.name}!`,
        });
      } else {
        await submitUploadRequest({
          requestType: "announcement",
          targetType: "college",
          targetName: selectedUniversity.name,
          title: trimmed,
          tag: annTag.trim() || "College Notice",
        });
        window.dispatchEvent(new Event("requests-updated"));
        window.dispatchEvent(new Event("notifications-updated"));
        setNotice({
          type: "info",
          text: `Announcement request sent to ${selectedUniversity.name} admins! Check Notifications for status.`,
        });
      }
      setAnnTitle("");
      setActiveForm("none");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not submit college announcement.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollegeFile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniversity) return;
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login first to upload or request a college file." });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      let resolvedUrl = fileUrl.trim();
      let resolvedType = fileFormat;
      let resolvedSize = fileSize.trim() || "1.0 MB";

      if (selectedFile) {
        const uploaded = await uploadDeviceFile(selectedFile);
        resolvedUrl = uploaded.url;
        resolvedType = fileFormat || uploaded.fileType;
        resolvedSize = uploaded.size;
      }

      if (isAdmin) {
        const created = await createFile({
          title: fileTitle.trim(),
          subject: fileSubject.trim() || "General",
          fileType: resolvedType,
          size: resolvedSize,
          description: fileDesc.trim(),
          url: resolvedUrl,
          sourceType: "college",
          sourceName: selectedUniversity.name,
        });
        setCollegeFiles((prev) => [created, ...prev]);
        setNotice({
          type: "success",
          text: `File published under ${selectedUniversity.name}!`,
        });
      } else {
        await submitUploadRequest({
          requestType: "file",
          targetType: "college",
          targetName: selectedUniversity.name,
          title: fileTitle.trim(),
          subject: fileSubject.trim() || "General",
          fileType: resolvedType,
          size: resolvedSize,
          description: fileDesc.trim(),
          url: resolvedUrl,
        });
        window.dispatchEvent(new Event("requests-updated"));
        setNotice({
          type: "info",
          text: `File upload request sent to ${selectedUniversity.name} admins! Check Notifications for status.`,
        });
      }
      setFileTitle("");
      setFileUrl("");
      setFileDesc("");
      setSelectedFile(null);
      setActiveForm("none");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not submit college file.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const hasPendingJoinHere =
    !isGuest &&
    currentUser &&
    selectedUniversity &&
    joinRequests.some(
      (r) =>
        r.status === "pending" &&
        r.targetType === "college" &&
        r.targetName === selectedUniversity.name &&
        r.requestedByEmail === currentUser.email
    );

  const handleJoinCollege = async () => {
    if (!selectedUniversity) return;
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login first to join a college." });
      return;
    }

    setNotice(null);
    try {
      if (selectedUniversity.isJoined || isAdmin) {
        const res = await toggleJoinUniversity(selectedUniversity.id);
        setUniversities((prev) =>
          prev.map((u) =>
            u.id === res.id
              ? { ...u, isJoined: res.isJoined, memberCount: res.memberCount }
              : u
          )
        );
        setNotice({
          type: "success",
          text: res.isJoined
            ? `Joined ${selectedUniversity.name}!`
            : `Left ${selectedUniversity.name}.`,
        });
      } else if (hasPendingJoinHere) {
        setNotice({
          type: "info",
          text: `Your join request for ${selectedUniversity.name} is already pending admin approval.`,
        });
      } else {
        const created = await submitUploadRequest({
          requestType: "join",
          targetType: "college",
          targetName: selectedUniversity.name,
          title: `Join request for ${selectedUniversity.name}`,
        });
        setJoinRequests((prev) => [created, ...prev]);
        window.dispatchEvent(new Event("requests-updated"));
        setNotice({
          type: "info",
          text: `Join request sent to ${selectedUniversity.name} admins! Check Notifications for status.`,
        });
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not process college join.",
      });
    }
  };

  const visibleCollegeAnnouncements = selectedUniversity
    ? collegeAnnouncements.filter((a) => a.sourceName === selectedUniversity.name)
    : [];
  const visibleCollegeFiles = selectedUniversity
    ? collegeFiles.filter((f) => f.sourceName === selectedUniversity.name)
    : [];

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
          <div className="wp-header-actions" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className="wp-secondary-btn"
              onClick={onBackToCampus}
            >
              ← Back to Campus Explorer
            </button>
            {selectedUniversity && (
              <>
                {!selectedUniversity.isOtherHub && (
                  <>
                    <button
                      type="button"
                      className="wp-secondary-btn"
                      onClick={() => {
                        if (isGuest || !currentUser) {
                          setNotice({ type: "error", text: "Please login first to upload or request an announcement." });
                          return;
                        }
                        setActiveForm((prev) => (prev === "announcement" ? "none" : "announcement"));
                      }}
                    >
                      {activeForm === "announcement"
                        ? "Close"
                        : isAdmin
                          ? "📢 Upload Announcement"
                          : "📢 Request Announcement"}
                    </button>
                    <button
                      type="button"
                      className="wp-secondary-btn"
                      onClick={() => {
                        if (isGuest || !currentUser) {
                          setNotice({ type: "error", text: "Please login first to upload or request a file." });
                          return;
                        }
                        setActiveForm((prev) => (prev === "file" ? "none" : "file"));
                      }}
                    >
                      {activeForm === "file"
                        ? "Close"
                        : isAdmin
                          ? "📁 Upload File"
                          : "📁 Request File Upload"}
                    </button>
                    <button
                      type="button"
                      className="wp-secondary-btn"
                      onClick={handleJoinCollege}
                    >
                      {selectedUniversity.isJoined
                        ? "✓ Joined College"
                        : hasPendingJoinHere
                          ? "⏳ Join Requested"
                          : isAdmin
                            ? "＋ Join College"
                            : "＋ Request to Join"}
                    </button>
                    <button
                      type="button"
                      className="wp-secondary-btn"
                      onClick={() =>
                        setActiveForm((prev) => (prev === "admins" ? "none" : "admins"))
                      }
                    >
                      {activeForm === "admins" ? "Close Admins" : "👑 College Admins"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="wp-primary-btn"
                  onClick={() => {
                    if (isGuest || !currentUser) {
                      setNotice({
                        type: "error",
                        text: "Please sign up or log in first to create your verified student profile.",
                      });
                      return;
                    }
                    onEditMyProfile?.();
                  }}
                >
                  {currentUser?.profileCompleted
                    ? "✎ Edit My Profile"
                    : "+ Complete My Profile"}
                </button>
              </>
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
                {uni.isOtherHub && uni.campusNames && uni.campusNames.length > 0 && (
                  <p
                    style={{
                      margin: "0 0 10px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--sc-accent-text)",
                    }}
                  >
                    {uni.type === "Professionals"
                      ? "💼"
                      : uni.type === "School"
                        ? "🏫"
                        : "🎓"}{" "}
                    {uni.campusNames.slice(0, 3).join(", ")}
                    {uni.campusNames.length > 3
                      ? ` +${uni.campusNames.length - 3} more`
                      : ""}
                  </p>
                )}
                <div className="wp-meta-row">
                  <span>
                    {uni.isOtherHub
                      ? `${uni.campusNames?.length ?? 0} ${
                          uni.type === "Professionals"
                            ? "Companies"
                            : uni.type === "School"
                              ? "Schools"
                              : "Colleges"
                        }`
                      : `${uni.totalBranches} Branches`}
                  </span>
                  <span>
                    {uni.years.length}{" "}
                    {uni.type === "Professionals" ? "Levels" : "Years"}
                  </span>
                  <strong style={{ color: "var(--sc-accent-text)" }}>
                    {uni.registeredStudentCount ?? uni.studentCount ?? 0} Registered
                  </strong>
                </div>
              </article>
            );
          })}
        </div>

        {notice && (
          <div className={`wp-notice ${notice.type}`}>{notice.text}</div>
        )}

        {activeForm === "admins" && selectedUniversity && (
          <AdminManagerBox
            targetType="college"
            targetName={selectedUniversity.name}
            currentUser={currentUser}
            isGuest={isGuest}
            onUserUpdated={onUserUpdated}
          />
        )}

        {activeForm === "announcement" && selectedUniversity && (
          <form className="wp-form-card" onSubmit={handleCollegeAnnouncement}>
            <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
              {isAdmin
                ? `Publish Announcement for ${selectedUniversity.name}`
                : `Request Announcement for ${selectedUniversity.name}`}
            </h3>
            <div className="wp-form-grid">
              <div>
                <label className="wp-label" htmlFor="col-ann-title">Announcement Message ({annTitle.length}/1000)</label>
                <input
                  id="col-ann-title"
                  className="wp-input"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  minLength={3}
                  maxLength={1000}
                  placeholder={`Official notice for ${selectedUniversity.short}...`}
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="col-ann-tag">Category Tag</label>
                <input
                  id="col-ann-tag"
                  className="wp-input"
                  value={annTag}
                  onChange={(e) => setAnnTag(e.target.value)}
                  maxLength={40}
                  placeholder="e.g. Exam, Event, Notice"
                  required
                />
              </div>
            </div>
            <button type="submit" className="wp-primary-btn" disabled={submitting}>
              {submitting
                ? "Submitting..."
                : isAdmin
                  ? "Publish Announcement"
                  : "Send Announcement Request to College Admin"}
            </button>
          </form>
        )}

        {activeForm === "file" && selectedUniversity && (
          <form className="wp-form-card" onSubmit={handleCollegeFile}>
            <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
              {isAdmin
                ? `Upload File for ${selectedUniversity.name}`
                : `Request File Upload for ${selectedUniversity.name}`}
            </h3>
            <div className="wp-form-grid">
              <div>
                <label className="wp-label" htmlFor="col-file-title">File Title</label>
                <input
                  id="col-file-title"
                  className="wp-input"
                  value={fileTitle}
                  onChange={(e) => setFileTitle(e.target.value)}
                  placeholder="e.g. Semester Timetable or Syllabus PDF"
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="col-file-subject">Subject / Department</label>
                <input
                  id="col-file-subject"
                  className="wp-input"
                  value={fileSubject}
                  onChange={(e) => setFileSubject(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="col-file-format">Format</label>
                <select
                  id="col-file-format"
                  className="wp-select"
                  value={fileFormat}
                  onChange={(e) => setFileFormat(e.target.value)}
                >
                  <option value="PDF">PDF</option>
                  <option value="DOCX">DOCX</option>
                  <option value="PPT">PPT</option>
                  <option value="IMAGE">IMAGE</option>
                  <option value="TXT">TXT</option>
                  <option value="CSV">CSV</option>
                  <option value="ZIP">ZIP</option>
                  <option value="LINK">LINK</option>
                  <option value="FILE">FILE</option>
                </select>
              </div>
              <div>
                <label className="wp-label" htmlFor="col-file-size">Size</label>
                <input
                  id="col-file-size"
                  className="wp-input"
                  value={fileSize}
                  onChange={(e) => setFileSize(e.target.value)}
                />
              </div>
            </div>
            <FileAttachmentPicker
              selectedFile={selectedFile}
              onSelectFile={setSelectedFile}
              onAutoFill={(meta) => {
                if (!fileTitle.trim()) setFileTitle(meta.title);
                setFileFormat(meta.fileType);
                setFileSize(meta.size);
              }}
            />
            <div style={{ marginBottom: "12px" }}>
              <label className="wp-label" htmlFor="col-file-url">Resource Link (optional if file attached)</label>
              <input
                id="col-file-url"
                className="wp-input"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div style={{ marginBottom: "14px" }}>
              <label className="wp-label" htmlFor="col-file-desc">Description</label>
              <textarea
                id="col-file-desc"
                className="wp-textarea"
                rows={2}
                value={fileDesc}
                onChange={(e) => setFileDesc(e.target.value)}
                placeholder="Brief details about this college file..."
              />
            </div>
            <button type="submit" className="wp-primary-btn" disabled={submitting}>
              {submitting
                ? "Submitting..."
                : isAdmin
                  ? "Publish File"
                  : "Send File Request to College Admin"}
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
                    {selectedUniversity.years.length} Classes / Years
                  </span>
                  <span
                    className="wp-badge"
                    style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                  >
                    {selectedUniversity.registeredStudentCount ?? selectedUniversity.studentCount ?? 0} Registered Student
                    {(selectedUniversity.registeredStudentCount ?? selectedUniversity.studentCount ?? 0) === 1
                      ? ""
                      : "s"}
                  </span>
                </div>
              </section>

              {/* College Announcements & Files */}
              <div className="wp-two-col" style={{ marginBottom: "22px" }}>
                <section className="wp-card">
                  <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                    <h3 style={{ margin: 0 }}>🏫 College Announcements</h3>
                    <span className="wp-badge">{visibleCollegeAnnouncements.length}</span>
                  </div>
                  {visibleCollegeAnnouncements.length === 0 ? (
                    <p style={{ margin: 0 }}>
                      No announcements for {selectedUniversity.name} yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {visibleCollegeAnnouncements.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            padding: "12px",
                            borderRadius: "10px",
                            background: "var(--sc-surface-alt)",
                            border: "1px solid var(--sc-border)",
                          }}
                        >
                          <div className="wp-meta-row" style={{ marginBottom: "4px" }}>
                            <span className="wp-badge">{item.tag}</span>
                            <span>{item.time}</span>
                          </div>
                          <strong style={{ color: "var(--sc-text)", fontSize: "14px", display: "block" }}>
                            {item.title}
                          </strong>
                          {item.author && (
                            <small style={{ color: "var(--sc-text-soft)", display: "block", marginTop: "4px" }}>
                              Published by {item.author}
                            </small>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="wp-card">
                  <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                    <h3 style={{ margin: 0 }}>📁 College Files &amp; Notes</h3>
                    <span className="wp-badge">{visibleCollegeFiles.length}</span>
                  </div>
                  {visibleCollegeFiles.length === 0 ? (
                    <p style={{ margin: 0 }}>
                      No files uploaded for {selectedUniversity.name} yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {visibleCollegeFiles.map((file) => (
                        <div
                          key={file.id}
                          style={{
                            padding: "12px",
                            borderRadius: "10px",
                            background: "var(--sc-surface-alt)",
                            border: "1px solid var(--sc-border)",
                          }}
                        >
                          <div className="wp-meta-row" style={{ marginBottom: "4px" }}>
                            <span className="wp-badge">{file.fileType}</span>
                            <span>{file.size} · {file.uploadedAt}</span>
                          </div>
                          <strong style={{ color: "var(--sc-text)", fontSize: "14px", display: "block" }}>
                            {file.title}
                          </strong>
                          <small style={{ color: "var(--sc-text-soft)", display: "block", marginBottom: file.url ? "8px" : 0 }}>
                            {file.subject} · By {file.author}
                          </small>
                          {file.url && (
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                              <a
                                href={resolveApiUrl(file.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="wp-secondary-btn"
                                style={{ textDecoration: "none", fontSize: "12px" }}
                              >
                                Open →
                              </a>
                              <a
                                href={resolveApiUrl(file.url, true)}
                                download={file.title}
                                className="wp-secondary-btn"
                                style={{ textDecoration: "none", fontSize: "12px" }}
                              >
                                ↓ Download
                              </a>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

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
                    placeholder={
                      isOtherProfessionalHub
                        ? "Search professional, company, role, or skill..."
                        : isOtherSchoolHub
                          ? "Search student, school name, or skill..."
                          : isOtherHubSelected
                            ? "Search student, college name, or skill..."
                            : "Search student name or skill in this university..."
                    }
                  />
                </div>

                <select
                  className="wp-select"
                  style={{ width: "auto", minWidth: "180px" }}
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                >
                  <option value="All Departments">
                    {isOtherProfessionalHub
                      ? "All Companies"
                      : isOtherSchoolHub
                        ? "All Schools"
                        : isOtherHubSelected
                          ? "All Colleges"
                          : "All Departments"}
                  </option>
                  {filterGroupOptions.map((groupName) => (
                    <option key={groupName} value={groupName}>
                      {groupName}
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

              {/* Departments / Schools / Colleges & Students List */}
              <div className="wp-grid">
                {displayGroups.length === 0 && isOtherHubSelected ? (
                  <article className="wp-card">
                    <h3>
                      {isOtherProfessionalHub
                        ? "No professionals listed yet"
                        : isOtherSchoolHub
                          ? "No schools listed yet"
                          : "No colleges listed yet"}
                    </h3>
                    <p style={{ marginBottom: 0 }}>
                      {isOtherProfessionalHub
                        ? "When a working professional completes their profile, their company, job role, and experience appear here automatically."
                        : isOtherSchoolHub
                          ? "When a school student completes their profile with a school not yet officially approved, their school name and profile appear here automatically."
                          : "When a college student completes their profile with a college not yet officially approved, their college name and profile appear here automatically."}
                    </p>
                  </article>
                ) : null}
                {displayGroups.map((dept) => (
                  <article className="wp-card" key={dept.name}>
                    <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                      <span className="wp-badge">
                        {isOtherProfessionalHub
                          ? "💼 Company / Org"
                          : isOtherSchoolHub
                            ? "🏫 School"
                            : isOtherHubSelected
                              ? "🎓 College / University"
                              : "Branch / Dept"}
                      </span>
                      <span>
                        {dept.filteredStudents.length}{" "}
                        {isOtherProfessionalHub ? "member" : "student"}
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
                                {student.isRegistered && (
                                  <span
                                    title="Registered Student Account"
                                    style={{
                                      marginLeft: "6px",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      color: "var(--sc-accent-text)",
                                    }}
                                  >
                                    ✓
                                  </span>
                                )}
                              </strong>
                              <small style={{ color: "var(--sc-text-muted)", fontSize: "12px" }}>
                                {isOtherHubSelected && student.department
                                  ? `${student.department} · `
                                  : ""}
                                {student.year}
                                {student.city ? ` · ${student.city}` : ""}
                                {" · "}
                                {student.skills.slice(0, 3).join(", ")}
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
