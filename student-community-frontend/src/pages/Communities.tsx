import { useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import "./Communities.css";

type Community = {
  id: number;
  name: string;
  category: string;
  short: string;
  description: string;
  members: number;
  color: string;
  initials: string;
  status: "Joined" | "Public";
  moderator: string;
  discussions: {
    id: number;
    author: string;
    initials: string;
    time: string;
    title: string;
    content: string;
    replies: number;
    tag: string;
  }[];
  resources: {
    name: string;
    type: string;
    size: string;
    author: string;
  }[];
  people: {
    name: string;
    initials: string;
    role: string;
    color: string;
  }[];
};

const initialCommunities: Community[] = [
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
          "Let's share our current projects, ideas and tech stacks. It would be great to find teammates and collaborate on something interesting!",
        replies: 18,
        tag: "Projects",
      },
      {
        id: 2,
        author: "Sarah Johnson",
        initials: "SJ",
        time: "5 hours ago",
        title: "Best resources to learn Data Structures?",
        content:
          "I'm looking for beginner-friendly resources with practical examples and coding problems. Share your recommendations!",
        replies: 12,
        tag: "Learning",
      },
      {
        id: 3,
        author: "Rahul Kumar",
        initials: "RK",
        time: "Yesterday",
        title: "Anyone interested in a hackathon team?",
        content:
          "Planning to participate in an upcoming hackathon. Looking for students interested in frontend and backend development.",
        replies: 9,
        tag: "Collaboration",
      },
    ],
    resources: [
      {
        name: "Data Structures & Algorithms Notes",
        type: "PDF",
        size: "2.4 MB",
        author: "Alex Morgan",
      },
      {
        name: "Web Development Roadmap",
        type: "PDF",
        size: "1.8 MB",
        author: "Sarah Johnson",
      },
      {
        name: "Git & GitHub Quick Guide",
        type: "PDF",
        size: "950 KB",
        author: "Rahul Kumar",
      },
    ],
    people: [
      { name: "Alex Morgan", initials: "AM", role: "Moderator", color: "person-purple" },
      { name: "Sarah Johnson", initials: "SJ", role: "Member", color: "person-blue" },
      { name: "Rahul Kumar", initials: "RK", role: "Member", color: "person-orange" },
      { name: "Priya Sharma", initials: "PS", role: "Member", color: "person-green" },
    ],
  },
  {
    id: 2,
    name: "Data Science Hub",
    category: "Technology",
    short: "DS",
    description:
      "Explore data science, Python, analytics, machine learning and real-world projects with fellow learners.",
    members: 864,
    color: "cc-blue",
    initials: "DS",
    status: "Joined",
    moderator: "Priya Sharma",
    discussions: [
      {
        id: 4,
        author: "Priya Sharma",
        initials: "PS",
        time: "1 hour ago",
        title: "Share your favourite Python libraries",
        content:
          "Which Python libraries do you use most for data analysis and why? Let's collect useful suggestions for everyone.",
        replies: 15,
        tag: "Python",
      },
      {
        id: 5,
        author: "Aarav Patel",
        initials: "AP",
        time: "Yesterday",
        title: "Beginner project ideas for Data Science",
        content:
          "Looking for practical project ideas using pandas and SQL. Prefer projects that solve a real-world problem.",
        replies: 7,
        tag: "Projects",
      },
    ],
    resources: [
      {
        name: "Python for Data Analysis",
        type: "PDF",
        size: "3.2 MB",
        author: "Priya Sharma",
      },
      {
        name: "SQL Practice Questions",
        type: "PDF",
        size: "1.1 MB",
        author: "Aarav Patel",
      },
    ],
    people: [
      { name: "Priya Sharma", initials: "PS", role: "Moderator", color: "person-green" },
      { name: "Aarav Patel", initials: "AP", role: "Member", color: "person-blue" },
      { name: "Neha Verma", initials: "NV", role: "Member", color: "person-purple" },
    ],
  },
  {
    id: 3,
    name: "Design & Creativity",
    category: "Creative",
    short: "DC",
    description:
      "Connect with creative minds, exchange design feedback and explore UI/UX, graphic design and creative ideas.",
    members: 532,
    color: "cc-orange",
    initials: "DC",
    status: "Public",
    moderator: "Neha Verma",
    discussions: [
      {
        id: 6,
        author: "Neha Verma",
        initials: "NV",
        time: "3 hours ago",
        title: "Let's review each other's portfolio",
        content:
          "Share your portfolio and get constructive feedback from the community. Let's help each other improve!",
        replies: 11,
        tag: "Feedback",
      },
      {
        id: 7,
        author: "Meera Shah",
        initials: "MS",
        time: "Yesterday",
        title: "Useful free design resources",
        content:
          "Sharing some resources that can help beginners get started with UI/UX and visual design.",
        replies: 6,
        tag: "Resources",
      },
    ],
    resources: [
      {
        name: "UI Design Fundamentals",
        type: "PDF",
        size: "2.0 MB",
        author: "Neha Verma",
      },
      {
        name: "Color & Typography Guide",
        type: "PDF",
        size: "1.3 MB",
        author: "Meera Shah",
      },
    ],
    people: [
      { name: "Neha Verma", initials: "NV", role: "Moderator", color: "person-purple" },
      { name: "Meera Shah", initials: "MS", role: "Member", color: "person-orange" },
      { name: "Ishita Rao", initials: "IR", role: "Member", color: "person-blue" },
    ],
  },
  {
    id: 4,
    name: "Placement Preparation",
    category: "Career",
    short: "PP",
    description:
      "Prepare for internships and placements with interview practice, aptitude preparation and career guidance.",
    members: 976,
    color: "cc-green",
    initials: "PP",
    status: "Public",
    moderator: "Rohan Mehta",
    discussions: [
      {
        id: 8,
        author: "Rohan Mehta",
        initials: "RM",
        time: "4 hours ago",
        title: "How are you preparing for interviews?",
        content:
          "Share your preparation strategy, interview experiences and useful resources with other students.",
        replies: 21,
        tag: "Interview",
      },
    ],
    resources: [
      {
        name: "Aptitude Practice Set",
        type: "PDF",
        size: "1.6 MB",
        author: "Rohan Mehta",
      },
    ],
    people: [
      { name: "Rohan Mehta", initials: "RM", role: "Moderator", color: "person-green" },
      { name: "Ananya Singh", initials: "AS", role: "Member", color: "person-blue" },
    ],
  },
];

type CommunitiesProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onChat:() => void;
  isGuest?: boolean;
};

function Communities({
  onLogout,
  onDashboard,
  onCampus,
  onChat,
  isGuest = false,
}: CommunitiesProps) {
  const [communities, setCommunities] = useState(initialCommunities);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeTab, setActiveTab] = useState<
    "discussions" | "resources" | "members"
  >("discussions");
  const [selectedId, setSelectedId] = useState(1);

  const selectedCommunity =
    communities.find((community) => community.id === selectedId) ??
    communities[0];

  const filteredCommunities = useMemo(() => {
    return communities.filter((community) => {
      const matchesSearch =
        community.name.toLowerCase().includes(search.toLowerCase()) ||
        community.description.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        activeCategory === "All" ||
        community.category === activeCategory;

      return matchesSearch && matchesCategory;
    });
  }, [communities, search, activeCategory]);

  const joinedCount = communities.filter(
    (community) => community.status === "Joined"
  ).length;

  const handleJoin = () => {
    if (isGuest) {
      alert("Please create an account or log in to join a community.");
      return;
    }

    setCommunities((current) =>
      current.map((community) =>
        community.id === selectedId
          ? {
              ...community,
              status:
                community.status === "Joined" ? "Public" : "Joined",
              members:
                community.status === "Joined"
                  ? Math.max(0, community.members - 1)
                  : community.members + 1,
            }
          : community
      )
    );
  };

  if (!selectedCommunity) return null;

  return (
    <div className="dashboard-layout communities-layout">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={() => setSelectedId(1)}
        onChatClick={onChat}
        activePage="communities"
      />

      <main className="dashboard-main communities-main">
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
              <div className="user-avatar">S</div>
              <div>
                <strong>{isGuest ? "Guest User" : "Student"}</strong>
                <small>{isGuest ? "Guest Access" : "Member"}</small>
              </div>
            </div>
          </div>
        </header>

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
              Discover communities, exchange knowledge and find people
              who share your passion.
            </p>

            <div className="communities-hero-stats">
              <div>
                <strong>04</strong>
                <span>Communities</span>
              </div>
              <div>
                <strong>{joinedCount.toString().padStart(2, "0")}</strong>
                <span>Joined by you</span>
              </div>
              <div>
                <strong>3.6K+</strong>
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
                className={
                  activeCategory === category ? "category-active" : ""
                }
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
                    onClick={() => {
                      setSelectedId(community.id);
                      setActiveTab("discussions");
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

        <section className="community-workspace">
          <div className="communities-section-heading workspace-heading">
            <div>
              <span className="communities-eyebrow">COMMUNITY SPACE</span>
              <h2>Explore Inside</h2>
              <p>Discussions, shared resources and community members.</p>
            </div>
            <span className="workspace-live-label">
              <i /> Community preview
            </span>
          </div>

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
              {selectedCommunity.status === "Joined" ? "✓ Joined" : "＋ Join Community"}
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
                    <span>{selectedCommunity.discussions.length} posts</span>
                  </div>

                  {!isGuest && selectedCommunity.status === "Joined" && (
                    <div className="discussion-composer">
                      <div className="composer-avatar">S</div>
                      <button
                        type="button"
                        onClick={() =>
                          alert("Creating and publishing posts will be enabled with the backend.")
                        }
                      >
                        Share something with your community...
                    </button>
                  </div>
                  )}

                  <div className="discussion-list">
                    {selectedCommunity.discussions.map((discussion) => (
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
                          <span>💬 {discussion.replies} replies</span>
                          <button
                            type="button"
                            onClick={() =>
                              alert("Discussion replies will be available after backend integration.")
                            }
                          >
                            View discussion →
                          </button>
                        </div>
                      </article>
                    ))}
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
                    <span>{selectedCommunity.resources.length} files</span>
                  </div>

                  {selectedCommunity.resources.map((resource, index) => (
                    <div className="resource-item" key={index}>
                      <div className="resource-file-icon">PDF</div>
                      <div className="resource-info">
                        <strong>{resource.name}</strong>
                        <span>
                          {resource.type} · {resource.size} · By {resource.author}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          alert("Resource downloads will be available after backend integration.")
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
                    <span>{selectedCommunity.members.toLocaleString()} members</span>
                  </div>

                  <div className="community-member-grid">
                    {selectedCommunity.people.map((person) => (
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
                  <strong>{selectedCommunity.members.toLocaleString()}</strong>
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
                    {selectedCommunity.moderator
                      .split(" ")
                      .map((part) => part[0])
                      .join("")}
                  </div>
                  <div>
                    <strong>{selectedCommunity.moderator}</strong>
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

        <footer className="communities-footer">
          <span>Student Community Platform</span>
          <span>Learn together. Grow together.</span>
        </footer>
      </main>
    </div>
  );
}

export default Communities;