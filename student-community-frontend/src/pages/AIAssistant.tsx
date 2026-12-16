import { useEffect, useRef, useState } from "react";
import Sidebar from "../components/Sidebar";
import {
  askAiChat,
  explainTopic,
  generateProjectIdeas,
  generateQuiz,
  type ProjectDifficulty,
  type ToolMode,
} from "../api/ai";
import "./AIAssistant.css";

type AIAssistantProps = {
  onLogout: () => void;
  onDashboard: () => void;
  onCampus: () => void;
  onCommunities: () => void;
  onChat: () => void;
};

type Message = {
  id: number;
  text: string;
  sender: "user" | "assistant";
  tool: ToolMode;
  isError?: boolean;
};

function AIAssistant({
  onLogout,
  onDashboard,
  onCampus,
  onCommunities,
  onChat,
}: AIAssistantProps) {
  const [activeTool, setActiveTool] = useState<ToolMode>("chat");
  const [message, setMessage] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("Beginner");
  const [messages, setMessages] = useState<Message[]>([]);
  const [showTools, setShowTools] = useState(false);
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const toolTitles: Record<ToolMode, string> = {
    chat: "AI Chat",
    explain: "Topic Explanation",
    projects: "Project Ideas",
    quiz: "Quiz Generator",
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleToolChange = (tool: ToolMode) => {
    setActiveTool(tool);
    setNotice("");
    setShowTools(false);
  };

  const handleSend = async () => {
    if (isLoading) {
      return;
    }

    const currentTool = activeTool;
    const text = currentTool === "chat" ? message.trim() : topic.trim();

    if (!text) {
      setNotice("Please enter your question or topic first.");
      return;
    }

    const userMessageId = Date.now();
    setMessages((previous) => [
      ...previous,
      { id: userMessageId, text, sender: "user", tool: currentTool },
    ]);

    setMessage("");
    setTopic("");
    setNotice("");
    setIsLoading(true);

    try {
      let answer: string;
      if (currentTool === "chat") {
        answer = await askAiChat(text);
      } else if (currentTool === "explain") {
        answer = await explainTopic(text);
      } else if (currentTool === "projects") {
        answer = await generateProjectIdeas(
          text,
          difficulty.toLowerCase() as ProjectDifficulty,
        );
      } else {
        answer = await generateQuiz(text);
      }

      setMessages((previous) => [
        ...previous,
        {
          id: userMessageId + 1,
          text: answer,
          sender: "assistant",
          tool: currentTool,
        },
      ]);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Something went wrong while contacting the AI chatbot.";
      setNotice(errorMessage);
      setMessages((previous) => [
        ...previous,
        {
          id: userMessageId + 1,
          text: errorMessage,
          sender: "assistant",
          tool: currentTool,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const userHistory = messages.filter((item) => item.sender === "user");

  return (
    <div className="ai-app">
      <Sidebar
        onLogout={onLogout}
        onDashboardClick={onDashboard}
        onCampusClick={onCampus}
        onCommunitiesClick={onCommunities}
        onChatClick={onChat}
        activePage="ai-assistant"
      />

      <main className="ai-workspace">
        <header className="ai-topbar">
          <div className="ai-topbar-left">
            <button
              className="ai-mobile-tools-button"
              onClick={() => setShowTools(!showTools)}
              aria-label="Toggle AI tools"
            >
              ☰
            </button>

            <div>
              <h1>AI Workspace</h1>
              <p>Your personal learning assistant</p>
            </div>
          </div>

          <div className="ai-status">
            <span className="ai-status-dot"></span>
            AI Assistant
          </div>
        </header>

        <div className="ai-workspace-body">
          {showTools && (
            <button
              className="ai-tools-overlay"
              aria-label="Close tools"
              onClick={() => setShowTools(false)}
            />
          )}

          <aside className={`ai-tools-panel ${showTools ? "show" : ""}`}>
            <div className="ai-tools-heading">
              <h2>AI Tools</h2>
              <button
                className="ai-close-tools"
                onClick={() => setShowTools(false)}
                aria-label="Close tools"
              >
                ×
              </button>
            </div>

            <button
              className="ai-new-chat"
              onClick={() => {
                setMessages([]);
                setNotice("");
                setActiveTool("chat");
                setShowTools(false);
              }}
            >
              + New Chat
            </button>

            <p className="ai-section-label">TOOLS</p>

            <button
              className={`ai-tool-item ${activeTool === "chat" ? "active" : ""}`}
              onClick={() => handleToolChange("chat")}
            >
              <span>✧</span> AI Chat
            </button>

            <button
              className={`ai-tool-item ${activeTool === "explain" ? "active" : ""}`}
              onClick={() => handleToolChange("explain")}
            >
              <span>📖</span> Topic Explanation
            </button>

            <button
              className={`ai-tool-item ${activeTool === "projects" ? "active" : ""}`}
              onClick={() => handleToolChange("projects")}
            >
              <span>💡</span> Project Ideas
            </button>

            <button
              className={`ai-tool-item ${activeTool === "quiz" ? "active" : ""}`}
              onClick={() => handleToolChange("quiz")}
            >
              <span>📝</span> Quiz Generator
            </button>

            <div className="ai-history">
              <p className="ai-section-label">CHAT HISTORY</p>
              {userHistory.length === 0 ? (
                <p className="ai-empty-history">No recent conversations</p>
              ) : (
                userHistory.slice(-5).map((item) => (
                  <button
                    className="ai-history-item"
                    key={item.id}
                    onClick={() => setShowTools(false)}
                  >
                    {item.text}
                  </button>
                ))
              )}
            </div>

            <div className="ai-tools-footer">
              <span>✧</span> Student AI Assistant
            </div>
          </aside>

          <section className="ai-chat-area">
            <div className="ai-chat-heading">
              <div>
                <h2>{toolTitles[activeTool]}</h2>
                <p>
                  {activeTool === "chat" &&
                    "Ask questions and learn something new."}
                  {activeTool === "explain" &&
                    "Understand difficult topics in simple language."}
                  {activeTool === "projects" &&
                    "Discover project ideas for your next assignment."}
                  {activeTool === "quiz" &&
                    "Test your knowledge with a topic-based quiz."}
                </p>
              </div>
            </div>

            <div className="ai-conversation">
              {messages.length === 0 ? (
                <div className="ai-welcome">
                  <div className="ai-welcome-icon">✧</div>
                  <h2>How can I help you today?</h2>
                  <p>
                    Choose an AI tool or enter your question to get started.
                  </p>

                  <div className="ai-suggestion-grid">
                    <button onClick={() => handleToolChange("explain")}>
                      <span>📖</span>
                      <strong>Explain a topic</strong>
                      <small>Understand concepts easily</small>
                    </button>

                    <button onClick={() => handleToolChange("projects")}>
                      <span>💡</span>
                      <strong>Generate project ideas</strong>
                      <small>Find ideas for your next project</small>
                    </button>

                    <button onClick={() => handleToolChange("quiz")}>
                      <span>📝</span>
                      <strong>Create a quiz</strong>
                      <small>Practice your knowledge</small>
                    </button>

                    <button onClick={() => handleToolChange("chat")}>
                      <span>✧</span>
                      <strong>Ask anything</strong>
                      <small>Start a new conversation</small>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ai-message-list">
                  {messages.map((item) => (
                    <div
                      className={`ai-user-message ${
                        item.sender === "assistant" ? "ai-assistant-message" : ""
                      } ${item.isError ? "ai-error-message" : ""}`}
                      key={item.id}
                    >
                      <div
                        className={
                          item.sender === "user"
                            ? "ai-user-avatar"
                            : "ai-assistant-avatar"
                        }
                      >
                        {item.sender === "user" ? "You" : "✧"}
                      </div>
                      <div className="ai-message-content">
                        <div className="ai-message-header">
                          <strong>
                            {item.sender === "user" ? "You" : "AI Assistant"}
                          </strong>
                          <span className="ai-tool-badge">
                            {toolTitles[item.tool]}
                          </span>
                        </div>
                        <p>{item.text}</p>
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="ai-user-message ai-assistant-message">
                      <div className="ai-assistant-avatar">✧</div>
                      <div className="ai-message-content">
                        <strong>AI Assistant</strong>
                        <p className="ai-thinking">Thinking...</p>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            <div className="ai-composer-area">
              {notice && (
                <div className="ai-notice">{notice}</div>
              )}

              {activeTool === "projects" && (
                <div className="ai-difficulty">
                  <label htmlFor="ai-difficulty">Project difficulty</label>
                  <select
                    id="ai-difficulty"
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                  >
                    <option>Beginner</option>
                    <option>Intermediate</option>
                    <option>Advanced</option>
                  </select>
                </div>
              )}

              <div className="ai-composer">
                <textarea
                  value={activeTool === "chat" ? message : topic}
                  onChange={(event) =>
                    activeTool === "chat"
                      ? setMessage(event.target.value)
                      : setTopic(event.target.value)
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={
                    activeTool === "chat"
                      ? "Ask anything..."
                      : activeTool === "explain"
                      ? "Enter the topic you want explained..."
                      : activeTool === "projects"
                      ? `Enter a topic for ${difficulty.toLowerCase()} project ideas...`
                      : "Enter a topic for your quiz..."
                  }
                  rows={2}
                  disabled={isLoading}
                />

                <button
                  className="ai-send-button"
                  onClick={() => void handleSend()}
                  aria-label="Send message"
                  disabled={isLoading}
                >
                  {isLoading ? "…" : "➤"}
                </button>
              </div>

              <p className="ai-composer-hint">
                Press Enter to send · Connected to Student AI Chatbot API
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default AIAssistant;
