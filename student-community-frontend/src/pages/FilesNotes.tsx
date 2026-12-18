import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import { createFile, fetchFiles, type AuthUser, type StudyFile } from "../lib/api";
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
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeSubject, setActiveSubject] = useState("All");
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Computer Science");
  const [fileType, setFileType] = useState("PDF");
  const [size, setSize] = useState("1.5 MB");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    fetchFiles()
      .then(setFiles)
      .catch(() => setFiles([]))
      .finally(() => setLoading(false));
  }, []);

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
        file.description.toLowerCase().includes(term);
      return matchesSubject && matchesSearch;
    });
  }, [files, activeSubject, search]);

  const handleUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isGuest || !currentUser) {
      setNotice({ type: "error", text: "Please login first to share study files." });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      const created = await createFile({
        title: title.trim(),
        subject: subject.trim(),
        fileType,
        size: size.trim() || "1.0 MB",
        description: description.trim(),
        url: url.trim(),
      });
      setFiles((prev) => [created, ...prev]);
      setTitle("");
      setDescription("");
      setUrl("");
      setShowForm(false);
      setNotice({ type: "success", text: "Study note saved to MongoDB!" });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not share file.",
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
        activePage="files"
      />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>Files / Notes</h2>
            <p>Browse and share campus study material stored in MongoDB</p>
          </div>

          <div className="wp-header-actions">
            <button
              type="button"
              className="wp-primary-btn"
              onClick={() => {
                if (isGuest || !currentUser) {
                  setNotice({
                    type: "error",
                    text: "Please login to upload or share study notes.",
                  });
                  return;
                }
                setShowForm((prev) => !prev);
              }}
            >
              {showForm ? "Close Form" : "+ Share Notes"}
            </button>
          </div>
        </header>

        <section className="wp-banner">
          <div>
            <span className="wp-banner-tag">STUDY REPOSITORY</span>
            <h1>Shared Notes & Resources</h1>
            <p>
              Access lecture PDFs, roadmaps, and placement sheets contributed by
              your student community.
            </p>
          </div>
          <div className="wp-badge" style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}>
            {files.length} Files Available
          </div>
        </section>

        {notice && (
          <div className={`wp-notice ${notice.type}`}>{notice.text}</div>
        )}

        {showForm && (
          <form className="wp-form-card" onSubmit={handleUpload}>
            <h3 style={{ marginTop: 0, color: "var(--sc-text)" }}>Share New File / Note</h3>
            <div className="wp-form-grid">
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
                  <option value="LINK">LINK</option>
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

            <div style={{ marginBottom: "12px" }}>
              <label className="wp-label" htmlFor="file-url">Resource Link (optional)</label>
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
              {submitting ? "Saving..." : "Save to Library"}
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
              placeholder="Search notes, subjects, authors..."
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
            <h3>Loading files from MongoDB...</h3>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="wp-card">
            <h3>No matching files found</h3>
            <p>Try clearing your search or share a new resource.</p>
          </div>
        ) : (
          <div className="wp-grid">
            {filteredFiles.map((file) => (
              <article className="wp-card" key={file.id}>
                <div className="wp-meta-row" style={{ marginBottom: "10px" }}>
                  <span className="wp-badge">{file.fileType}</span>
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
                  {file.url ? (
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="wp-secondary-btn"
                      style={{ textDecoration: "none" }}
                    >
                      Open Resource →
                    </a>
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
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default FilesNotes;
