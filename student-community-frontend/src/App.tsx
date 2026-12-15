import { useState } from "react";
import Dashboard from "./pages/Dashboard";
import CampusExplorer from "./pages/CampusExplorer";
import Communities from "./pages/Communities";
import Chat from "./pages/Chat";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

function App() {
  const [currentPage, setCurrentPage] = useState<
    "dashboard" | "login" | "signup" | "campus" | "communities" | "chat"
  >("dashboard");

  const [isGuest, setIsGuest] = useState(false);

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
        onChat={() => setCurrentPage("chat") }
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

  return (
    <Dashboard
      onLogout={handleLogout}
      onCampusClick={() => setCurrentPage("campus")}
      onCommunitiesClick={() => setCurrentPage("communities")}
      onChatClick={() =>  setCurrentPage("chat")}
    />
  );
}

export default App;