// =======================================================
// VC_LOGIC.JS: FINAL PRODUCTION CODE (Universal Audio Fix)
// =======================================================

// --- Globals & Constants ---
const localVideo = document.getElementById('localVideo');
const videoGrid = document.getElementById('video-grid');
const muteButton = document.getElementById('mute-btn');
const videoButton = document.getElementById('video-btn');
const leaveButton = document.getElementById('leave-btn');
const chatInput = document.getElementById('chat-input');
const sendChatButton = document.getElementById('send-chat-btn');
const chatMessages = document.getElementById('chat-messages');
const aiPanel = document.getElementById('ai-panel'); 

// DYNAMICALLY grab the values from the HTML
const roomID = document.getElementById('room-id-display').textContent.replace('Room ID: ', '').trim();
const username = document.getElementById('username-display').textContent.trim();

// Socket.IO connection
const SOCKET = io(); 

let localStream;
let isMuted = false;
let isVideoOff = false;
let peerConnections = {}; 
const audioThreshold = 0.05; 

// AI Recording specific variables
let mediaRecorder = null;
const audioMimeType = 'audio/webm'; // Rely on standard WebM format
const audioSendInterval = 3000; 


// --- 1. INITIAL SETUP ---
async function startVC() {
    console.log(`Starting VC room: ${roomID} as ${username}`);
    
    try {
        // Request the speech-optimized sample rate (16000 Hz) for audio quality
        localStream = await navigator.mediaDevices.getUserMedia({ 
            video: true, 
            audio: {
                sampleRate: 16000, 
                echoCancellation: true,
                noiseSuppression: true
            }
        });
        localVideo.srcObject = localStream;
        
        setupSignaling();
        
        checkLocalSpeakerStatus();
        startAudioRecording(); // Start recording for AI analysis

    } catch (err) {
        console.error("Error accessing media devices:", err);
        alert("Microphone/Camera access failed. Check permissions.");
    }
}


// --- AI Audio Recording Logic (CRITICAL FIX: Browser Default) ---
function startAudioRecording() {
    const audioTracks = localStream.getAudioTracks();

    if (audioTracks.length === 0 || audioTracks[0].readyState !== 'live') {
        console.error("Audio track not live or unavailable. Cannot start MediaRecorder.");
        return;
    }
    
    // CRITICAL FIX: Create an audio-only stream and rely on the browser's default MIME type
    const audioOnlyStream = new MediaStream([audioTracks[0]]);

    try {
        // Initialize MediaRecorder with the audio-only stream and NO MIME type argument
        mediaRecorder = new MediaRecorder(audioOnlyStream); 
    } catch (e) {
        console.error("Failed to initialize MediaRecorder with browser default.", e);
        return;
    }
    
    let audioChunks = [];

    mediaRecorder.ondataavailable = event => {
        audioChunks.push(event.data);
    };

    mediaRecorder.onstop = () => {
        // Use the mimeType negotiated by the MediaRecorder, not a hardcoded one
        const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
        audioChunks = [];

        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1];
            SOCKET.emit('audio_chunk', { audio: base64Audio });
        };
    };

    mediaRecorder.start();
    console.log("MediaRecorder started for AI analysis.");

    setInterval(() => {
        if (mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
            mediaRecorder.start();
        }
    }, audioSendInterval);
}


// --- Speaker Indicator Logic ---
function checkLocalSpeakerStatus() {
    if (!localStream || isMuted) return;

    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const microphone = audioContext.createMediaStreamSource(localStream);
    const scriptProcessor = audioContext.createScriptProcessor(2048, 1, 1); 

    analyser.smoothingTimeConstant = 0.8;
    analyser.fftSize = 1024;

    microphone.connect(analyser);
    analyser.connect(scriptProcessor);
    scriptProcessor.connect(audioContext.destination);

    const videoCard = localVideo.closest('.video-card');

    scriptProcessor.onaudioprocess = function() {
        const array = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(array);
        let volume = 0;
        for (const value of array) {
            volume += value;
        }
        const normalizedVolume = (volume / array.length) / 256; 

        if (normalizedVolume > audioThreshold && !isMuted) {
            videoCard.classList.add('is-speaking');
        } else {
            videoCard.classList.remove('is-speaking');
        }
    };
}


// --- 2. WEBRTC IMPLEMENTATION (Unchanged) ---
function createPeerConnection(peerId, remoteUsername) {
    const peer = new RTCPeerConnection({
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' } 
        ]
    });
    
    localStream.getTracks().forEach(track => {
        peer.addTrack(track, localStream);
    });

    peer.ontrack = (event) => {
        if (document.getElementById(`video-${peerId}`)) {
            return; 
        }

        if (event.streams && event.streams[0]) {
            const remoteVideo = document.createElement('video');
            remoteVideo.autoplay = true;
            remoteVideo.srcObject = event.streams[0];
            
            const newVideoCard = document.createElement('div');
            newVideoCard.className = 'video-card remote-user';
            newVideoCard.id = `video-${peerId}`; 
            
            const label = document.createElement('div');
            label.className = 'user-label';
            label.textContent = remoteUsername;
            
            newVideoCard.appendChild(remoteVideo);
            newVideoCard.appendChild(label);
            videoGrid.appendChild(newVideoCard);
        }
    };

    peer.onicecandidate = (event) => {
        if (event.candidate) {
            SOCKET.emit('signal', { 
                room: roomID, 
                to_id: peerId, 
                signal: { candidate: event.candidate },
                username: username
            });
        }
    };

    return peer;
}

// --- 3. SIGNALING (SocketIO) ---
function setupSignaling() {
    
    SOCKET.emit('join', { room: roomID, username: username });

    SOCKET.on('user-joined', async (data) => {
        const newPeerId = data.id;
        const remoteUsername = data.username;
        addChatMessage('System', `${remoteUsername} has joined the room.`, false);

        const peer = createPeerConnection(newPeerId, remoteUsername);
        peerConnections[newPeerId] = peer;

        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);

        SOCKET.emit('signal', {
            room: roomID,
            to_id: newPeerId,
            signal: { offer: peer.localDescription },
            username: username
        });
    });

    SOCKET.on('signal', async (data) => {
        const senderId = data.id; 
        const remoteUsername = data.username;
        let peer = peerConnections[senderId];

        if (!peer) {
            peer = createPeerConnection(senderId, remoteUsername);
            peerConnections[senderId] = peer;
        }

        const signal = data.signal;

        if (signal.offer) {
            await peer.setRemoteDescription(new RTCSessionDescription(signal.offer));
            
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);

            SOCKET.emit('signal', {
                room: roomID,
                to_id: senderId,
                signal: { answer: peer.localDescription },
                username: username
            });

        } else if (signal.answer) {
            await peer.setRemoteDescription(new RTCSessionDescription(signal.answer));
        
        } else if (signal.candidate) {
            try {
                await peer.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } catch (e) {
                console.error("Error adding received ICE candidate:", e);
            }
        }
    });
    
    SOCKET.on('user-left', (data) => {
        const videoCard = document.getElementById(`video-${data.id}`);
        if (videoCard) {
            videoCard.remove();
        }
        if (peerConnections[data.id]) {
            peerConnections[data.id].close();
            delete peerConnections[data.id];
        }
        addChatMessage('System', `${data.username} has left the room.`, false);
    });

    // NEW AI Event Handler: Transcription
    SOCKET.on('transcription', (data) => {
        document.getElementById('live-transcription').textContent = `Live: ${data.text}`;
    });

    // NEW AI Event Handler: Summary
    SOCKET.on('ai_summary', (data) => {
        aiPanel.textContent = data.summary;
    });

    SOCKET.on('chat', (data) => {
        if (data.username !== username) {
             addChatMessage(data.username, data.message, false);
        }
    });
}


// --- 4. CONTROL HANDLERS ---
muteButton.addEventListener('click', () => {
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) {
        audioTrack.enabled = !isMuted; 
        isMuted = !isMuted;
        muteButton.classList.toggle('active', !isMuted);
        muteButton.innerHTML = isMuted ? '<i class="fas fa-microphone-slash"></i> Unmute' : '<i class="fas fa-microphone"></i> Mute';
        
        if (isMuted) {
             localVideo.closest('.video-card').classList.remove('is-speaking');
             if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
        } else {
             if (mediaRecorder && mediaRecorder.state !== 'recording') mediaRecorder.start();
        }
    }
});

videoButton.addEventListener('click', () => {
    const videoTrack = localStream.getVideoTracks()[0];
    if (videoTrack) {
        videoTrack.enabled = !isVideoOff;
        isVideoOff = !isVideoOff;
        videoButton.classList.toggle('active', !isVideoOff);
        videoButton.innerHTML = isVideoOff ? '<i class="fas fa-video-slash"></i> Start Video' : '<i class="fas fa-video"></i> Stop Video';
    }
});

leaveButton.addEventListener('click', () => {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();

    SOCKET.emit('leave', { room: roomID, username: username });
    
    window.location.href = '/'; 
});


// --- 5. CHAT FUNCTIONALITY ---
function addChatMessage(user, message, isSelf = false) {
    const p = document.createElement('p');
    p.classList.add('chat-message');
    p.classList.add(isSelf ? 'user-self' : 'user-other');
    p.textContent = `${user}: ${message}`;
    chatMessages.appendChild(p);
    
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

sendChatButton.addEventListener('click', () => {
    const message = chatInput.value.trim();
    if (message) {
        SOCKET.emit('chat', {
            room: roomID,
            message: message,
            username: username 
        });
        
        addChatMessage('You', message, true);
        
        chatInput.value = '';
    }
});

chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendChatButton.click();
    }
});


// --- Initialization Call ---
document.addEventListener('DOMContentLoaded', startVC);