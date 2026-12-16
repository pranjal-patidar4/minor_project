from flask import Flask, request, jsonify
from flask_cors import CORS

from features import explain_topic, generate_project_ideas, generate_quiz

app = Flask(__name__)

# Sirf yeh websites hamari API use kar sakti hain
CORS(app, origins=[
    "https://pranjal-patidar4.github.io",
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5500",
])

VALID_LEVELS = ["beginner", "intermediate", "advanced"]
MAX_LENGTH = 200


def get_topic():
    data = request.get_json(silent=True) or {}
    return data, str(data.get("topic", "")).strip()


def send(text):
    # gemini_client error ko "Error:" se shuru karke bhejta hai
    if text.startswith("Error:"):
        return jsonify({"ok": False, "error": text}), 500
    return jsonify({"ok": True, "answer": text})


def bad(message):
    return jsonify({"ok": False, "error": message}), 400


@app.route("/")
def home():
    return "Student AI Chatbot API chal raha hai"


@app.route("/api/explain", methods=["POST"])
def explain():
    data, topic = get_topic()
    if not topic:
        return bad("Topic khaali nahi ho sakta.")
    if len(topic) > MAX_LENGTH:
        return bad("Topic bahut lamba hai (maximum 200 characters).")
    return send(explain_topic(topic))


@app.route("/api/projects", methods=["POST"])
def projects():
    data, topic = get_topic()
    level = str(data.get("level", "")).strip().lower()
    if not topic:
        return bad("Topic khaali nahi ho sakta.")
    if len(topic) > MAX_LENGTH:
        return bad("Topic bahut lamba hai (maximum 200 characters).")
    if level not in VALID_LEVELS:
        return bad("Level sirf beginner, intermediate ya advanced ho sakta hai.")
    return send(generate_project_ideas(topic, level))


@app.route("/api/quiz", methods=["POST"])
def quiz():
    data, topic = get_topic()
    if not topic:
        return bad("Topic khaali nahi ho sakta.")
    if len(topic) > MAX_LENGTH:
        return bad("Topic bahut lamba hai (maximum 200 characters).")
    return send(generate_quiz(topic))


if __name__ == "__main__":
    app.run(debug=True, port=5000)