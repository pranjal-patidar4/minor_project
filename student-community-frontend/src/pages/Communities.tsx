import { useEffect, useMemo, useState, type FormEvent } from "react";
import Sidebar from "../components/Sidebar";
import {
  addDiscussionReply,
  createCommunityDiscussion,
  fetchCommunities,
  toggleJoinCommunity,
  type AuthUser,
  type Community,
  type DiscussionReply,
} from "../lib/api";
import "./Communities.css";

type CommunitiesProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onChat: () => void;
  isGuest?: boolean;
  currentUser?: AuthUser | null;
};

const fallbackCommunities: Community[] = [
  {
    id: 1,
    name: "Coding & Development",
    category: "Technology",
    short: "CD",
    description:
      "A space for developers and coding enthusiasts to learn, build projects, solve problems and grow together.",
    members: 1248,
    color: "cc-purple",
    initials: "CD",
    status: "Joined",
    moderator: "Alex Morgan",
    discussions: [
      {
        id: 1,
        author: "Alex Morgan",
        initials: "AM",
        time: "2 hours ago",
        title: "What are you building this semester?",
        content:
          "Let's share our current projects, ideas and tech stacks. It would be great to find teammates and collaborate!",
        repliesCount: 18,
        replies: [],
        tag: "Projects",
      },
    ],
    resources: [
      {
        name: "Data Structures & Algorithms Notes",
        type: "PDF",
        size: "2.4 MB",
        author: "Alex Morgan",
      },
    ],
    people: [
      { name: "Alex Morgan", initials: "AM", role: "Moderator", color: "person-purple" },
    ],
  },
];

function Communities({
  onLogout,
  onDashboard,
  onCampus,
  onChat,
  isGuest = false,
  currentUser,
}: CommunitiesProps) {
  const [communities, setCommunities] = useState<Community[]>(fallbackCommunities);
  const [loading, setLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeTab, setActiveTab] = useState<
    "discussions" | "resources" | "members"
  >("discussions");
  const [selectedId, setSelectedId] = useState(1);

  const [showPostForm, setShowPostForm] = useState(false);
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [postTag, setPostTag] = useState("Discussion");
  const [expandedDiscussionId, setExpandedDiscussionId] = useState<number | null>(
    null
  );
  const [replyText, setReplyText] = useState("");
  const [actionError, setActionError] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "detail">("list");

  const handleSelectCommunity = (communityId: number) => {
    setSelectedId(communityId);
    setActiveTab("discussions");
    setExpandedDiscussionId(null);
    setViewMode("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const applyCommunitiesResult = (data: Community[]) => {
    if (data.length > 0) {
      setCommunities(data);
      setSelectedId((prev) =>
        data.some((c) => c.id === prev) ? prev : data[0].id
      );
    } else {
      setCommunities(fallbackCommunities);
    }
    setBackendOffline(false);
  };

  const loadCommunities = () => {
    setLoading(true);
    fetchCommunities()
      .then(applyCommunitiesResult)
      .catch(() => {
        setCommunities(fallbackCommunities);
        setBackendOffline(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    fetchCommunities()
      .then((data) => {
        if (!active) return;
        applyCommunitiesResult(data);
      })
      .catch(() => {
        if (!active) return;
        setCommunities(fallbackCommunities);
        setBackendOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedCommunity =
    communities.find((community) => community.id === selectedId) ??
    communities[0] ??
    fallbackCommunities[0];

  const filteredCommunities = useMemo(() => {
    return communities.filter((community) => {
      const matchesSearch =
        community.name.toLowerCase().includes(search.toLowerCase()) ||
        community.description.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        activeCategory === "All" || community.category === activeCategory;

      return matchesSearch && matchesCategory;
    });
  }, [communities, search, activeCategory]);

  const joinedCount = communities.filter(
    (community) => community.status === "Joined"
  ).length;

  const totalMembers = communities.reduce(
    (sum, community) => sum + community.members,
    0
  );

  const displayName =
    currentUser?.full_name ||
    currentUser?.username ||
    (isGuest ? "Guest User" : "Student");

  const updateCommunityInState = (updated: Community) => {
    setCommunities((current) =>
      current.map((community) =>
        community.id === updated.id ? updated : community
      )
    );
  };

  const handleJoin = async () => {
    if (isGuest || !currentUser) {
      alert("Please create an account or log in to join a community.");
      return;
    }

    setActionError("");
    try {
      const updated = await toggleJoinCommunity(selectedCommunity.id);
      updateCommunityInState(updated);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update membership."
      );
    }
  };

  const handleCreatePost = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!postTitle.trim() || !postContent.trim()) return;
    setActionError("");
    try {
      const updated = await createCommunityDiscussion(selectedCommunity.id, {
        title: postTitle.trim(),
        content: postContent.trim(),
        tag: postTag.trim() || "Discussion",
      });
      updateCommunityInState(updated);
      setPostTitle("");
      setPostContent("");
      setShowPostForm(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not publish post."
      );
    }
  };

  const handleAddReply = async (discussionId: number) => {
    if (!replyText.trim()) return;
    if (isGuest || !currentUser) {
      alert("Please log in to reply to discussions.");
      return;
    }
    setActionError("");
    try {
      const updated = await addDiscussionReply(
        selectedCommunity.id,
        discussionId,
        replyText.trim()
      );
      updateCommunityInState(updated);
      setReplyText("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not post reply."
      );
    }
  };

  const discussionsList = selectedCommunity.discussions ?? [];
  const resourcesList = selectedCommunity.resources ?? [];
  const peopleList = selectedCommunity.people ?? [];
  const moderatorName = selectedCommunity.moderator || "Moderator";

  return (
    <div className="dashboard-layout communities-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={() => {
          setViewMode("list");
          setSelectedId(communities[0]?.id ?? 1);
        }}
        onChatClick={onChat}
        activePage="communities"
      />

      <main className="dashboard-main communities-main">
        {backendOffline && (
          <div className="communities-guest-notice" style={{ marginBottom: "16px", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span>ⓘ</span>
              <p>
                Backend API is currently offline (showing preview community). Start FastAPI with{" "}
                <code>.\.venv\Scripts\uvicorn.exe app.main:app --reload</code> for live MongoDB data.
              </p>
            </div>
            <button
              type="button"
              className="community-view-button"
              style={{ width: "auto", padding: "8px 14px" }}
              onClick={loadCommunities}
            >
              Retry
            </button>
          </div>
        )}
        <header className="dashboard-header communities-header">
          <div className="dashboard-title">
            <h2>Communities</h2>
            <p>Find your people. Share ideas. Grow together.</p>
          </div>

          <div className="communities-header-right">
            <div className="communities-header-label">
              <span className="header-live-dot" />
              <span>Student Network</span>
            </div>

            <div className="dashboard-user">
              <div className="user-avatar">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <strong>{displayName}</strong>
                <small>{isGuest ? "Guest Access" : "Member"}</small>
              </div>
            </div>
          </div>
        </header>

        {viewMode === "list" ? (
          <>
            <section className="communities-hero">
          <div className="communities-hero-content">
            <span className="communities-hero-tag">
              <span /> YOUR STUDENT NETWORK
            </span>
            <h1>
              Great things happen
              <br />
              <span>when students connect.</span>
            </h1>
            <p>
              Discover communities, exchange knowledge and find people who share
              your passion.
            </p>

            <div className="communities-hero-stats">
              <div>
                <strong>{communities.length.toString().padStart(2, "0")}</strong>
                <span>Communities</span>
              </div>
              <div>
                <strong>{joinedCount.toString().padStart(2, "0")}</strong>
                <span>Joined by you</span>
              </div>
              <div>
                <strong>{(totalMembers / 1000).toFixed(1)}K+</strong>
                <span>Student members</span>
              </div>
            </div>
          </div>

          <div className="communities-hero-visual" aria-hidden="true">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-center">
              <span>SC</span>
              <small>TOGETHER</small>
            </div>
            <div className="hero-person hero-person-one">CD</div>
            <div className="hero-person hero-person-two">DS</div>
            <div className="hero-person hero-person-three">DC</div>
            <div className="hero-person hero-person-four">PP</div>
            <div className="hero-spark spark-one">✦</div>
            <div className="hero-spark spark-two">✧</div>
          </div>
        </section>

        {isGuest && (
          <div className="communities-guest-notice">
            <span>ⓘ</span>
            <p>
              You are exploring as a guest. Public discussions and community
              information are visible. Join and interaction require an account.
            </p>
          </div>
        )}

        <section className="communities-discover">
          <div className="communities-section-heading">
            <div>
              <span className="communities-eyebrow">FIND YOUR SPACE</span>
              <h2>Explore Communities</h2>
              <p>Discover groups that match your interests and goals.</p>
            </div>
            <span className="communities-count">
              {filteredCommunities.length} communities
            </span>
          </div>

          <div className="communities-search-row">
            <div className="communities-search">
              <span>⌕</span>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search communities, interests..."
                aria-label="Search communities"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")}>
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="communities-category-row">
            {["All", "Technology", "Creative", "Career"].map((category) => (
              <button
                type="button"
                key={category}
                className={activeCategory === category ? "category-active" : ""}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="communities-card-grid">
            {filteredCommunities.map((community) => (
              <article
                className={`community-discover-card ${
                  selectedId === community.id ? "community-card-selected" : ""
                }`}
                key={community.id}
                style={{ cursor: "pointer" }}
                onClick={() => handleSelectCommunity(community.id)}
              >
                <div className={`community-card-cover ${community.color}`}>
                  <div className="community-card-monogram">
                    {community.short}
                  </div>
                  <span className="community-card-category">
                    {community.category}
                  </span>
                  <div className="community-cover-decoration">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>

                <div className="community-card-body">
                  <h3>{community.name}</h3>
                  <p>{community.description}</p>

                  <div className="community-card-meta">
                    <span>♧ {community.members.toLocaleString()} members</span>
                    <span
                      className={
                        community.status === "Joined"
                          ? "joined-status"
                          : "public-status"
                      }
                    >
                      {community.status === "Joined" ? "✓ Joined" : "Public"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="community-view-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleSelectCommunity(community.id);
                    }}
                  >
                    View Community <span>→</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {filteredCommunities.length === 0 && (
            <div className="communities-empty">
              <span>⌕</span>
              <h3>No communities found</h3>
              <p>Try another search term or category.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setActiveCategory("All");
                }}
              >
                Clear Filters
              </button>
            </div>
          )}
            </section>
          </>
        ) : (
        <section className="community-workspace" style={{ marginTop: "8px" }}>
          <div style={{ marginBottom: "16px" }}>
            <button
              type="button"
              className="community-view-button"
              style={{ width: "auto", padding: "9px 16px", gap: "8px" }}
              onClick={() => {
                setViewMode("list");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <span>←</span> Back to Communities
            </button>
          </div>
          <div className="communities-section-heading workspace-heading">
            <div>
              <span className="communities-eyebrow">COMMUNITY SPACE</span>
              <h2>Explore Inside</h2>
              <p>Discussions, shared resources and community members.</p>
            </div>
            <span className="workspace-live-label">
              <i />{" "}
              {loading
                ? "Syncing MongoDB..."
                : backendOffline
                ? "Preview mode"
                : "Live MongoDB Atlas"}
            </span>
          </div>

          {actionError && (
            <div className="communities-guest-notice" style={{ marginBottom: "16px" }}>
              <span>!</span>
              <p>{actionError}</p>
            </div>
          )}

          <div className="community-detail-banner">
            <div className={`detail-community-icon ${selectedCommunity.color}`}>
              {selectedCommunity.initials}
            </div>

            <div className="detail-community-info">
              <span>{selectedCommunity.category} COMMUNITY</span>
              <h2>{selectedCommunity.name}</h2>
              <p>{selectedCommunity.description}</p>
              <div className="detail-community-meta">
                <span>♧ {selectedCommunity.members.toLocaleString()} members</span>
                <span>♙ Moderator: {selectedCommunity.moderator}</span>
              </div>
            </div>

            <button
              type="button"
              className={`community-join-button ${
                selectedCommunity.status === "Joined" ? "leave-button" : ""
              }`}
              onClick={handleJoin}
            >
              {selectedCommunity.status === "Joined"
                ? "✓ Joined"
                : "＋ Join Community"}
            </button>
          </div>

          <div className="community-workspace-grid">
            <div className="community-main-panel">
              <div className="community-tabs">
                <button
                  type="button"
                  className={activeTab === "discussions" ? "tab-active" : ""}
                  onClick={() => setActiveTab("discussions")}
                >
                  <span>▤</span> Discussions
                </button>
                <button
                  type="button"
                  className={activeTab === "resources" ? "tab-active" : ""}
                  onClick={() => setActiveTab("resources")}
                >
                  <span>▣</span> Resources
                </button>
                <button
                  type="button"
                  className={activeTab === "members" ? "tab-active" : ""}
                  onClick={() => setActiveTab("members")}
                >
                  <span>♧</span> Members
                </button>
              </div>

              {activeTab === "discussions" && (
                <div className="community-discussions">
                  <div className="discussion-heading">
                    <div>
                      <h3>Latest Discussions</h3>
                      <p>What's happening in this community</p>
                    </div>
                    <span>{discussionsList.length} posts</span>
                  </div>

                  {!isGuest && currentUser && selectedCommunity.status === "Joined" && (
                    <div style={{ marginBottom: "18px" }}>
                      {!showPostForm ? (
                        <div className="discussion-composer">
                          <div className="composer-avatar">
                            {displayName.slice(0, 1).toUpperCase()}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowPostForm(true)}
                          >
                            Share something with your community...
                          </button>
                        </div>
                      ) : (
                        <form
                          onSubmit={handleCreatePost}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                            padding: "16px",
                            borderRadius: "14px",
                            background: "var(--sc-surface-alt)",
                            border: "1px solid var(--sc-border)",
                          }}
                        >
                          <input
                            type="text"
                            placeholder="Discussion title..."
                            value={postTitle}
                            onChange={(e) => setPostTitle(e.target.value)}
                            required
                            style={{
                              padding: "10px 12px",
                              borderRadius: "8px",
                              border: "1px solid var(--sc-border-strong)",
                              background: "var(--sc-surface)",
                              color: "var(--sc-text)",
                            }}
                          />
                          <textarea
                            placeholder="Write your thoughts or question..."
                            value={postContent}
                            onChange={(e) => setPostContent(e.target.value)}
                            rows={3}
                            required
                            style={{
                              padding: "10px 12px",
                              borderRadius: "8px",
                              border: "1px solid var(--sc-border-strong)",
                              background: "var(--sc-surface)",
                              color: "var(--sc-text)",
                            }}
                          />
                          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                            <input
                              type="text"
                              placeholder="Tag (e.g. Projects)"
                              value={postTag}
                              onChange={(e) => setPostTag(e.target.value)}
                              style={{
                                padding: "8px 10px",
                                borderRadius: "8px",
                                border: "1px solid var(--sc-border-strong)",
                                background: "var(--sc-surface)",
                                color: "var(--sc-text)",
                                width: "160px",
                              }}
                            />
                            <button type="submit" className="community-join-button">
                              Publish Post
                            </button>
                            <button
                              type="button"
                              className="community-view-button"
                              style={{ width: "auto", padding: "10px 16px" }}
                              onClick={() => setShowPostForm(false)}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="discussion-list">
                    {discussionsList.map((discussion) => {
                      const repliesList: DiscussionReply[] = Array.isArray(
                        discussion.replies
                      )
                        ? discussion.replies
                        : [];
                      const replyCount =
                        typeof discussion.repliesCount === "number"
                          ? discussion.repliesCount
                          : typeof discussion.replies === "number"
                          ? discussion.replies
                          : repliesList.length;
                      const isExpanded = expandedDiscussionId === discussion.id;

                      return (
                        <article className="discussion-card" key={discussion.id}>
                          <div className="discussion-author-row">
                            <div className="discussion-avatar">
                              {discussion.initials}
                            </div>
                            <div className="discussion-author-info">
                              <strong>{discussion.author}</strong>
                              <span>{discussion.time}</span>
                            </div>
                            <span className="discussion-tag">
                              {discussion.tag}
                            </span>
                          </div>

                          <h4>{discussion.title}</h4>
                          <p>{discussion.content}</p>

                          <div className="discussion-footer">
                            <span>💬 {replyCount} replies</span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDiscussionId(
                                  isExpanded ? null : discussion.id
                                )
                              }
                            >
                              {isExpanded
                                ? "Hide discussion ↑"
                                : "View discussion →"}
                            </button>
                          </div>

                          {isExpanded && (
                            <div
                              style={{
                                marginTop: "14px",
                                paddingTop: "12px",
                                borderTop: "1px solid var(--sc-border)",
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                              }}
                            >
                              {repliesList.length > 0 ? (
                                repliesList.map((reply) => (
                                  <div
                                    key={reply.id}
                                    style={{
                                      padding: "10px 12px",
                                      borderRadius: "10px",
                                      background: "var(--sc-surface-alt)",
                                      border: "1px solid var(--sc-border)",
                                      fontSize: "13px",
                                    }}
                                  >
                                    <strong>{reply.author}</strong> ·{" "}
                                    <span style={{ color: "var(--sc-text-muted)" }}>
                                      {reply.time}
                                    </span>
                                    <p style={{ margin: "4px 0 0", color: "var(--sc-text-soft)" }}>
                                      {reply.content}
                                    </p>
                                  </div>
                                ))
                              ) : (
                                <p style={{ fontSize: "13px", color: "var(--sc-text-muted)", margin: 0 }}>
                                  No replies stored yet. Be the first to reply!
                                </p>
                              )}

                              {!isGuest && currentUser && (
                                <div style={{ display: "flex", gap: "8px" }}>
                                  <input
                                    type="text"
                                    placeholder="Write a reply..."
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    style={{
                                      flex: 1,
                                      padding: "8px 12px",
                                      borderRadius: "8px",
                                      border: "1px solid var(--sc-border-strong)",
                                      background: "var(--sc-surface-alt)",
                                      color: "var(--sc-text)",
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="community-join-button"
                                    style={{ padding: "8px 14px" }}
                                    onClick={() => handleAddReply(discussion.id)}
                                  >
                                    Reply
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === "resources" && (
                <div className="community-resources">
                  <div className="discussion-heading">
                    <div>
                      <h3>Shared Resources</h3>
                      <p>Useful learning material shared by members.</p>
                    </div>
                    <span>{resourcesList.length} files</span>
                  </div>

                  {resourcesList.map((resource, index) => (
                    <div className="resource-item" key={index}>
                      <div className="resource-file-icon">PDF</div>
                      <div className="resource-info">
                        <strong>{resource.name}</strong>
                        <span>
                          {resource.type} · {resource.size} · By{" "}
                          {resource.author}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          alert(
                            `${resource.name} (${resource.type}, ${resource.size}) metadata loaded from MongoDB.`
                          )
                        }
                        aria-label={`Download ${resource.name}`}
                      >
                        ↓
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "members" && (
                <div className="community-members">
                  <div className="discussion-heading">
                    <div>
                      <h3>Community Members</h3>
                      <p>Meet the people in this community.</p>
                    </div>
                    <span>
                      {selectedCommunity.members.toLocaleString()} members
                    </span>
                  </div>

                  <div className="community-member-grid">
                    {peopleList.map((person) => (
                      <div className="community-member-card" key={person.name}>
                        <div className={`member-avatar ${person.color}`}>
                          {person.initials}
                        </div>
                        <div>
                          <strong>{person.name}</strong>
                          <span>{person.role}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <aside className="community-side-panel">
              <div className="community-side-card">
                <span className="communities-eyebrow">ABOUT COMMUNITY</span>
                <h3>About this space</h3>
                <p>{selectedCommunity.description}</p>

                <div className="community-side-stat">
                  <span>Total members</span>
                  <strong>
                    {selectedCommunity.members.toLocaleString()}
                  </strong>
                </div>
                <div className="community-side-stat">
                  <span>Category</span>
                  <strong>{selectedCommunity.category}</strong>
                </div>
                <div className="community-side-stat">
                  <span>Community type</span>
                  <strong>Public</strong>
                </div>
              </div>

              <div className="community-side-card">
                <span className="communities-eyebrow">COMMUNITY LEADERS</span>
                <h3>Moderators</h3>
                <div className="moderator-preview">
                  <div className="moderator-avatar">
                    {moderatorName
                      .split(" ")
                      .filter(Boolean)
                      .map((part) => part[0])
                      .join("")}
                  </div>
                  <div>
                    <strong>{moderatorName}</strong>
                    <span>Community Moderator</span>
                  </div>
                </div>
              </div>

              <div className="community-side-card community-guidelines">
                <h3>Community Guidelines</h3>
                <ul>
                  <li>Respect every member.</li>
                  <li>Keep discussions relevant.</li>
                  <li>Share helpful and genuine resources.</li>
                  <li>Avoid spam and inappropriate content.</li>
                </ul>
              </div>
            </aside>
          </div>
        </section>
        )}

        <footer className="communities-footer">
          <span>Student Community Platform</span>
          <span>Learn together. Grow together.</span>
        </footer>
      </main>
    </div>
  );
}

export default Communities;
