import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import FileAttachmentPicker from "../components/FileAttachmentPicker";
import {
  canManageTarget,
  createFile,
  deleteFile,
  fetchCampus,
  fetchCommunities,
  fetchFiles,
  fetchUploadRequests,
  resolveApiUrl,
  submitUploadRequest,
  uploadDeviceFile,
  type AuthUser,
  type StudyFile,
  type UploadRequestItem,
} from "../lib/api";
import "./Dashboard.css";
import "./WorkspacePages.css";

type FilesNotesProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
  onProfile: () => void;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
};

function FilesNotes({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
  onProfile,
  currentUser,
  isGuest = false,
}: FilesNotesProps) {
  const [files, setFiles] = useState<StudyFile[]>([]);
  const [myRequests, setMyRequests] = useState<UploadRequestItem[]>([]);
  const [collegeNames, setCollegeNames] = useState<string[]>(["Acropolis Institute"]);
  const [communityNames, setCommunityNames] = useState<string[]>(["Coding & Development"]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeSubject, setActiveSubject] = useState("All");
  const [showForm, setShowForm] = useState(false);

  const [targetType, setTargetType] = useState<"college" | "community">("college");
  const [targetName, setTargetName] = useState("Acropolis Institute");
  const canPublishForTarget =
    !isGuest && canManageTarget(currentUser, targetType, targetName);
  const isAdmin = canPublishForTarget;
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Computer Science");
  const [fileType, setFileType] = useState("PDF");
  const [size, setSize] = useState("1.5 MB");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);

  useEffect(() => {
    let active = true;

    fetchFiles()
      .then((list) => {
        if (active) setFiles(list);
      })
      .catch(() => {
        if (active) setFiles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetchCampus()
      .then((campus) => {
        if (!active) return;
        const names = campus.universities.map((u) => u.name).filter(Boolean);
        if (names.length > 0) {
          setCollegeNames(names);
          setTargetName((prev) => (prev ? prev : names[0]));
        }
      })
      .catch(() => undefined);

    fetchCommunities()
      .then((comms) => {
        if (!active) return;
        const names = comms.map((c) => c.name).filter(Boolean);
        if (names.length > 0) {
          setCommunityNames(names);
        }
      })
      .catch(() => undefined);

    if (!isGuest && currentUser) {
      fetchUploadRequests("file")
        .then((reqs) => {
          if (active) setMyRequests(reqs);
        })
        .catch(() => {
          if (active) setMyRequests([]);
        });
    }

    return () => {
      active = false;
    };
  }, [currentUser, isGuest]);

  const targetOptions = targetType === "college" ? collegeNames : communityNames;

  const handleTargetTypeChange = (nextType: "college" | "community") => {
    setTargetType(nextType);
    const list = nextType === "college" ? collegeNames : communityNames;
    setTargetName(list[0] || "");
  };

  const subjects = useMemo(() => {
    const set = new Set(files.map((file) => file.subject));
    return ["All", ...Array.from(set)];
  }, [files]);

  const filteredFiles = useMemo(() => {
    return files.filter((file) => {
      const matchesSubject =
        activeSubject === "All" || file.subject === activeSubject;
      const term = search.trim().toLowerCase();
      const matchesSearch =
        !term ||
        file.title.toLowerCase().includes(term) ||
        file.subject.toLowerCase().includes(term) ||
        file.author.toLowerCase().includes(term) ||
        (file.sourceName || "").toLowerCase().includes(term) ||
        file.description.toLowerCase().includes(term);
      return matchesSubject && matchesSearch;
    });
  }, [files, activeSubject, search]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login first to submit or upload study files." });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      let resolvedUrl = url.trim();
      let resolvedType = fileType;
      let resolvedSize = size.trim() || "1.0 MB";

      if (selectedFile) {
        const uploaded = await uploadDeviceFile(selectedFile);
        resolvedUrl = uploaded.url;
        resolvedType = fileType || uploaded.fileType;
        resolvedSize = uploaded.size;
      }

      if (isAdmin) {
        const created = await createFile({
          title: title.trim(),
          subject: subject.trim(),
          fileType: resolvedType,
          size: resolvedSize,
          description: description.trim(),
          url: resolvedUrl,
          sourceType: targetType,
          sourceName: targetName.trim(),
        });
        setFiles((prev) => [created, ...prev]);
        setNotice({
          type: "success",
          text: `Study note published under ${targetName}!`,
        });
      } else {
        const createdReq = await submitUploadRequest({
          requestType: "file",
          targetType,
          targetName: targetName.trim(),
          title: title.trim(),
          subject: subject.trim(),
          fileType: resolvedType,
          size: resolvedSize,
          description: description.trim(),
          url: resolvedUrl,
        });
        setMyRequests((prev) => [createdReq, ...prev]);
        window.dispatchEvent(new Event("requests-updated"));
        setNotice({
          type: "info",
          text: `Upload request sent to ${targetName} (${targetType} admin). It will appear in the library once approved.`,
        });
      }
      setTitle("");
      setDescription("");
      setUrl("");
      setSelectedFile(null);
      setShowForm(false);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not process file submission.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFile = async (fileId: number) => {
    try {
      await deleteFile(fileId);
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      setNotice({ type: "success", text: "File removed from library." });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete file.",
      });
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
        activePage="files"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Files / Notes</h2>
            <p>
              Only verified Colleges &amp; Communities publish directly — students can send
              upload requests to admins
            </p>
          </div>

          <div className="wp-header-actions">
            <button
              type="button"
              className="wp-primary-btn"
              onClick={() => {
                if (isGuest || !currentUser) {
                  setNotice({
                    type: "error",
                    text: "Please login to upload or request a file upload.",
                  });
                  return;
                }
                setShowForm((prev) => !prev);
              }}
            >
              {showForm
                ? "Close Form"
                : isAdmin
                  ? "+ Upload College / Community Note"
                  : "+ Request File Upload"}
            </button>
          </div>
        </header>

        <section className="wp-banner">
          <div>
            <span className="wp-banner-tag">VERIFIED STUDY REPOSITORY</span>
            <h1>College &amp; Community Notes</h1>
            <p>
              Official study resources published by Colleges and Communities. Students can
              submit notes for College/Community admin approval.
            </p>
          </div>
          <div className="wp-badge" style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}>
            {files.length} Approved Files
          </div>
        </section>

        {notice && (
          <div className={`wp-notice ${notice.type}`}>{notice.text}</div>
        )}

        {showForm && (
          <form className="wp-form-card" onSubmit={handleSubmit}>
            <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>
              {isAdmin
                ? "Publish Official College / Community File"
                : "Request File Upload Approval"}
            </h3>
            <div className="wp-form-grid">
              <div>
                <label className="wp-label" htmlFor="file-target-type">
                  {isAdmin ? "Publish As" : "Send Request To"}
                </label>
                <select
                  id="file-target-type"
                  className="wp-select"
                  value={targetType}
                  onChange={(e) =>
                    handleTargetTypeChange(e.target.value as "college" | "community")
                  }
                >
                  <option value="college">College Admin</option>
                  <option value="community">Community Admin</option>
                </select>
              </div>
              <div>
                <label className="wp-label" htmlFor="file-target-name">
                  {targetType === "college" ? "Select College" : "Select Community"}
                </label>
                <select
                  id="file-target-name"
                  className="wp-select"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                  required
                >
                  {targetOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="wp-label" htmlFor="file-title">Title</label>
                <input
                  id="file-title"
                  className="wp-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. DBMS Unit 1-5 Notes"
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="file-subject">Subject</label>
                <input
                  id="file-subject"
                  className="wp-input"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Computer Science"
                  required
                />
              </div>
              <div>
                <label className="wp-label" htmlFor="file-type">Format</label>
                <select
                  id="file-type"
                  className="wp-select"
                  value={fileType}
                  onChange={(e) => setFileType(e.target.value)}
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
                <label className="wp-label" htmlFor="file-size">Size</label>
                <input
                  id="file-size"
                  className="wp-input"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. 2.1 MB"
                />
              </div>
            </div>

            <FileAttachmentPicker
              selectedFile={selectedFile}
              onSelectFile={setSelectedFile}
              onAutoFill={(meta) => {
                if (!title.trim()) setTitle(meta.title);
                setFileType(meta.fileType);
                setSize(meta.size);
              }}
            />

            <div style={{ marginBottom: "12px" }}>
              <label className="wp-label" htmlFor="file-url">Resource Link (optional if file attached)</label>
              <input
                id="file-url"
                className="wp-input"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label className="wp-label" htmlFor="file-desc">Description</label>
              <textarea
                id="file-desc"
                className="wp-textarea"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what these notes cover..."
              />
            </div>

            <button type="submit" className="wp-primary-btn" disabled={submitting}>
              {submitting
                ? "Submitting..."
                : isAdmin
                  ? "Publish to Library"
                  : "Send Upload Request to Admin"}
            </button>
          </form>
        )}

        <div className="wp-toolbar">
          <div className="wp-search">
            <span>⌕</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, subjects, colleges, communities..."
            />
          </div>

          <div className="wp-chips">
            {subjects.map((item) => (
              <button
                type="button"
                key={item}
                className={`wp-chip ${activeSubject === item ? "active" : ""}`}
                onClick={() => setActiveSubject(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="wp-card">
            <h3>Loading verified files...</h3>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="wp-card">
            <h3>No approved files yet</h3>
            <p>
              {isAdmin
                ? "Use '+ Upload College / Community Note' above to publish verified notes."
                : "Approved notes from Colleges and Communities will appear here. You can submit a file request to an admin."}
            </p>
          </div>
        ) : (
          <div className="wp-grid">
            {filteredFiles.map((file) => (
              <article className="wp-card" key={file.id}>
                <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                  <span className="wp-badge">{file.fileType}</span>
                  {file.sourceName && (
                    <span className="wp-badge">
                      {file.sourceType === "community" ? "👥" : "🏫"} {file.sourceName}
                    </span>
                  )}
                  <span>{file.size}</span>
                </div>
                <h3>{file.title}</h3>
                <p>{file.description}</p>
                <div className="wp-meta-row" style={{ marginBottom: "14px" }}>
                  <span>Subject: {file.subject}</span>
                  <span>{file.uploadedAt}</span>
                </div>
                <div className="wp-meta-row">
                  <span>By {file.author}</span>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    {file.url ? (
                      <>
                        <a
                          href={resolveApiUrl(file.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="wp-secondary-btn"
                          style={{ textDecoration: "none" }}
                        >
                          Open →
                        </a>
                        <a
                          href={resolveApiUrl(file.url, true)}
                          download={file.title}
                          className="wp-secondary-btn"
                          style={{ textDecoration: "none" }}
                        >
                          ↓ Download
                        </a>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        onClick={() =>
                          alert(`${file.title} (${file.fileType}, ${file.size})`)
                        }
                      >
                        Details
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        className="wp-secondary-btn"
                        onClick={() => handleDeleteFile(file.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {!isGuest && currentUser && myRequests.length > 0 && (
          <section className="wp-card" style={{ marginTop: "24px" }}>
            <h3>{isAdmin ? "Recent File Requests" : "My File Upload Requests"}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
              {myRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--sc-surface-alt)",
                    border: "1px solid var(--sc-border)",
                  }}
                >
                  <div className="wp-meta-row" style={{ marginBottom: "4px" }}>
                    <span className="wp-badge">
                      {req.targetType === "community" ? "👥" : "🏫"} {req.targetName}
                    </span>
                    <span className="wp-badge">{req.status.toUpperCase()}</span>
                  </div>
                  <strong style={{ color: "var(--sc-text)" }}>{req.title}</strong>
                  <p style={{ margin: "4px 0 0", fontSize: "12px" }}>
                    {req.subject} · {req.fileType} · Requested {req.createdAt}
                    {req.reviewNote ? ` · Note: ${req.reviewNote}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default FilesNotes;
