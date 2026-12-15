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

