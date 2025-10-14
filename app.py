import os
import io
import json
import base64
import uuid
import wave
import subprocess
import shutil

# Load environment variables from .env file
from dotenv import load_dotenv
load_dotenv() 

from flask import Flask, render_template, request, redirect, url_for
from flask_socketio import SocketIO, emit, join_room, leave_room
from google import genai
from google.genai import types
from speech_recognition import Recognizer, UnknownValueError, AudioFile
import shutil

# --- CONFIGURATION ---
app = Flask(__name__, static_url_path='/static', static_folder='static')
socketio = SocketIO(app, cors_allowed_origins="*")

# Dictionary to map session IDs (sid) to room and username
user_sid_map = {} 
# Dictionary to store the running LLM conversation history for each room
room_llm_state = {}

# --- GEMINI SETUP ---
try:
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") 
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY environment variable not found. Check your .env file.")
    
    client = genai.Client(api_key=GEMINI_API_KEY)
    print("Gemini Client initialized successfully.")

except Exception as e:
    print(f"Error initializing Gemini client: {e}")
    client = None

# Check for ffmpeg at startup and warn if missing
ffmpeg_exe = shutil.which('ffmpeg') or shutil.which('ffmpeg.exe')
if not ffmpeg_exe:
    print("WARNING: ffmpeg not found in PATH. Audio conversion will fail until ffmpeg is installed and on PATH.")

# Initialize the Speech Recognizer
r = Recognizer()

# --- HELPER FUNCTIONS ---

def get_gemini_summary(room_id, new_speech_text):
    """
    Sends the new speech text and the ongoing conversation history to Gemini
    to get an updated summary and analysis.
    """
    if not client:
        return "AI Service Offline: Gemini client failed to initialize."
    
    if room_id not in room_llm_state:
        system_prompt = (
            "You are an AI meeting assistant for a Group Discussion (GD) session. "
            "Your tasks are to: 1. Maintain a running summary of all discussion points. "
            "2. Identify the key speaker and the main topic of the moment. "
            "3. Provide a concise, professional, updated summary based on the new input."
        )
        chat_session = client.chats.create(
            model="gemini-2.5-flash",
            system_instruction=system_prompt
        )
        room_llm_state[room_id] = chat_session

    chat_session = room_llm_state[room_id]
    user_message = f"New Transcription: '{new_speech_text}'. Provide the updated summary and analysis."
    
    try:
        response = chat_session.send_message(user_message)
        return response.text
    except Exception as e:
        print(f"Error calling Gemini API: {e}")
        return "AI Service Error: Could not generate summary."


# --- FLASK ROUTES ---

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/join', methods=['POST'])
def join_room_handler():
    username = request.form.get('username')
    room_id = request.form.get('roomid')
    
    if not username or not room_id:
        return redirect(url_for('index'))
        
    return redirect(url_for('vc_room', room=room_id, user=username))

@app.route('/vc')
def vc_room():
    return render_template('vc.html')


# --- SOCKETIO EVENT HANDLERS ---

@socketio.on('connect')
def handle_connect():
    pass

@socketio.on('join')
def on_join(data):
    username = data['username']
    room = data['room']
    
    user_sid_map[request.sid] = {'room': room, 'username': username}
    join_room(room)
    
    emit('user-joined', {'username': username, 'id': request.sid}, room=room, include_self=False)
    
    print(f'{username} joined room {room} with SID {request.sid}')

@socketio.on('signal')
def handle_signal(data):
    data['id'] = request.sid
    if request.sid in user_sid_map:
        data['username'] = user_sid_map[request.sid]['username']
    else:
        data['username'] = 'Unknown User'
    
    emit('signal', data, room=data['to_id'])

@socketio.on('chat')
def handle_chat(data):
    if request.sid in user_sid_map:
        room = user_sid_map[request.sid]['room']
        emit('chat', data, room=room)

@socketio.on('disconnect')
def handle_disconnect():
    if request.sid in user_sid_map:
        room = user_sid_map[request.sid]['room']
        username = user_sid_map[request.sid]['username']
        
        emit('user-left', {'username': username, 'id': request.sid}, room=room, include_self=False)
        
        del user_sid_map[request.sid]

# FINAL AI EVENT HANDLER (Uses temporary file for maximum compatibility)
@socketio.on('audio_chunk')
def handle_audio_chunk(data):
    if request.sid not in user_sid_map:
        return

    room = user_sid_map[request.sid]['room']
    username = user_sid_map[request.sid]['username']
    
    try:
        audio_bytes = base64.b64decode(data['audio'])

        # Save the raw WebM/Opus data to a temporary file
        temp_webm = f"{uuid.uuid4()}.webm"
        temp_wav = f"{uuid.uuid4()}.wav"

        with open(temp_webm, "wb") as f:
            f.write(audio_bytes)

        # Ensure ffmpeg is available
        ffmpeg_exe = shutil.which('ffmpeg') or shutil.which('ffmpeg.exe')
        if not ffmpeg_exe:
            raise RuntimeError('ffmpeg is not installed or not found in PATH. Install ffmpeg to enable audio conversion.')

        # Convert WebM/Opus (or other input) to 16kHz, mono PCM WAV which SpeechRecognition handles well
        cmd = [ffmpeg_exe, '-y', '-i', temp_webm, '-ar', '16000', '-ac', '1', '-f', 'wav', temp_wav]

        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if proc.returncode != 0:
            # include stderr for debugging
            raise RuntimeError(f'ffmpeg conversion failed: {proc.stderr.decode(errors="ignore")}')

        # Transcribe the converted WAV file
        with AudioFile(temp_wav) as source:
            audio = r.record(source)
            transcribed_text = r.recognize_google(audio)

        full_text = f"[{username}]: {transcribed_text}"

        # Emit transcription and LLM summary
        emit('transcription', {'text': full_text}, room=room)
        llm_summary = get_gemini_summary(room, full_text)
        emit('ai_summary', {'summary': llm_summary}, room=room)

    except UnknownValueError:
        # Common when speech isn't clear or silent
        print(f"DEBUG: Speech not detected/understood from {username}.")
    except Exception as e:
        print(f"CRITICAL ERROR (Audio/AI): {e}")
    finally:
        # Clean up temp files if they exist
        for fn in (locals().get('temp_webm'), locals().get('temp_wav')):
            try:
                if fn and os.path.exists(fn):
                    os.remove(fn)
            except Exception:
                pass


if __name__ == '__main__':
    # Add a check to confirm the API key loaded before running the app
    if client:
        print("Starting HackOps Virtual GD application...")
        # CRITICAL: Ensure Python is run correctly from the terminal: `python app.py`
        socketio.run(app, debug=True)
    else:
        print("Application cannot start because the Gemini Client failed to initialize.")