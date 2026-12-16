import os
import time
from dotenv import load_dotenv
from google import genai
from google.genai import errors

load_dotenv()

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
MAX_RETRIES = 3
WAIT_SECONDS = 5


def _get_client():
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "abhi_key_nahi_hai":
        load_dotenv(override=True)
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "abhi_key_nahi_hai":
        return None
    return genai.Client(api_key=api_key)


def ask_gemini(prompt):
    # 1. Empty input check
    if not prompt or not prompt.strip():
        return "Error: Kuch likha nahi gaya. Pehle apna sawal ya topic likho."

    # 2. API key check
    client = _get_client()
    if client is None:
        return "Error: API key nahi mili. .env file mein GEMINI_API_KEY sahi se likho."

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            response = client.models.generate_content(
                model=MODEL_NAME,
                contents=prompt
            )

            # 3. Empty response check
            if not response.text or not response.text.strip():
                return "Error: Gemini ne khaali jawab diya. Dusra sawal try karo."

            return response.text

        except errors.ClientError as e:
            # 4xx errors
            if e.code == 429:
                # Rate limit: wait karke retry
                if attempt < MAX_RETRIES:
                    print(f"Bahut zyada requests (koshish {attempt}/{MAX_RETRIES}). {WAIT_SECONDS} second ruk raha hu...")
                    time.sleep(WAIT_SECONDS)
                    continue
                return "Error: Rate limit pahunch gayi. Thodi der baad try karo."
            elif e.code in (400, 401, 403):
                return "Error: API key galat hai ya permission nahi hai. Key check karo."
            elif e.code == 404:
                return "Error: Model nahi mila. gemini_client.py mein MODEL_NAME check karo."
            else:
                return f"Error: Request mein problem aayi (code {e.code})."

        except errors.ServerError:
            # 5xx errors (jaise 503 busy)
            if attempt < MAX_RETRIES:
                print(f"Gemini busy hai (koshish {attempt}/{MAX_RETRIES}). {WAIT_SECONDS} second ruk raha hu...")
                time.sleep(WAIT_SECONDS)
                continue
            return "Error: Gemini server abhi busy hai. Thodi der baad try karo."

        except Exception:
            # Network ya koi aur error
            if attempt < MAX_RETRIES:
                print(f"Connection problem (koshish {attempt}/{MAX_RETRIES}). {WAIT_SECONDS} second ruk raha hu...")
                time.sleep(WAIT_SECONDS)
                continue
            return "Error: Internet ya connection ki problem hai. Check karke dobara try karo."


if __name__ == "__main__":
    print(ask_gemini("Say hello"))