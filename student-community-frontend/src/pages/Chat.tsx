import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Sidebar from "../components/Sidebar";
import { ACCEPTED_FILE_EXTENSIONS } from "../components/FileAttachmentPicker";
import {
  MAX_UPLOAD_BYTES,
  addGroupMembers,
  createConversation,
  fetchChatUsers,
  fetchConversations,
  formatByteSize,
  inferFileFormat,
  removeGroupMember,
  resolveApiUrl,
  sendChatMessage,
  uploadDeviceFile,
  type AuthUser,
  type ChatAttachment,
  type ChatMember,
  type Conversation,
} from "../lib/api";
import "./Chat.css";

type ChatProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  currentUser?: AuthUser | null;
};

function Chat({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  currentUser,
}: ChatProps) {
  const [activeTab, setActiveTab] = useState<"direct" | "groups">("direct");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [showNewPanel, setShowNewPanel] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [groupName, setGroupName] = useState("");
  const [selectedGroupEmails, setSelectedGroupEmails] = useState<string[]>([]);
  const [showAddMemberPanel, setShowAddMemberPanel] = useState(false);
  const [addMemberSearch, setAddMemberSearch] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [chatDragActive, setChatDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;

    fetchConversations()
      .then((data) => {
        if (active) setConversations(data);
      })
      .catch(() => {
        if (active) setConversations([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Poll every 2 seconds so 2 logged-in browsers stay live in sync
    const timer = window.setInterval(() => {
      fetchConversations()
        .then((data) => {
          if (active) setConversations(data);
        })
        .catch(() => {
          // Ignore transient polling errors
        });
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!showNewPanel && !showAddMemberPanel) return;
    let active = true;
    const query = showAddMemberPanel ? addMemberSearch : memberSearch;
    fetchChatUsers(query)
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch(() => {
        if (active) setMembers([]);
      });
    return () => {
      active = false;
    };
  }, [showNewPanel, showAddMemberPanel, memberSearch, addMemberSearch]);

  const filteredConversations = useMemo(
    () =>
      conversations.filter(
        (chat) =>
          chat.type === activeTab &&
          chat.name.toLowerCase().includes(search.toLowerCase())
      ),
    [conversations, activeTab, search]
  );

  const selectedChat = conversations.find((chat) => chat.id === selectedId);
  const selectedMsgCount = selectedChat?.messages.length ?? 0;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedId, selectedMsgCount]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const handleSelectChatFile = (file: File | null) => {
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
      setPendingPreviewUrl(null);
    }
    if (!file) {
      setPendingFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (!currentUser) {
      alert("Please sign in to attach and send files in chat.");
      return;
    }
    if (file.size === 0) {
      alert("Selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      alert("File size must be 10 MB or less.");
      return;
    }
    setPendingFile(file);
    if (file.type.startsWith("image/")) {
      setPendingPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleChatFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    handleSelectChatFile(file);
  };

  const handleChatDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setChatDragActive(false);
    if (!selectedChat) return;
    const file = e.dataTransfer.files?.[0] ?? null;
    handleSelectChatFile(file);
  };

  const handleStartDirectChat = async (member: ChatMember) => {
    try {
      const chat = await createConversation({
        name: member.name,
        type: "direct",
        status: member.department || "Student",
        participantEmail: member.email,
      });
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === chat.id);
        return exists ? prev.map((c) => (c.id === chat.id ? chat : c)) : [...prev, chat];
      });
      setSelectedId(chat.id);
      setShowNewPanel(false);
      setMemberSearch("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not start chat.");
    }
  };

  const toggleGroupMemberEmail = (email: string) => {
    setSelectedGroupEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleCreateGroup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    try {
      const created = await createConversation({
        name: groupName.trim(),
        type: "groups",
        status: "Group chat",
        participantEmails: selectedGroupEmails,
      });
      setConversations((prev) => [...prev, created]);
      setSelectedId(created.id);
      setGroupName("");
      setSelectedGroupEmails([]);
      setMemberSearch("");
      setShowNewPanel(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not create group.");
    }
  };

  const handleAddMemberToGroup = async (member: ChatMember) => {
    if (!selectedChat) return;
    try {
      const updated = await addGroupMembers(selectedChat.id, [member.email]);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setAddMemberSearch("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not add member.");
    }
  };

  const handleRemoveMemberFromGroup = async (
    email: string,
    displayName: string
  ) => {
    if (!selectedChat) return;
    const isSelf = Boolean(
      currentUser?.email && email.toLowerCase() === currentUser.email.toLowerCase()
    );
    const ok = window.confirm(
      isSelf
        ? `Leave "${selectedChat.name}"?`
        : `Remove ${displayName} from "${selectedChat.name}"?`
    );
    if (!ok) return;

    try {
      const updated = await removeGroupMember(selectedChat.id, email);
      if (isSelf) {
        setConversations((prev) => prev.filter((c) => c.id !== selectedChat.id));
        setSelectedId(null);
        setShowAddMemberPanel(false);
      } else {
        setConversations((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not remove member.");
    }
  };

  const groupMemberList = useMemo(() => {
    if (!selectedChat || selectedChat.type !== "groups") return [];
    const profiles = selectedChat.participantProfiles || [];
    const byEmail = new Map(
      profiles.map((p) => [p.email.toLowerCase(), p])
    );
    const emails = selectedChat.participants?.length
      ? selectedChat.participants
      : profiles.map((p) => p.email);

    return emails.map((rawEmail) => {
      const email = rawEmail.toLowerCase();
      const profile = byEmail.get(email);
      const fallbackName = email.split("@")[0] || "Member";
      const name = profile?.name || fallbackName;
      const initials =
        profile?.initials ||
        name
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0].toUpperCase())
          .join("") ||
        "M";
      return { email, name, initials };
    });
  }, [selectedChat]);

  const isCurrentUserGroupAdmin = Boolean(
    selectedChat &&
      selectedChat.type === "groups" &&
      currentUser &&
      (currentUser.role === "admin" ||
        (selectedChat.createdByEmail &&
          selectedChat.createdByEmail.toLowerCase() ===
            currentUser.email.toLowerCase()) ||
        (selectedChat.createdBy &&
          selectedChat.createdBy.toLowerCase() ===
            currentUser.username.toLowerCase()))
  );

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if ((!message.trim() && !pendingFile) || !selectedChat || sending) return;

    const text = message.trim();
    setSending(true);
    try {
      let attachment: ChatAttachment | null = null;
      if (pendingFile) {
        const uploaded = await uploadDeviceFile(pendingFile);
        attachment = {
          blobId: uploaded.blobId,
          fileName: uploaded.fileName,
          contentType: uploaded.contentType,
          fileType: uploaded.fileType,
          size: uploaded.size,
          url: uploaded.url,
        };
      }
      const updated = await sendChatMessage(selectedChat.id, text, attachment);
      setConversations((previous) =>
        previous.map((chat) => (chat.id === updated.id ? updated : chat))
      );
      setMessage("");
      handleSelectChatFile(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="chat-page">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        activePage="chat"
      />

      <main className="chat-main">
        <header className="chat-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <span className="chat-eyebrow">STAY CONNECTED</span>
            <h1>Messages</h1>
            <p>Connect and communicate live with your campus community.</p>
          </div>
          <span
            style={{
              padding: "7px 12px",
              borderRadius: "999px",
              background: "var(--sc-accent-soft)",
              color: "var(--sc-accent-text)",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            {currentUser
              ? `Signed in: ${currentUser.full_name || currentUser.username}`
              : "Guest Mode (Sign in to chat 1-on-1)"}
          </span>
        </header>

        <div
          className={`chat-workspace ${
            selectedId !== null ? "mobile-chat-open" : ""
          }`}
        >
          <aside className="chat-list-panel">
            <div className="chat-list-heading">
              <div>
                <h2>Conversations</h2>
                <p>
                  {loading
                    ? "Syncing with MongoDB..."
                    : "Auto-syncing every 2s"}
                </p>
              </div>
              <button
                className="chat-new-button"
                type="button"
                onClick={() => setShowNewPanel((prev) => !prev)}
              >
                {showNewPanel ? "Close" : "+ New"}
              </button>
            </div>

            <div className="chat-tabs">
              <button
                className={activeTab === "direct" ? "active" : ""}
                onClick={() => {
                  setActiveTab("direct");
                  setSelectedId(null);
                }}
              >
                Direct
              </button>
              <button
                className={activeTab === "groups" ? "active" : ""}
                onClick={() => {
                  setActiveTab("groups");
                  setSelectedId(null);
                }}
              >
                Groups
              </button>
            </div>

            {showNewPanel && (
              <div
                style={{
                  margin: "10px 0 12px",
                  padding: "12px",
                  borderRadius: "12px",
                  background: "var(--sc-surface-alt)",
                  border: "1px solid var(--sc-border)",
                }}
              >
                {activeTab === "direct" ? (
                  <>
                    <strong style={{ display: "block", fontSize: "12px", color: "var(--sc-text)", marginBottom: "8px" }}>
                      Search member to chat
                    </strong>
                    <input
                      type="text"
                      placeholder="Search name, username or email..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid var(--sc-border-strong)",
                        background: "var(--sc-surface)",
                        color: "var(--sc-text)",
                        fontSize: "12px",
                        marginBottom: "8px",
                      }}
                    />
                    <div style={{ maxHeight: "160px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px" }}>
                      {members.length > 0 ? (
                        members.map((member) => (
                          <button
                            type="button"
                            key={member.id}
                            onClick={() => handleStartDirectChat(member)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 9px",
                              borderRadius: "8px",
                              border: "1px solid var(--sc-border)",
                              background: "var(--sc-surface)",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            <span className="chat-avatar" style={{ width: "28px", height: "28px", fontSize: "11px" }}>
                              {member.initials}
                            </span>
                            <span style={{ minWidth: 0 }}>
                              <strong style={{ display: "block", fontSize: "12px", color: "var(--sc-text)" }}>
                                {member.name}
                              </strong>
                              <small style={{ fontSize: "11px", color: "var(--sc-text-soft)" }}>
                                @{member.username} · {member.email}
                              </small>
                            </span>
                          </button>
                        ))
                      ) : (
                        <small style={{ color: "var(--sc-text-soft)", fontSize: "12px" }}>
                          No other members found.
                        </small>
                      )}
                    </div>
                  </>
                ) : (
                  <form onSubmit={handleCreateGroup} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <strong style={{ fontSize: "12px", color: "var(--sc-text)" }}>
                      Create Group &amp; Add Members
                    </strong>
                    <input
                      type="text"
                      placeholder="New group name..."
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      required
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid var(--sc-border-strong)",
                        background: "var(--sc-surface)",
                        color: "var(--sc-text)",
                        fontSize: "12px",
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Search members to add..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "7px 10px",
                        borderRadius: "8px",
                        border: "1px solid var(--sc-border-strong)",
                        background: "var(--sc-surface)",
                        color: "var(--sc-text)",
                        fontSize: "12px",
                      }}
                    />
                    <div style={{ maxHeight: "130px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "4px" }}>
                      {members.map((member) => {
                        const checked = selectedGroupEmails.includes(member.email);
                        return (
                          <label
                            key={member.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "6px 8px",
                              borderRadius: "8px",
                              background: checked ? "var(--sc-accent-soft)" : "var(--sc-surface)",
                              border: "1px solid var(--sc-border)",
                              fontSize: "12px",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleGroupMemberEmail(member.email)}
                            />
                            <span style={{ color: "var(--sc-text)", fontWeight: 600 }}>
                              {member.name}
                            </span>
                            <small style={{ color: "var(--sc-text-soft)" }}>
                              (@{member.username})
                            </small>
                          </label>
                        );
                      })}
                    </div>
                    <button type="submit" className="chat-new-button" style={{ width: "100%" }}>
                      {selectedGroupEmails.length > 0
                        ? `Create Private Group (${selectedGroupEmails.length + 1} members)`
                        : "Create Open Group"}
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="chat-search">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Search conversations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="chat-contact-list">
              {filteredConversations.length > 0 ? (
                filteredConversations.map((chat) => (
                  <button
                    type="button"
                    key={chat.id}
                    className={`chat-contact ${
                      selectedId === chat.id ? "selected" : ""
                    }`}
                    onClick={() => setSelectedId(chat.id)}
                  >
                    <span className="chat-avatar">{chat.initials}</span>
                    <span className="chat-contact-info">
                      <strong>{chat.name}</strong>
                      <small>
                        {chat.messages[chat.messages.length - 1]?.text ||
                          (chat.messages[chat.messages.length - 1]?.attachment
                            ? `📎 ${chat.messages[chat.messages.length - 1]?.attachment?.fileName}`
                            : "Start a conversation")}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="chat-no-results">
                  {loading ? "Loading conversations..." : "No conversations found."}
                </p>
              )}
            </div>
          </aside>

          <section
            className="chat-conversation-panel"
            onDragOver={(e) => {
              if (!selectedChat) return;
              e.preventDefault();
              setChatDragActive(true);
            }}
            onDragLeave={() => setChatDragActive(false)}
            onDrop={handleChatDrop}
          >
            {selectedChat ? (
              <>
                <div className="chat-mobile-header">
                  <button
                    type="button"
                    className="chat-back-button"
                    onClick={() => setSelectedId(null)}
                  >
                    ←
                  </button>

                  <span className="chat-avatar">{selectedChat.initials}</span>

                  <div
                    className="chat-mobile-user"
                    onClick={() => {
                      if (selectedChat.type === "groups") {
                        setShowAddMemberPanel((prev) => !prev);
                      }
                    }}
                    style={{
                      cursor: selectedChat.type === "groups" ? "pointer" : "default",
                    }}
                  >
                    <h3>{selectedChat.name}</h3>
                    <p>
                      {selectedChat.type === "groups"
                        ? `${groupMemberList.length || 0} members · Tap for info`
                        : selectedChat.status}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="chat-mobile-menu"
                    onClick={() => {
                      if (selectedChat.type === "groups") {
                        setShowAddMemberPanel((prev) => !prev);
                      }
                    }}
                  >
                    ⋮
                  </button>
                </div>

                <div className="chat-active-header">
                  <div
                    className="chat-active-user"
                    onClick={() => {
                      if (selectedChat.type === "groups") {
                        setShowAddMemberPanel((prev) => !prev);
                      }
                    }}
                    style={{
                      cursor: selectedChat.type === "groups" ? "pointer" : "default",
                    }}
                    title={
                      selectedChat.type === "groups"
                        ? "Click to view, add, or remove group members"
                        : undefined
                    }
                  >
                    <span className="chat-avatar">{selectedChat.initials}</span>
                    <div>
                      <h3>{selectedChat.name}</h3>
                      <p>
                        {selectedChat.type === "groups"
                          ? `${groupMemberList.length} member${groupMemberList.length === 1 ? "" : "s"} · Click to view members`
                          : selectedChat.status}
                      </p>
                    </div>
                  </div>
                  {selectedChat.type === "groups" ? (
                    <button
                      type="button"
                      className="chat-new-button"
                      onClick={() => setShowAddMemberPanel((prev) => !prev)}
                    >
                      {showAddMemberPanel ? "Close" : "👥 Members"}
                    </button>
                  ) : (
                    <span className="chat-header-menu">•••</span>
                  )}
                </div>

                {showAddMemberPanel && selectedChat.type === "groups" && (
                  <div
                    style={{
                      padding: "14px 18px",
                      background: "var(--sc-surface-alt)",
                      borderBottom: "1px solid var(--sc-border)",
                      maxHeight: "290px",
                      overflowY: "auto",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "10px",
                      }}
                    >
                      <strong
                        style={{
                          fontSize: "13px",
                          color: "var(--sc-text)",
                        }}
                      >
                        Group Members ({groupMemberList.length})
                      </strong>
                      <small style={{ color: "var(--sc-text-muted)", fontSize: "11px" }}>
                        {isCurrentUserGroupAdmin
                          ? "You are Admin · can add/remove members"
                          : "Group Info"}
                      </small>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        marginBottom: "12px",
                      }}
                    >
                      {groupMemberList.length > 0 ? (
                        groupMemberList.map((member) => {
                          const isMe = Boolean(
                            currentUser?.email &&
                              member.email.toLowerCase() ===
                                currentUser.email.toLowerCase()
                          );
                          const isCreator = Boolean(
                            (selectedChat.createdByEmail &&
                              selectedChat.createdByEmail.toLowerCase() ===
                                member.email.toLowerCase()) ||
                              (!selectedChat.createdByEmail &&
                                selectedChat.createdBy &&
                                member.name.toLowerCase() ===
                                  selectedChat.createdBy.toLowerCase())
                          );
                          const canRemove =
                            Boolean(currentUser) &&
                            (isMe || isCurrentUserGroupAdmin);

                          return (
                            <div
                              key={member.email}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "10px",
                                padding: "8px 10px",
                                borderRadius: "10px",
                                background: "var(--sc-surface)",
                                border: "1px solid var(--sc-border)",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "10px",
                                  minWidth: 0,
                                }}
                              >
                                <span
                                  className="chat-avatar"
                                  style={{
                                    width: "32px",
                                    height: "32px",
                                    fontSize: "12px",
                                    flexShrink: 0,
                                  }}
                                >
                                  {member.initials}
                                </span>
                                <div style={{ minWidth: 0 }}>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "6px",
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <strong
                                      style={{
                                        fontSize: "13px",
                                        color: "var(--sc-text)",
                                      }}
                                    >
                                      {member.name}
                                    </strong>
                                    {isMe && (
                                      <span
                                        style={{
                                          fontSize: "10px",
                                          fontWeight: 700,
                                          padding: "2px 6px",
                                          borderRadius: "999px",
                                          background: "var(--sc-accent-soft)",
                                          color: "var(--sc-accent-text)",
                                        }}
                                      >
                                        You
                                      </span>
                                    )}
                                    {isCreator && (
                                      <span
                                        style={{
                                          fontSize: "10px",
                                          fontWeight: 700,
                                          padding: "2px 6px",
                                          borderRadius: "999px",
                                          background: "rgba(34, 197, 94, 0.14)",
                                          color: "#15803d",
                                        }}
                                      >
                                        Admin
                                      </span>
                                    )}
                                  </div>
                                  <small
                                    style={{
                                      display: "block",
                                      fontSize: "11px",
                                      color: "var(--sc-text-muted)",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {member.email}
                                  </small>
                                </div>
                              </div>

                              {canRemove && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveMemberFromGroup(
                                      member.email,
                                      member.name
                                    )
                                  }
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "8px",
                                    border: "1px solid var(--sc-error-border)",
                                    background: "var(--sc-error-bg)",
                                    color: "var(--sc-error-text)",
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                    flexShrink: 0,
                                  }}
                                >
                                  {isMe ? "Leave" : "Remove"}
                                </button>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <small style={{ color: "var(--sc-text-muted)" }}>
                          No members listed yet.
                        </small>
                      )}
                    </div>

                    <div
                      style={{
                        borderTop: "1px solid var(--sc-border)",
                        paddingTop: "10px",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          fontSize: "12px",
                          color: "var(--sc-text-soft)",
                          marginBottom: "6px",
                        }}
                      >
                        + Add Member
                      </strong>
                      <input
                        type="text"
                        placeholder="Search registered student to add..."
                        value={addMemberSearch}
                        onChange={(e) => setAddMemberSearch(e.target.value)}
                        style={{
                          width: "100%",
                          boxSizing: "border-box",
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid var(--sc-border-strong)",
                          background: "var(--sc-surface)",
                          color: "var(--sc-text)",
                          fontSize: "12px",
                          marginBottom: "8px",
                        }}
                      />
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {members
                          .filter(
                            (m) =>
                              !(selectedChat.participants || []).includes(m.email)
                          )
                          .map((member) => (
                            <button
                              type="button"
                              key={member.id}
                              onClick={() => handleAddMemberToGroup(member)}
                              style={{
                                padding: "6px 10px",
                                borderRadius: "999px",
                                border: "1px solid var(--sc-border-strong)",
                                background: "var(--sc-surface)",
                                color: "var(--sc-accent-text)",
                                fontSize: "12px",
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              + {member.name}
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="chat-messages">
                  <div className="chat-date-divider">
                    <span>Conversation</span>
                  </div>

                  {selectedChat.messages.map((msg) => {
                    const isMine =
                      msg.senderEmail && currentUser?.email
                        ? msg.senderEmail === currentUser.email
                        : msg.sent;

                    return (
                      <div
                        key={msg.id}
                        className={`chat-message-row ${
                          isMine ? "sent" : "received"
                        }`}
                      >
                        <div className="chat-message-bubble">
                          {!isMine && msg.sender && (
                            <small
                              style={{
                                display: "block",
                                fontWeight: 700,
                                marginBottom: "3px",
                                opacity: 0.8,
                              }}
                            >
                              {msg.sender}
                            </small>
                          )}
                          {msg.attachment && (
                            <div className="chat-attachment-block">
                              {msg.attachment.contentType?.startsWith("image/") && (
                                <a
                                  href={resolveApiUrl(msg.attachment.url)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <img
                                    src={resolveApiUrl(msg.attachment.url)}
                                    alt={msg.attachment.fileName}
                                    className="chat-attachment-img"
                                  />
                                </a>
                              )}
                              <div className="chat-attachment-card">
                                <div style={{ minWidth: 0 }}>
                                  <span className="chat-attachment-name">
                                    📎 {msg.attachment.fileName}
                                  </span>
                                  <small style={{ marginTop: "2px", textAlign: "left" }}>
                                    {msg.attachment.fileType} · {msg.attachment.size}
                                  </small>
                                </div>
                                <div className="chat-attachment-actions">
                                  <a
                                    href={resolveApiUrl(msg.attachment.url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="chat-attachment-link"
                                  >
                                    Open
                                  </a>
                                  <a
                                    href={resolveApiUrl(msg.attachment.url, true)}
                                    download={msg.attachment.fileName}
                                    className="chat-attachment-link"
                                  >
                                    ↓
                                  </a>
                                </div>
                              </div>
                            </div>
                          )}
                          {msg.text && <p>{msg.text}</p>}
                          <small>{msg.time}</small>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {chatDragActive && (
                  <div className="chat-drag-banner">
                    Drop file here to attach (PDF, DOCX, PPT, Image, TXT, ZIP · Max 10 MB)
                  </div>
                )}

                {pendingFile && (
                  <div className="chat-pending-file">
                    <div className="chat-pending-file-meta">
                      {pendingPreviewUrl ? (
                        <img
                          src={pendingPreviewUrl}
                          alt={pendingFile.name}
                          className="chat-pending-thumb"
                        />
                      ) : (
                        <span className="chat-avatar" style={{ width: "36px", height: "36px", fontSize: "11px" }}>
                          {inferFileFormat(pendingFile)}
                        </span>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <strong>{pendingFile.name}</strong>
                        <small>{formatByteSize(pendingFile.size)} · Ready to send</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="chat-pending-remove"
                      onClick={() => handleSelectChatFile(null)}
                      aria-label="Remove attachment"
                    >
                      ✕ Remove
                    </button>
                  </div>
                )}

                <form className="chat-input-area" onSubmit={handleSend}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_EXTENSIONS}
                    onChange={handleChatFileInput}
                    style={{ display: "none" }}
                  />
                  <button
                    type="button"
                    className="chat-attach-btn"
                    onClick={() => {
                      if (!currentUser) {
                        alert("Please sign in to attach and send files in chat.");
                        return;
                      }
                      fileInputRef.current?.click();
                    }}
                    title="Attach file (PDF, DOCX, PPT, Image, ZIP)"
                    aria-label="Attach file"
                    disabled={sending}
                  >
                    📎
                  </button>
                  <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      pendingFile
                        ? "Add a caption (optional)..."
                        : "Type your message or drop a file..."
                    }
                  />
                  <button
                    type="submit"
                    disabled={(!message.trim() && !pendingFile) || sending}
                    aria-label="Send message"
                  >
                    ➤
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-welcome">
                <div className="chat-welcome-icon">✉</div>
                <span className="chat-eyebrow">CAMPUS COMMUNICATION</span>
                <h2>Your Messages</h2>
                <p>
                  Select a conversation from the left panel or click{" "}
                  <strong>+ New</strong> to search a member and start chatting.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default Chat;
