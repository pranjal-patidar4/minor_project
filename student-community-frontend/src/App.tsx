import { useEffect, useState } from "react";
import Dashboard from "./pages/Dashboard";
import CampusExplorer from "./pages/CampusExplorer";
import Communities from "./pages/Communities";
import Chat from "./pages/Chat";
import AIAssistant from "./pages/AIAssistant";
import StudentProfile from "./pages/StudentProfile";
import StudentDetail from "./pages/StudentDetail";
import Universities from "./pages/Universities";
import FilesNotes from "./pages/FilesNotes";
import Announcements from "./pages/Announcements";
import Notifications from "./pages/Notifications";
import AdminPanel from "./pages/AdminPanel";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import CompleteProfile from "./pages/CompleteProfile";
import {
  fetchCurrentUser,
  getStoredLoginTime,
  getStoredToken,
  setStoredLoginTime,
  setStoredToken,
  type AuthUser,
  type Student,
} from "./lib/api";
import { getStoredTheme, setStoredTheme, type ThemeMode } from "./lib/theme";

type Page =
  | "dashboard"
  | "login"
  | "signup"
  | "campus"
  | "universities"
  | "communities"
  | "chat"
  | "files"
  | "announcements"
  | "notifications"
  | "admin"
  | "settings"
  | "ai-assistant"
  | "profile"
  | "complete-profile"
  | "student-detail";

function App() {
  const [currentPage, setCurrentPage] = useState<Page>(() =>
    getStoredToken() ? "dashboard" : "login"
  );
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [studentBackPage, setStudentBackPage] = useState<"profile" | "universities">("profile");
  const [selectedUniversityId, setSelectedUniversityId] = useState<number | null>(null);
  const [isOnboardingProfile, setIsOnboardingProfile] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());

  const handleThemeChange = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    setStoredTheme(nextTheme);
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    fetchCurrentUser()
      .then((user) => {
        setCurrentUser(user);
        setIsGuest(false);
        if (!getStoredLoginTime()) {
          setStoredLoginTime(new Date().toISOString());
        }
      })
      .catch(() => {
        setStoredToken(null);
        setStoredLoginTime(null);
        setCurrentUser(null);
        setCurrentPage("login");
      });
  }, []);

  useEffect(() => {
    const openAIAssistant = () => setCurrentPage("ai-assistant");
    const navigatePage = (event: Event) => {
      const page = (event as CustomEvent<Page>).detail;
      if (page) setCurrentPage(page);
    };
    const openUniversity = (event: Event) => {
      const uniId = (event as CustomEvent<number>).detail;
      if (uniId) setSelectedUniversityId(uniId);
      setCurrentPage("universities");
    };

    window.addEventListener("open-ai-assistant", openAIAssistant);
    window.addEventListener("navigate-page", navigatePage);
    window.addEventListener("open-university", openUniversity);

    return () => {
      window.removeEventListener("open-ai-assistant", openAIAssistant);
      window.removeEventListener("navigate-page", navigatePage);
      window.removeEventListener("open-university", openUniversity);
    };
  }, []);

  const handleAuthSuccess = (token: string, user: AuthUser, isNewSignup = false) => {
    setStoredToken(token);
    setStoredLoginTime(new Date().toISOString());
    setCurrentUser(user);
    setIsGuest(false);
    if (isNewSignup) {
      setIsOnboardingProfile(true);
      setCurrentPage("complete-profile");
    } else {
      setIsOnboardingProfile(false);
      setCurrentPage("dashboard");
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    setStoredLoginTime(null);
    setCurrentUser(null);
    setIsGuest(false);
    setIsOnboardingProfile(false);
    setSelectedStudent(null);
    setCurrentPage("login");
  };

  if (currentPage === "complete-profile") {
    return (
      <CompleteProfile
        currentUser={currentUser}
        isOnboarding={isOnboardingProfile}
        onCompleted={(updatedUser) => {
          setCurrentUser(updatedUser);
          if (isOnboardingProfile) {
            setIsOnboardingProfile(false);
            setCurrentPage("dashboard");
          }
        }}
        onSkip={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("dashboard");
        }}
        onLogout={handleLogout}
        onDashboard={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("dashboard");
        }}
        onCampus={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("campus");
        }}
        onCommunities={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("communities");
        }}
        onChat={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("chat");
        }}
        onProfile={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("profile");
        }}
      />
    );
  }

  // Keep the directory mounted so its search and filters are preserved.
  if (currentPage === "profile" || currentPage === "student-detail") {
    return (
      <>
        <StudentProfile
          isVisible={currentPage === "profile"}
          currentUser={currentUser}
          isGuest={isGuest}
          onEditMyProfile={() => {
            setIsOnboardingProfile(false);
            setCurrentPage("complete-profile");
          }}
          onViewStudent={(student) => {
            setSelectedStudent(student);
            setStudentBackPage("profile");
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
            onBack={() => setCurrentPage(studentBackPage)}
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
          setStoredToken(null);
          setStoredLoginTime(null);
          setCurrentUser(null);
          setIsGuest(true);
          setCurrentPage("dashboard");
        }}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (currentPage === "signup") {
    return (
      <Signup
        onLogin={() => setCurrentPage("login")}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (currentPage === "campus") {
    return (
      <CampusExplorer
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        isGuest={isGuest}
        currentUser={currentUser}
        onUserUpdated={setCurrentUser}
      />
    );
  }

  if (currentPage === "universities") {
    return (
      <Universities
        initialUniversityId={selectedUniversityId}
        onBackToCampus={() => setCurrentPage("campus")}
        onViewStudent={(student) => {
          setSelectedStudent(student);
          setStudentBackPage("universities");
          setCurrentPage("student-detail");
        }}
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        onEditMyProfile={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("complete-profile");
        }}
        currentUser={currentUser}
        isGuest={isGuest}
        onUserUpdated={setCurrentUser}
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
        currentUser={currentUser}
        onUserUpdated={setCurrentUser}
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
        currentUser={currentUser}
      />
    );
  }

  if (currentPage === "files") {
    return (
      <FilesNotes
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        currentUser={currentUser}
        isGuest={isGuest}
      />
    );
  }

  if (currentPage === "announcements") {
    return (
      <Announcements
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        currentUser={currentUser}
        isGuest={isGuest}
      />
    );
  }

  if (currentPage === "notifications") {
    return (
      <Notifications
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        currentUser={currentUser}
        isGuest={isGuest}
      />
    );
  }

  if (currentPage === "admin") {
    return (
      <AdminPanel
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        currentUser={currentUser}
        isGuest={isGuest}
        onUserUpdated={setCurrentUser}
      />
    );
  }

  if (currentPage === "settings") {
    return (
      <Settings
        onLogout={handleLogout}
        onDashboard={() => setCurrentPage("dashboard")}
        onCampus={() => setCurrentPage("campus")}
        onCommunities={() => setCurrentPage("communities")}
        onChat={() => setCurrentPage("chat")}
        onProfile={() => setCurrentPage("profile")}
        currentUser={currentUser}
        isGuest={isGuest}
        theme={theme}
        onThemeChange={handleThemeChange}
        onUserUpdated={setCurrentUser}
        onEditMyProfile={() => {
          setIsOnboardingProfile(false);
          setCurrentPage("complete-profile");
        }}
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
      onAIClick={() => setCurrentPage("ai-assistant")}
      currentUser={currentUser}
      isGuest={isGuest}
    />
  );
}

export default App;
