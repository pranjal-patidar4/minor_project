export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "sc_access_token";

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  full_name?: string | null;
  college?: string | null;
  department?: string | null;
  year?: string | null;
  bio?: string | null;
  role: "member" | "admin";
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AuthResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
};

export type DashboardData = {
  stats: {
    communities: number;
    totalCommunities: number;
    messages: number;
    sharedFiles: number;
    announcements: number;
  };
  events: {
    id: number;
    title: string;
    date: string;
    location: string;
  }[];
  announcements: {
    id: number;
    title: string;
    tag: string;
    time: string;
  }[];
};

export type University = {
  id: number;
  name: string;
  short: string;
  location: string;
  type: string;
  color: string;
  description: string;
  filterCategory?: string;
  studentCount?: number;
};

export type Student = {
  id: number;
  name: string;
  initials: string;
  college: string;
  department: string;
  year: string;
  skills: string[];
  about?: string;
  github?: string;
  projects?: { name: string; tech: string }[];
  achievements?: string[];
};

export type DiscussionReply = {
  id: number;
  author: string;
  content: string;
  time: string;
};

export type CommunityDiscussion = {
  id: number;
  author: string;
  initials: string;
  time: string;
  title: string;
  content: string;
  repliesCount?: number;
  replies?: DiscussionReply[] | number;
  tag: string;
};

export type Community = {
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
  discussions: CommunityDiscussion[];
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

export type ChatMessage = {
  id: number;
  text: string;
  time: string;
  sent: boolean;
  sender?: string;
  senderEmail?: string | null;
};

export type ChatMember = {
  id: string;
  name: string;
  username: string;
  email: string;
  initials: string;
  college: string;
  department: string;
};

export type Conversation = {
  id: number;
  name: string;
  initials: string;
  type: "direct" | "groups";
  status: string;
  participants?: string[];
  messages: ChatMessage[];
};

export type CampusData = {
  universities: University[];
  communities: Community[];
  students: Student[];
};

export type UniversityDepartment = {
  name: string;
  studentCount: number;
  years: Record<string, number>;
  students: Student[];
};

export type UniversityDetail = University & {
  totalBranches: number;
  years: string[];
  yearCounts: Record<string, number>;
  totalStudentsInDirectory: number;
  departments: UniversityDepartment[];
  students: Student[];
};

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      `Cannot connect to backend server at ${API_BASE_URL}. Please start FastAPI (uvicorn app.main:app --reload).`
    );
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (data && typeof data === "object") {
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail) && data.detail.length > 0) {
        message = data.detail.map((err: { msg?: string }) => err.msg || "").filter(Boolean).join(", ") || message;
      } else if (typeof data.error === "string") {
        message = data.error;
      }
    }
    throw new Error(message);
  }

  return data as T;
}

export async function loginUser(email: string, password: string): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerUser(payload: {
  username: string;
  email: string;
  password: string;
  full_name?: string;
}): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return apiFetch<AuthUser>("/auth/me");
}

export async function fetchDashboard(): Promise<DashboardData> {
  return apiFetch<DashboardData>("/dashboard");
}

export async function fetchCampus(): Promise<CampusData> {
  return apiFetch<CampusData>("/campus");
}

export async function fetchCommunities(search = "", category = "All"): Promise<Community[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (category) params.set("category", category);
  const query = params.toString();
  return apiFetch<Community[]>(`/communities${query ? `?${query}` : ""}`);
}

export async function toggleJoinCommunity(communityId: number): Promise<Community> {
  return apiFetch<Community>(`/communities/${communityId}/join`, {
    method: "POST",
  });
}

export async function createCommunityDiscussion(
  communityId: number,
  payload: { title: string; content: string; tag: string }
): Promise<Community> {
  return apiFetch<Community>(`/communities/${communityId}/discussions`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function addDiscussionReply(
  communityId: number,
  discussionId: number,
  content: string
): Promise<Community> {
  return apiFetch<Community>(
    `/communities/${communityId}/discussions/${discussionId}/replies`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    }
  );
}

export async function fetchStudents(filters?: {
  search?: string;
  college?: string;
  department?: string;
  year?: string;
}): Promise<Student[]> {
  const params = new URLSearchParams();
  if (filters?.search) params.set("search", filters.search);
  if (filters?.college && filters.college !== "All Colleges") params.set("college", filters.college);
  if (filters?.department && filters.department !== "All Departments") params.set("department", filters.department);
  if (filters?.year && filters.year !== "All Years") params.set("year", filters.year);
  const query = params.toString();
  return apiFetch<Student[]>(`/students${query ? `?${query}` : ""}`);
}

export async function createStudentProfile(payload: {
  name: string;
  college: string;
  department: string;
  year: string;
  skills: string[];
  about?: string;
  github?: string;
}): Promise<Student> {
  return apiFetch<Student>("/students", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchUniversitiesWithStudents(): Promise<UniversityDetail[]> {
  return apiFetch<UniversityDetail[]>("/universities");
}

export async function fetchChatUsers(search = ""): Promise<ChatMember[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  const query = params.toString();
  return apiFetch<ChatMember[]>(`/chats/users${query ? `?${query}` : ""}`);
}

export async function fetchConversations(): Promise<Conversation[]> {
  return apiFetch<Conversation[]>("/chats");
}

export async function createConversation(payload: {
  name: string;
  type: "direct" | "groups";
  status?: string;
  participantEmail?: string;
  participantEmails?: string[];
}): Promise<Conversation> {
  return apiFetch<Conversation>("/chats", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function addGroupMembers(
  conversationId: number,
  participantEmails: string[]
): Promise<Conversation> {
  return apiFetch<Conversation>(`/chats/${conversationId}/members`, {
    method: "POST",
    body: JSON.stringify({ participantEmails }),
  });
}

export async function sendChatMessage(
  conversationId: number,
  text: string
): Promise<Conversation> {
  return apiFetch<Conversation>(`/chats/${conversationId}/messages`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export type StudyFile = {
  id: number;
  title: string;
  subject: string;
  fileType: string;
  size: string;
  description: string;
  url?: string;
  author: string;
  uploadedAt: string;
};

export type AnnouncementItem = {
  id: number;
  title: string;
  tag: string;
  time: string;
};

export type CampusEvent = {
  id: number;
  title: string;
  date: string;
  location: string;
};

export type AdminOverview = {
  counts: {
    users: number;
    students: number;
    communities: number;
    announcements: number;
    events: number;
    files: number;
  };
  users: AuthUser[];
  communities: Community[];
  announcements: AnnouncementItem[];
  events: CampusEvent[];
};

export async function updateCurrentUser(payload: {
  full_name?: string;
  college?: string;
  department?: string;
  year?: string;
  bio?: string;
}): Promise<AuthUser> {
  return apiFetch<AuthUser>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchFiles(search = "", subject = "All"): Promise<StudyFile[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (subject) params.set("subject", subject);
  const query = params.toString();
  return apiFetch<StudyFile[]>(`/files${query ? `?${query}` : ""}`);
}

export async function createFile(payload: {
  title: string;
  subject: string;
  fileType: string;
  size: string;
  description: string;
  url?: string;
}): Promise<StudyFile> {
  return apiFetch<StudyFile>("/files", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchAnnouncementsPage(): Promise<{
  announcements: AnnouncementItem[];
  events: CampusEvent[];
}> {
  return apiFetch<{ announcements: AnnouncementItem[]; events: CampusEvent[] }>(
    "/announcements"
  );
}

export async function createAnnouncement(payload: {
  title: string;
  tag: string;
}): Promise<AnnouncementItem> {
  return apiFetch<AnnouncementItem>("/announcements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createEvent(payload: {
  title: string;
  date: string;
  location: string;
}): Promise<CampusEvent> {
  return apiFetch<CampusEvent>("/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return apiFetch<AdminOverview>("/admin/overview");
}

export async function updateUserRole(
  userId: string,
  role: "member" | "admin"
): Promise<AuthUser> {
  return apiFetch<AuthUser>(`/admin/users/${userId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export type SeedDemoResponse = {
  status: string;
  inserted: Record<string, number>;
  totals: Record<string, number>;
};

export async function seedPresentationDemoData(): Promise<SeedDemoResponse> {
  return apiFetch<SeedDemoResponse>("/admin/seed-demo", {
    method: "POST",
  });
}
