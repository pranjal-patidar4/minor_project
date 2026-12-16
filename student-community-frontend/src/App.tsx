import { useEffect, useState } from "react";
import Dashboard from "./pages/Dashboard";
import CampusExplorer from "./pages/CampusExplorer";
import Communities from "./pages/Communities";
import Chat from "./pages/Chat";
import AIAssistant from "./pages/AIAssistant";
import StudentProfile, { type Student } from "./pages/StudentProfile";
import StudentDetail from "./pages/StudentDetail";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

function App() {
  const [currentPage, setCurrentPage] = useState<
    "dashboard" | "login" | "signup" | "campus" | "communities" | "chat" | "ai-assistant" | "profile" | "student-detail"
  >("dashboard");

  const [isGuest, setIsGuest] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  useEffect(() => {
    const openAIAssistant = () => setCurrentPage("ai-assistant");

    window.addEventListener("open-ai-assistant", openAIAssistant);

    return () => {
      window.removeEventListener("open-ai-assistant", openAIAssistant);
    };
  }, []);

  const handleLogout = () => {
    setIsGuest(false);
    setSelectedStudent(null);
    setCurrentPage("login");
  };

  // Keep the directory mounted so its search and filters are preserved.
  if (currentPage === "profile" || currentPage === "student-detail") {
    return (
      <>
        <StudentProfile
          isVisible={currentPage === "profile"}
          onViewStudent={(student) => {
            setSelectedStudent(student);
            setCurrentPage("student-detail");
          }}
          onLogout={handleLogout}
          onDashboard={() => setCurrentPage("dashboard")}
          onCampus={() => setCurrentPage("campus")}
          onCommunities={() => setCurrentPage("communities")}
          onChat={() => setCurrentPage("chat")}
          onProfile={() => setCurrentPage("profile")}
        />

        {currentPage === "student-detail" && selectedStudent && (
          <StudentDetail
            student={selectedStudent}
            onBack={() => setCurrentPage("profile")}
            onLogout={handleLogout}
            onDashboard={() => setCurrentPage("dashboard")}
            onCampus={() => setCurrentPage("campus")}
            onCommunities={() => setCurrentPage("communities")}
            onChat={() => setCurrentPage("chat")}
            onProfile={() => setCurrentPage("profile")}
          />
        )}
      </>
    );
  }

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