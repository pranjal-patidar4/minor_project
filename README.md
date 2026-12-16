# Student Community Platform

Full-stack college minor project built with **React + TypeScript (Vite)**, **FastAPI**, **MongoDB Atlas**, and **Gemini AI**.

## Features
- **Authentication & Profiles:** Register, Login, JWT session persistence, and editable student profile settings (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`).
- **Campus & Community Hub:** Dashboard stats, Campus Explorer, Communities (join/leave, discussions, replies, resources), Direct & Group Chat, Files / Notes sharing, Announcements & Events, Student Directory, and Admin / Teacher workspace.
- **AI Assistant:** Topic Explanation, Project Ideas (beginner / intermediate / advanced), Quiz Generator (5 MCQs), and AI Chat powered by Gemini API (`/ai/chat`, `/ai/explain`, `/ai/projects`, `/ai/quiz`), plus terminal CLI (`main.py`).
- **One-Click Presentation Demo:** Demo student login and `POST /admin/seed-demo` to load sample data into MongoDB Atlas.

## Setup

1. Activate the Python virtual environment and install dependencies:
   ```powershell
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Configure environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Update `MONGODB_URI`, `JWT_SECRET_KEY`, and `GEMINI_API_KEY` (from Google AI Studio) in `.env`.

3. Start the FastAPI backend:
   ```powershell
   .\.venv\Scripts\uvicorn.exe app.main:app --reload
   ```
   Swagger API docs: `http://127.0.0.1:8000/docs` | DB health: `http://127.0.0.1:8000/health/db`

4. Start the React frontend (in another terminal):
   ```powershell
   npm.cmd --prefix student-community-frontend run dev
   ```

## Running Tests & Checks

```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
npm.cmd --prefix student-community-frontend run lint
npm.cmd --prefix student-community-frontend run build
```
