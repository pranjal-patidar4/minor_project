from gemini_client import ask_gemini
from prompts import CHAT_PROMPT, EXPLAIN_PROMPT, PROJECT_PROMPT, QUIZ_PROMPT


def chat_with_student(question):
    prompt = CHAT_PROMPT.format(question=question)
    return ask_gemini(prompt)


def explain_topic(topic):
    prompt = EXPLAIN_PROMPT.format(topic=topic)
    return ask_gemini(prompt)


def generate_project_ideas(topic, level):
    prompt = PROJECT_PROMPT.format(topic=topic, level=level)
    return ask_gemini(prompt)


def generate_quiz(topic):
    prompt = QUIZ_PROMPT.format(topic=topic)
    return ask_gemini(prompt)


if __name__ == "__main__":
    print(generate_quiz("Python"))