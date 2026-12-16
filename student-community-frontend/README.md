# Student Community Frontend

## Run locally

1. Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` (auth backend,
   default `http://127.0.0.1:8000`) and `VITE_AI_API_BASE_URL` (AI chatbot
   Flask API, default `http://127.0.0.1:5000`) if running elsewhere.
2. From the repository root, start the FastAPI backend:

   ```powershell
   $env:USE_IN_MEMORY_DB = "true"
   .\.venv\Scripts\uvicorn.exe app.main:app --reload
   ```

   The in-memory database is for local development; accounts are cleared when
   the backend restarts.
3. From the repository root, start the AI chatbot Flask API (`GEMINI_API_KEY`
   must be set in `.env`):

   ```powershell
   python api.py
   ```

4. In `student-community-frontend`, install dependencies and start Vite:

   ```powershell
   npm install
   npm run dev
   ```

Login and registration use the backend `/auth/login` and `/auth/register`
endpoints. The returned access token is stored in browser local storage and is
cleared when logging out.
