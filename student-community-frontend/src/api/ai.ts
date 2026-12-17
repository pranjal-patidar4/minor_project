export type ToolMode = "chat" | "explain" | "projects" | "quiz";

export type ProjectDifficulty = "beginner" | "intermediate" | "advanced";

interface AiApiResponse {
  ok?: unknown;
  answer?: unknown;
  error?: unknown;
}

const DEFAULT_AI_API_BASE_URL =
  typeof window !== "undefined"
    ? window.location.hostname.endsWith(".vercel.app")
      ? "/ai-proxy"
      : window.location.hostname === "pranjal-patidar4.github.io"
        ? "https://ai-chatbot-api-production-a1c19847.up.railway.app"
        : "http://127.0.0.1:5000"
    : "http://127.0.0.1:5000";

const AI_API_BASE_URL = (
  import.meta.env.VITE_AI_API_BASE_URL || DEFAULT_AI_API_BASE_URL
).replace(/\/+$/, "");

function parseAiError(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) {
    return undefined;
  }

  const record = payload as AiApiResponse;
  return typeof record.error === "string" && record.error.trim()
    ? record.error
    : undefined;
}

async function postAiRequest(
  endpoint: "chat" | "explain" | "projects" | "quiz",
  payload: Record<string, string>,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${AI_API_BASE_URL}/api/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      `Cannot connect to the AI chatbot backend (${AI_API_BASE_URL}). Make sure api.py is running.`,
    );
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      parseAiError(body) ?? `AI request failed with status ${response.status}.`,
    );
  }

  if (typeof body !== "object" || body === null) {
    throw new Error("The AI backend returned an invalid response.");
  }

  const record = body as AiApiResponse;
  if (record.ok !== true || typeof record.answer !== "string") {
    throw new Error(
      parseAiError(body) ?? "The AI backend did not return a valid answer.",
    );
  }

  return record.answer;
}

export function askAiChat(message: string): Promise<string> {
  return postAiRequest("chat", { message });
}

export function explainTopic(topic: string): Promise<string> {
  return postAiRequest("explain", { topic });
}

export function generateProjectIdeas(
  topic: string,
  level: ProjectDifficulty,
): Promise<string> {
  return postAiRequest("projects", { topic, level });
}

export function generateQuiz(topic: string): Promise<string> {
  return postAiRequest("quiz", { topic });
}
