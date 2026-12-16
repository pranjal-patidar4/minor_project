import { useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  createConversation,
  fetchConversations,
  sendChatMessage,
  type Conversation,
} from "../lib/api";
import "./Chat.css";

type ChatProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
};

function Chat({ onLogout, onDashboard, onCampus, onCommunities }: ChatProps) {
  const [activeTab, setActiveTab] = useState<"direct" | "groups">("direct");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchConversations()
      .then(setConversations)
      .catch(() => setConversations([]))
      .finally(() => setLoading(false));
  }, []);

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

  const handleNewConversation = async () => {
    const name = window.prompt(
      `Enter ${activeTab === "groups" ? "group" : "student"} name:`
    );
    if (!name || !name.trim()) return;

    try {
      const created = await createConversation({
        name: name.trim(),
        type: activeTab,
        status: activeTab === "groups" ? "Group chat" : "Student",
      });
      setConversations((prev) => [...prev, created]);
      setSelectedId(created.id);
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Could not create conversation."
      );
    }
  };

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!message.trim() || !selectedChat || sending) return;

    const text = message.trim();
    setSending(true);
    try {
      const updated = await sendChatMessage(selectedChat.id, text);
      setConversations((previous) =>
        previous.map((chat) => (chat.id === updated.id ? updated : chat))
      );
      setMessage("");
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
        <header className="chat-header">
          <div>
            <span className="chat-eyebrow">STAY CONNECTED</span>
            <h1>Messages</h1>
            <p>Connect and communicate with your campus community.</p>
          </div>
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
                    : "Your chats in one place"}
                </p>
              </div>
              <button
                className="chat-new-button"
                type="button"
                onClick={handleNewConversation}
              >
                + New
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
                          "Start a conversation"}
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

          <section className="chat-conversation-panel">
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

                  <div className="chat-mobile-user">
                    <h3>{selectedChat.name}</h3>
                    <p>{selectedChat.status}</p>
                  </div>

                  <button type="button" className="chat-mobile-menu">
                    ⋮
                  </button>
                </div>

                <div className="chat-active-header">
                  <div className="chat-active-user">
                    <span className="chat-avatar">{selectedChat.initials}</span>
                    <div>
                      <h3>{selectedChat.name}</h3>
                      <p>{selectedChat.status}</p>
                    </div>
                  </div>
                  <span className="chat-header-menu">•••</span>
                </div>

                <div className="chat-messages">
                  <div className="chat-date-divider">
                    <span>Conversation</span>
                  </div>

                  {selectedChat.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`chat-message-row ${
                        msg.sent ? "sent" : "received"
                      }`}
                    >
                      <div className="chat-message-bubble">
                        <p>{msg.text}</p>
                        <small>{msg.time}</small>
                      </div>
                    </div>
                  ))}
                </div>

                <form className="chat-input-area" onSubmit={handleSend}>
                  <input
                    type="text"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type your message..."
                  />
                  <button
                    type="submit"
                    disabled={!message.trim() || sending}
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
                  Select a conversation from the left panel to view messages and
                  stay connected with your classmates.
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
