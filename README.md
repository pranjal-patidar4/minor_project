# Community Platform API

Backend REST API built with **FastAPI** and **MongoDB**.

## Setup

1. Create and activate the virtual environment (already created at `.venv` if set up locally):
   ```powershell
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Configure environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Update `MONGODB_URI` and `JWT_SECRET_KEY` in `.env` for your local or Atlas MongoDB instance.

3. Run the development server:
   ```powershell
   .\.venv\Scripts\uvicorn.exe app.main:app --reload
   ```
   Interactive API docs (Swagger UI) will be available at `http://127.0.0.1:8000/docs`.

## Auth Endpoints

| Method | Endpoint | Purpose | Auth Required |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Create account and return JWT | No |
| `POST` | `/auth/login` | Authenticate user and return JWT | No |
| `GET` | `/auth/me` | Retrieve current user profile | Bearer JWT |

## Running Tests

```powershell
.\.venv\Scripts\pytest.exe -v
```
