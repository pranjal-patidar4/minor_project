from rich.console import Console
from rich.panel import Panel
from rich.rule import Rule

from features import explain_topic, generate_project_ideas, generate_quiz

console = Console()

VALID_LEVELS = ["beginner", "intermediate", "advanced"]


def show_menu():
    console.print(Rule("[bold cyan]Student AI Chatbot[/bold cyan]"))
    console.print("[bold]1.[/bold] Topic samjhao")
    console.print("[bold]2.[/bold] Project ideas do")
    console.print("[bold]3.[/bold] Quiz banao (5 MCQs)")
    console.print("[bold]4.[/bold] Exit")


def show_answer(title, text):
    console.print()
    if text.startswith("Error:"):
        console.print(Panel(text, title="Problem", border_style="red", padding=(1, 2)))
    else:
        console.print(Panel(text, title=title, border_style="green", padding=(1, 2)))


def get_topic(question):
    topic = console.input(f"[bold]{question}[/bold]").strip()
    if not topic:
        console.print("[bold red]Topic khaali nahi ho sakta. Kuch likho.[/bold red]")
        return None
    return topic


while True:
    console.print()
    show_menu()
    choice = console.input("\n[bold yellow]Apna choice (1/2/3/4): [/bold yellow]").strip()

    if choice == "1":
        topic = get_topic("Topic: ")
        if topic:
            with console.status("Soch raha hu..."):
                answer = explain_topic(topic)
            show_answer(f"Explanation: {topic}", answer)

    elif choice == "2":
        topic = get_topic("Kis topic par project chahiye? ")
        if topic:
            level = console.input("[bold]Level (beginner/intermediate/advanced): [/bold]").strip().lower()
            if level not in VALID_LEVELS:
                console.print("[bold red]Level sirf beginner, intermediate ya advanced ho sakta hai.[/bold red]")
            else:
                with console.status("Ideas bana raha hu..."):
                    answer = generate_project_ideas(topic, level)
                show_answer(f"Project Ideas: {topic} ({level})", answer)

    elif choice == "3":
        topic = get_topic("Kis topic par quiz chahiye? ")
        if topic:
            with console.status("Quiz bana raha hu..."):
                answer = generate_quiz(topic)
            show_answer(f"Quiz: {topic}", answer)

    elif choice == "4":
        console.print("[bold magenta]Bye! Phir milenge.[/bold magenta]")
        break

    else:
        console.print("[bold red]Galat choice. 1, 2, 3 ya 4 likho.[/bold red]")