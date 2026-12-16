from fastapi import APIRouter
from starlette.concurrency import run_in_threadpool

from app.schemas.platform import (
    ChatAIRequest,
    ExplainAIRequest,
    ProjectsAIRequest,
    QuizAIRequest,
)
from features import explain_topic, generate_project_ideas, generate_quiz
from gemini_client import ask_gemini

router = APIRouter(prefix="/ai", tags=["AI Assistant"])


def _format_ai_response(text: str) -> dict[str, str | bool]:
    if text.startswith("Error:"):
        return {"ok": False, "error": text}
    return {"ok": True, "answer": text}


@router.post("/chat", summary="Ask the student AI assistant a question")
async def ai_chat(payload: ChatAIRequest) -> dict[str, str | bool]:
    prompt = (
        "You are a helpful, concise student learning assistant. "
        "Answer clearly in plain text without markdown symbols like ** or ###.\n\n"
        f"Student question: {payload.message.strip()}"
    )
    result = await run_in_threadpool(ask_gemini, prompt)
    return _format_ai_response(result)


@router.post("/explain", summary="Explain a topic in simple language")
async def ai_explain(payload: ExplainAIRequest) -> dict[str, str | bool]:
    result = await run_in_threadpool(explain_topic, payload.topic.strip())
    return _format_ai_response(result)


@router.post("/projects", summary="Generate project ideas for a topic and level")
async def ai_projects(payload: ProjectsAIRequest) -> dict[str, str | bool]:
    result = await run_in_threadpool(
        generate_project_ideas, payload.topic.strip(), payload.level
    )
    return _format_ai_response(result)


@router.post("/quiz", summary="Generate 5 practice MCQs for a topic")
async def ai_quiz(payload: QuizAIRequest) -> dict[str, str | bool]:
    result = await run_in_threadpool(generate_quiz, payload.topic.strip())
    return _format_ai_response(result)
