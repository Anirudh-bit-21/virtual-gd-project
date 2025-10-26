# Virtual GD with Live AI Analysis

This project is a real-time, web-based platform for hosting virtual Group Discussions (GDs). It captures audio from participants, transcribes it live, and feeds the transcription to the Google Gemini API to generate a continuous, real-time summary and analysis of the discussion.

This tool is designed for students and professionals to practice GDs while receiving immediate, AI-driven feedback on the conversation's flow, key points, and overall productivity.

## 🚀 Core Features

* **Real-Time Video Rooms:** Join unique, shareable GD sessions by entering a room ID.
* **Live Audio/Video:** Peer-to-peer video and audio streaming using WebRTC.
* **Live Transcription:** Captures user audio in chunks, converts it, and uses Google's Speech Recognition to transcribe it in real-time.
* **Live AI Analysis:** Sends the live transcription to the **Google Gemini API** (`gemini-1.5-flash`) to maintain a running chat history and provide an instant, updated summary of the discussion.
* **Cross-Platform:** Built with standard web technologies (Python, HTML, JS) that run on any modern browser.

## 🛠️ Tech Stack

* **Backend:** Python, Flask, Flask-SocketIO
* **Frontend:** HTML, CSS, Vanilla JavaScript
* **Real-Time Comms:** WebRTC, Socket.IO (for signaling)
* **AI & NLP:** Google Gemini API (`google-generativeai`)
* **Audio Processing:**
    * `SpeechRecognition` (for live transcription)
    * `imageio-ffmpeg` (to provide the `ffmpeg` executable)
    * `subprocess` (to run `ffmpeg` for audio conversion)
* **Environment:** `python-dotenv` (for API keys)

## 🔧 How to Run This Project

Follow these steps to set up and run the project on your local machine.

### 1. Clone the Repository

```bash
git clone [https://github.com/Anirudh-bit-21/virtual-gd-project.git](https://github.com/Anirudh-bit-21/virtual-gd-project.git)
cd virtual-gd-project
```
### 2. Create and Activate a Virtual Environment

```bash
# Create the environment
python -m venv .venv

# Activate it (Windows Bash)
source .venv/Scripts/activate

# (or on Windows Command Prompt)
# \.venv\Scripts\activate
```
### 3. Install All Dependencies
Install all the required Python packages from the requirements.txt file.

```bash
pip install -r requirements.txt
```
# (If you don't have a requirements.txt file, create one and paste in the following, then run the command above.)

requirements.txt
flask
flask-socketio
python-dotenv
google-generativeai
speechrecognition
imageio-ffmpeg

### 4. Create Your .env File
This is the most important step for connecting to the AI.

Create a new file in the project's root directory named .env

Open the file and add your secret Google Gemini API key:

GEMINI_API_KEY="YOUR_SECRET_API_KEY_GOES_HERE"

### 5. Run the Application
Once your environment is set up and your API key is in place, start the Flask server:

```Bash
python app.py
```
The server will start, and you'll see a message like: Gemini Model initialized successfully. ffmpeg found successfully at: ... Starting HackOps Virtual GD application...

### 6. Open the App
Open your browser and go to http://localhost:5000.

💡 How to Use
On the home page, enter your Username and a Room ID (e.g., "9005"). Click "Join".

You will be taken to the video chat room. Your browser will ask for camera and microphone permissions. Click "Allow".

Open a new Incognito window and go to http://localhost:5000.

Enter a different Username and the same Room ID.

A two-way video call will be established.

Start speaking. As you talk, you will see your speech transcribed and the AI summary update live on the screen for everyone in the room.

## 🔮 Future Improvements
Facial Expression Analysis: Implement the planned facial emotion detection to add sentiment analysis from video.

Dashboard: Create a user dashboard to display the final, detailed analysis visually.

Save Sessions: Store past GD sessions and reports for users to track their progress.
