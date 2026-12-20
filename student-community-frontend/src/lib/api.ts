export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "sc_access_token";
const LOGIN_TIME_STORAGE_KEY = "sc_login_time";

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

export function getStoredLoginTime(): string | null {
  return sessionStorage.getItem(LOGIN_TIME_STORAGE_KEY);
}

export function setStoredLoginTime(isoTime: string | null): void {
  if (isoTime) {
    sessionStorage.setItem(LOGIN_TIME_STORAGE_KEY, isoTime);
  } else {
    sessionStorage.removeItem(LOGIN_TIME_STORAGE_KEY);
  }
}

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  full_name?: string | null;
  institutionType?: "college" | "school" | "professional" | string | null;
  college?: string | null;
  city?: string | null;
  state?: string | null;
  department?: string | null;
  year?: string | null;
  skills?: string[];
  bio?: string | null;
  profileCompleted?: boolean;
  role: "member" | "admin";
  adminColleges?: string[];
  adminCommunities?: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export function canManageTarget(
  user: AuthUser | null | undefined,
  targetType: "college" | "community" | undefined,
  targetName: string | undefined
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!targetName) return false;
  if (targetType === "college") {
    return (user.adminColleges || []).includes(targetName);
  }
  if (targetType === "community") {
    return (user.adminCommunities || []).includes(targetName);
  }
  return false;
}

export function isAnyAdmin(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === "admin" ||
    (user.adminColleges?.length ?? 0) > 0 ||
    (user.adminCommunities?.length ?? 0) > 0
  );
}

export type AuthResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
};

export type RegisterOtpResponse = {
  verification_required: true;
  email: string;
  message: string;
  expires_in_minutes: number;
  delivery: string;
};

export type RegisterResponse = AuthResponse | RegisterOtpResponse;

export function isOtpRequiredResponse(
  res: RegisterResponse
): res is RegisterOtpResponse {
  return "verification_required" in res && res.verification_required === true;
}

export type DashboardData = {
  stats: {
    communities: number;
    totalCommunities: number;
    messages: number;
    sharedFiles: number;
    announcements: number;
    students?: number;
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
    sourceType?: "college" | "community";
    sourceName?: string;
    author?: string;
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
  registeredStudentCount?: number;
  isOtherHub?: boolean;
  campusNames?: string[];
};

export type Student = {
  id: number;
  userId?: string | null;
  email?: string | null;
  isRegistered?: boolean;
  institutionType?: "college" | "school" | "professional" | string | null;
  name: string;
  initials: string;
  college: string;
  city?: string | null;
  state?: string | null;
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

export type ChatAttachment = {
  blobId: string;
  fileName: string;
  contentType: string;
  fileType: string;
  size: string;
  url: string;
};

export type ChatMessage = {
  id: number;
  text: string;
  time: string;
  sent: boolean;
  sender?: string;
  senderEmail?: string | null;
  attachment?: ChatAttachment | null;
};

export type ChatMember = {
  id: string;
  name: string;
  username: string;
  email: string;
  initials: string;
  college: string;
  department: string;
  city?: string;
  state?: string;
  year?: string;
  institutionType?: string;
};

export type ConversationParticipant = {
  email: string;
  name: string;
  initials: string;
};

export type Conversation = {
  id: number;
  name: string;
  initials: string;
  type: "direct" | "groups";
  status: string;
  createdBy?: string;
  createdByEmail?: string | null;
  participants?: string[];
  participantProfiles?: ConversationParticipant[];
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
  isJoined?: boolean;
  memberCount?: number;
  totalBranches: number;
  years: string[];
  yearCounts: Record<string, number>;
  registeredStudentCount?: number;
  totalStudentsInDirectory: number;
  departments: UniversityDepartment[];
  students: Student[];
};

const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504]);

export class ApiError extends Error {
  status?: number;
  isTransient: boolean;

  constructor(message: string, options?: { status?: number; isTransient?: boolean }) {
    super(message);
    this.name = "ApiError";
    this.status = options?.status;
    this.isTransient = options?.isTransient ?? false;
  }
}

let warmUpPromise: Promise<void> | null = null;
let lastWarmUpAt = 0;

/**
 * Pre-warms the backend (and MongoDB pool) while the user types credentials,
 * avoiding cold-start delays on the first Login/Signup click.
 */
export function warmUpBackend(): Promise<void> {
  const now = Date.now();
  if (warmUpPromise) {
    return warmUpPromise;
  }
  if (now - lastWarmUpAt < 30_000) {
    return Promise.resolve();
  }

  lastWarmUpAt = now;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  warmUpPromise = fetch(`${API_BASE_URL}/health/db`, {
    method: "GET",
    signal: controller.signal,
  })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      window.clearTimeout(timeoutId);
      warmUpPromise = null;
    });

  return warmUpPromise;
}

type ApiFetchOptions = RequestInit & {
  timeoutMs?: number;
};

async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;
  const token = getStoredToken();
  const headers = new Headers(fetchOptions.headers);
  if (!headers.has("Content-Type") && fetchOptions.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(
        `Server at ${API_BASE_URL} took too long to respond. Please try again.`,
        { isTransient: true }
      );
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Request was cancelled.", { isTransient: false });
    }
    throw new ApiError(
      `Cannot connect to backend server at ${API_BASE_URL}. Please start FastAPI (uvicorn app.main:app --reload).`,
      { isTransient: true }
    );
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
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
    throw new ApiError(message, {
      status: response.status,
      isTransient: TRANSIENT_HTTP_STATUSES.has(response.status),
    });
  }

  return data as T;
}

async function withTransientRetry<T>(
  operation: () => Promise<T>,
  options?: { maxRetries?: number; onRetry?: (attempt: number) => void }
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const shouldRetry =
        attempt < maxRetries &&
        err instanceof ApiError &&
        err.isTransient;
      if (!shouldRetry) {
        throw err;
      }
      options?.onRetry?.(attempt + 1);
      await new Promise((resolve) => window.setTimeout(resolve, 600 * (attempt + 1)));
    }
  }

  throw lastError;
}

export async function loginUser(
  email: string,
  password: string,
  options?: { onRetry?: (attempt: number) => void }
): Promise<AuthResponse> {
  return withTransientRetry(
    () =>
      apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        timeoutMs: 18000,
      }),
    { maxRetries: 2, onRetry: options?.onRetry }
  );
}

export async function registerUser(
  payload: {
    username: string;
    email: string;
    password: string;
    full_name?: string;
  },
  options?: { onRetry?: (attempt: number) => void }
): Promise<RegisterResponse> {
  return withTransientRetry(
    () =>
      apiFetch<RegisterResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
        timeoutMs: 22000,
      }),
    { maxRetries: 2, onRetry: options?.onRetry }
  );
}

export async function verifyEmailOtp(
  email: string,
  otp: string
): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ email, otp }),
  });
}

export async function resendEmailOtp(
  email: string
): Promise<RegisterOtpResponse> {
  return apiFetch<RegisterOtpResponse>("/auth/resend-otp", {
    method: "POST",
    body: JSON.stringify({ email }),
    timeoutMs: 20000,
  });
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return apiFetch<AuthUser>("/auth/me");
}

export async function fetchDashboard(): Promise<DashboardData> {
  return withTransientRetry(() => apiFetch<DashboardData>("/dashboard"), {
    maxRetries: 2,
  });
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

export async function toggleJoinUniversity(universityId: number): Promise<{
  id: number;
  name: string;
  isJoined: boolean;
  memberCount: number;
}> {
  return apiFetch<{
    id: number;
    name: string;
    isJoined: boolean;
    memberCount: number;
  }>(`/universities/${universityId}/join`, {
    method: "POST",
  });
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

export async function removeGroupMember(
  conversationId: number,
  participantEmail: string
): Promise<Conversation> {
  return apiFetch<Conversation>(`/chats/${conversationId}/members/remove`, {
    method: "POST",
    body: JSON.stringify({ participantEmail }),
  });
}

export async function sendChatMessage(
  conversationId: number,
  text: string,
  attachment?: ChatAttachment | null
): Promise<Conversation> {
  return apiFetch<Conversation>(`/chats/${conversationId}/messages`, {
    method: "POST",
    timeoutMs: 30000,
    body: JSON.stringify({ text, ...(attachment ? { attachment } : {}) }),
  });
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type UploadedFileBlob = {
  blobId: string;
  fileName: string;
  contentType: string;
  fileType: string;
  size: string;
  sizeBytes: number;
  url: string;
};

export function resolveApiUrl(url?: string, download = false): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  const isInternalBlob = trimmed.startsWith("/files/blob/");
  const resolved = trimmed.startsWith("/") ? `${API_BASE_URL}${trimmed}` : trimmed;
  if (download && isInternalBlob) {
    return resolved.includes("?") ? `${resolved}&download=1` : `${resolved}?download=1`;
  }
  return resolved;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function inferFileFormat(file: File): string {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".doc") || lower.endsWith(".docx")) return "DOCX";
  if (lower.endsWith(".ppt") || lower.endsWith(".pptx")) return "PPT";
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return "TXT";
  if (lower.endsWith(".csv")) return "CSV";
  if (lower.endsWith(".zip") || lower.endsWith(".rar")) return "ZIP";
  if (
    file.type.startsWith("image/") ||
    [".png", ".jpg", ".jpeg", ".webp", ".gif"].some((ext) => lower.endsWith(ext))
  ) {
    return "IMAGE";
  }
  return "FILE";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file contents."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read selected file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadDeviceFile(file: File): Promise<UploadedFileBlob> {
  if (file.size === 0) {
    throw new Error("Selected file is empty.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File is larger than the 10 MB upload limit.");
  }
  const dataBase64 = await readFileAsDataUrl(file);
  return apiFetch<UploadedFileBlob>("/files/upload", {
    method: "POST",
    timeoutMs: 60000,
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      dataBase64,
    }),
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
  sourceType?: "college" | "community";
  sourceName?: string;
  uploadedAt: string;
};

export type AnnouncementItem = {
  id: number;
  title: string;
  tag: string;
  sourceType?: "college" | "community";
  sourceName?: string;
  author?: string;
  time: string;
};

export type CampusEvent = {
  id: number;
  title: string;
  date: string;
  location: string;
  sourceType?: "college" | "community";
  sourceName?: string;
};

export type UploadRequestItem = {
  id: number;
  requestType: "file" | "announcement" | "join" | "create_community" | "create_university";
  targetType: "college" | "community";
  targetName: string;
  status: "pending" | "approved" | "rejected";
  title: string;
  subject?: string;
  fileType?: string;
  size?: string;
  description?: string;
  url?: string;
  tag?: string;
  category?: string;
  short?: string;
  location?: string;
  orgType?: string;
  filterCategory?: string;
  requestedBy: string;
  requestedByEmail: string;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
};

export type AdminOverview = {
  visibleScope?: "all" | "scoped" | "none";
  counts: {
    users: number;
    students: number;
    communities: number;
    announcements: number;
    events: number;
    files: number;
    pendingRequests?: number;
  };
  users: AuthUser[];
  communities: Community[];
  universities?: UniversityDetail[];
  announcements: AnnouncementItem[];
  events: CampusEvent[];
  requests?: UploadRequestItem[];
};

export async function updateCurrentUser(payload: {
  full_name?: string;
  institutionType?: "college" | "school" | "professional";
  college?: string;
  city?: string;
  state?: string;
  department?: string;
  year?: string;
  skills?: string[];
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
  sourceType?: "college" | "community";
  sourceName?: string;
}): Promise<StudyFile> {
  return apiFetch<StudyFile>("/files", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteFile(fileId: number): Promise<{ status: string }> {
  return apiFetch<{ status: string }>(`/files/${fileId}`, {
    method: "DELETE",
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
  sourceType?: "college" | "community";
  sourceName?: string;
}): Promise<AnnouncementItem> {
  return apiFetch<AnnouncementItem>("/announcements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteAnnouncement(
  announcementId: number
): Promise<{ status: string }> {
  return apiFetch<{ status: string }>(`/announcements/${announcementId}`, {
    method: "DELETE",
  });
}

export async function createEvent(payload: {
  title: string;
  date: string;
  location: string;
  sourceType?: "college" | "community";
  sourceName?: string;
}): Promise<CampusEvent> {
  return apiFetch<CampusEvent>("/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteEvent(eventId: number): Promise<{ status: string }> {
  return apiFetch<{ status: string }>(`/events/${eventId}`, {
    method: "DELETE",
  });
}

export async function fetchUploadRequests(
  requestType:
    | "all"
    | "file"
    | "announcement"
    | "join"
    | "create_community"
    | "create_university" = "all"
): Promise<UploadRequestItem[]> {
  const params = new URLSearchParams();
  if (requestType !== "all") params.set("request_type", requestType);
  const query = params.toString();
  return apiFetch<UploadRequestItem[]>(`/requests${query ? `?${query}` : ""}`);
}

export async function submitUploadRequest(payload: {
  requestType: "file" | "announcement" | "join" | "create_community" | "create_university";
  targetType: "college" | "community";
  targetName: string;
  title: string;
  subject?: string;
  fileType?: string;
  size?: string;
  description?: string;
  url?: string;
  tag?: string;
  category?: string;
  short?: string;
  location?: string;
  orgType?: string;
  filterCategory?: string;
}): Promise<UploadRequestItem> {
  return apiFetch<UploadRequestItem>("/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createCommunity(payload: {
  name: string;
  category: string;
  short?: string;
  description?: string;
}): Promise<{ community: Community; user: AuthUser }> {
  return apiFetch<{ community: Community; user: AuthUser }>("/communities", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createUniversity(payload: {
  name: string;
  short?: string;
  location: string;
  type: string;
  filterCategory?: string;
  description?: string;
}): Promise<{ university: University; user: AuthUser }> {
  return apiFetch<{ university: University; user: AuthUser }>("/universities", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function reviewUploadRequest(
  requestId: number,
  action: "approve" | "reject",
  reviewNote = ""
): Promise<{ request: UploadRequestItem; published: StudyFile | AnnouncementItem | null }> {
  return apiFetch<{ request: UploadRequestItem; published: StudyFile | AnnouncementItem | null }>(
    `/requests/${requestId}/review`,
    {
      method: "POST",
      body: JSON.stringify({ action, reviewNote }),
    }
  );
}

export async function cleanupFakeContent(): Promise<{
  status: string;
  removed: Record<string, number>;
}> {
  return apiFetch<{ status: string; removed: Record<string, number> }>(
    "/admin/cleanup-fake-content",
    { method: "POST" }
  );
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

export async function updateUserAdminScopes(
  userId: string,
  payload: { adminColleges: string[]; adminCommunities: string[] }
): Promise<AuthUser> {
  return apiFetch<AuthUser>(`/admin/users/${userId}/scopes`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminUser(
  userId: string
): Promise<{ status: string; id: string; email: string }> {
  return apiFetch<{ status: string; id: string; email: string }>(
    `/admin/users/${userId}`,
    { method: "DELETE" }
  );
}

export type AdminMemberSummary = {
  id: string;
  name: string;
  username: string;
  email: string;
  initials: string;
  role: "member" | "admin";
  isSuperAdmin: boolean;
  adminColleges: string[];
  adminCommunities: string[];
};

export async function fetchAdminMembers(): Promise<AdminMemberSummary[]> {
  return apiFetch<AdminMemberSummary[]>("/admins/members");
}

export async function manageTargetAdmin(payload: {
  targetType: "college" | "community";
  targetName: string;
  userEmail: string;
  action: "add" | "remove";
}): Promise<AuthUser> {
  return apiFetch<AuthUser>("/admins/manage", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type UserNotification = {
  id: number;
  recipientEmail: string;
  category: "admin" | "request" | "incoming_request" | "file" | "announcement" | "event" | "chat" | string;
  title: string;
  message: string;
  actor?: string | null;
  targetType?: string | null;
  targetName?: string | null;
  linkPage?: string | null;
  read: boolean;
  createdAt: string;
};

export type NotificationSummary = {
  unreadNotifications: number;
  pendingActionRequests: number;
  totalBadge: number;
};

export async function fetchNotifications(): Promise<UserNotification[]> {
  return apiFetch<UserNotification[]>("/notifications");
}

export async function fetchNotificationsSummary(): Promise<NotificationSummary> {
  return apiFetch<NotificationSummary>("/notifications/summary");
}

export async function markNotificationRead(notificationId: number): Promise<{ status: string }> {
  return apiFetch<{ status: string }>(`/notifications/${notificationId}/read`, {
    method: "POST",
  });
}

export async function markAllNotificationsRead(): Promise<{ status: string }> {
  return apiFetch<{ status: string }>("/notifications/read-all", {
    method: "POST",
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
