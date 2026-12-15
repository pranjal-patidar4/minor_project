import time

from features import explain_topic, generate_project_ideas, generate_quiz

# Har test: (test ka naam, function, inputs)
TESTS = [
    ("Normal topic (explain)", explain_topic, ("Photosynthesis",)),
    ("Normal topic (quiz)", generate_quiz, ("Solar System",)),
    ("Normal topic (project)", generate_project_ideas, ("Python", "beginner")),
    ("Bahut chhota input", explain_topic, ("AI",)),
    ("Khaali input", explain_topic, ("",)),
    ("Sirf spaces", explain_topic, ("     ",)),
    ("Bahut lamba input", explain_topic, ("computer " * 300,)),
    ("Hindi sawal", explain_topic, ("गुरुत्वाकर्षण क्या है?",)),
    ("Hinglish sawal", generate_quiz, ("Newton ke laws",)),
    ("Bekaar / nonsense input", explain_topic, ("asdfghjkl qwerty 12345",)),
    ("Special characters", explain_topic, ("@#$%^&*()!",)),
    ("Advanced level project", generate_project_ideas, ("Machine Learning", "advanced")),
]

WAIT_BETWEEN_TESTS = 3  # seconds, taaki rate limit na lage

passed = 0
failed = 0

print("=== Chatbot Testing Shuru ===\n")

for number, (name, func, args) in enumerate(TESTS, start=1):
    print(f"Test {number}: {name}")
    try:
        result = func(*args)

        # PASS: bot crash nahi hua aur kuch text wapas aaya
        # (error message bhi text hai, yani bot ne friendly tarah se handle kiya)
        if isinstance(result, str) and result.strip():
            print("  Result: PASS")
            print("  Jawab ka shuruaat:", result.strip()[:80].replace("\n", " "), "...")
            passed += 1
        else:
            print("  Result: FAIL (khaali jawab mila)")
            failed += 1

    except Exception as e:
        print(f"  Result: FAIL (bot crash hua: {e})")
        failed += 1

    print("-" * 40)
    time.sleep(WAIT_BETWEEN_TESTS)

print("\n=== Summary ===")
print(f"Total tests : {len(TESTS)}")
print(f"PASS        : {passed}")
print(f"FAIL        : {failed}")