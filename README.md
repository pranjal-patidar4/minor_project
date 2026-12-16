<<<<<<< HEAD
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
=======
this is our collage minor project we all have to contribute their work here.

# Student AI Chatbot

A terminal-based AI chatbot for students, built in Python using the Gemini API.

## Features
- Topic Explanation: explains any topic in simple language
- Project Ideas: 5 project ideas by topic and level
- Quiz Generation: 5 MCQs on any topic
- Clean, colorful output using the rich library
- Error handling: missing API key, rate limits, network errors, empty responses

## Project Structure
- gemini_client.py - connects to the Gemini API, with retries and error handling
- prompts.py - reusable prompt templates
- features.py - explain, project ideas and quiz functions
- main.py - menu-based chatbot
- test_bot.py - tests with different kinds of inputs

## Setup
1. Install Python 3.
2. Install libraries: pip install -r requirements.txt
3. Get a free API key from aistudio.google.com
4. Create a .env file and add: GEMINI_API_KEY=your_key_here
5. Run the chatbot: python main.py
6. Run the tests: python test_bot.py

## How to Use
Run main.py, choose an option from the menu (1 to 4), and follow the prompts.

>>>>>>> 4ee984751e37d1db721dccfdadd13685587d1e78
