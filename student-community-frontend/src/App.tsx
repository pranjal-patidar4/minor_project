import { useEffect, useState } from "react";
import Dashboard from "./pages/Dashboard";
import CampusExplorer from "./pages/CampusExplorer";
import Communities from "./pages/Communities";
import Chat from "./pages/Chat";
import AIAssistant from "./pages/AIAssistant";
import StudentProfile from "./pages/StudentProfile";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

function App() {
  const [currentPage, setCurrentPage] = useState<
    "dashboard" | "login" | "signup" | "campus" | "communities" | "chat" | "ai-assistant" | "profile"
  >("dashboard");

  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    const openAIAssistant = () => setCurrentPage("ai-assistant");

    window.addEventListener("open-ai-assistant", openAIAssistant);

    return () => {
      window.removeEventListener("open-ai-assistant", openAIAssistant);
    };
  }, []);

  const handleLogout = () => {
    setIsGuest(false);
    setCurrentPage("login");
  };

  if (currentPage === "login") {
    return (
      <Login
        onSignup={() => setCurrentPage("signup")}
        onGuest={() => {
          setIsGuest(true);
          setCurrentPage("dashboard");
        }}
      />
    );
  }

  if (currentPage === "signup") {
    return <Signup onLogin={() => setCurrentPage("login")} />;
  }

  if (currentPage === "campus") {
    return (
      <CampusExplorer
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        isGuest={isGuest}
      />
    );
  }

  if (currentPage === "communities") {
    return (
      <Communities
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onChat={() => setCurrentPage("chat")}
        isGuest={isGuest}
      />
    );
  }

  if (currentPage === "chat") {
    return (
      <Chat
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
      />
    );
  }

  if (currentPage === "ai-assistant") {
    return (
      <AIAssistant
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
      />
    );
  }

  if (currentPage === "profile") {
    return (
      <StudentProfile
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
      />
    );
  }

  return (
    <Dashboard
      onLogout={handleLogout}
      onCampusClick={() => setCurrentPage("campus")}
      onCommunitiesClick={() => setCurrentPage("communities")}
      onChatClick={() => setCurrentPage("chat")}
      onProfileClick={() => setCurrentPage("profile")}
    />
  );
}

export default App;