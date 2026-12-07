import { useState } from "react";
import Dashboard from "./pages/Dashboard";
import CampusExplorer from "./pages/CampusExplorer";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

function App() {
  const [currentPage, setCurrentPage] = useState<
    "dashboard" | "login" | "signup" | "campus"
  >("dashboard");

  const [isGuest, setIsGuest] = useState(false);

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
    return (
      <Signup onLogin={() => setCurrentPage("login")} />
    );
  }

  if (currentPage === "campus") {
    return (
      <CampusExplorer
        onLogout={() => {
          setIsGuest(false);
          setCurrentPage("login");
        }}
        onDashboard={() => setCurrentPage("dashboard")}
        isGuest={isGuest}
      />
    );
  }

  return (
    <Dashboard
      onLogout={() => {
        setIsGuest(false);
        setCurrentPage("login");
      }}
      onCampusClick={() => setCurrentPage("campus")}
    />
  );
}

export default App;