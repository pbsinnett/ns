// Remove the AudioContext from the global scope and make it a let variable
let audioCtx = null;
const bufferCache = new Map();

// --- THE AUDIO SHIELD (Voice Stealing Queue) ---
const activeVoices = [];
const MAX_VOICES = 8; 

// === Professional Grade: Web Audio API ===

async function getAudioBuffer(url) {
  if (bufferCache.has(url)) {
    return bufferCache.get(url);
  }
  try {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    // Use the lazy-loaded context
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    bufferCache.set(url, audioBuffer);
    return audioBuffer;
  } catch (err) {
    console.warn("⚠️ Failed to decode audio:", err);
    return null;
  }
}

async function playSound(url, volume = 1.0) {
  if (!url || typeof url !== "string") return;

  // LAZY INITIALIZATION: Only create the Audio Engine when a sound is actually requested
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  // Force resume if it was suspended by the browser
  if (audioCtx.state === "suspended") {
    try {
      await audioCtx.resume();
    } catch (e) {
      console.warn("Firefox blocked AudioContext resume:", e);
    }
  }
  
  const buffer = await getAudioBuffer(url);
  if (!buffer) return;

  // --- THE VOICE STEALER ---
  if (activeVoices.length >= MAX_VOICES) {
    const oldestVoice = activeVoices.shift(); 
    try {
      oldestVoice.gain.gain.cancelScheduledValues(audioCtx.currentTime);
      oldestVoice.gain.gain.setValueAtTime(oldestVoice.gain.gain.value, audioCtx.currentTime);
      oldestVoice.gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.01);
      oldestVoice.source.stop(audioCtx.currentTime + 0.01);
    } catch (e) {
      try { oldestVoice.source.stop(); } catch(err){}
    }
  }

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  const gainNode = audioCtx.createGain();
  gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
  const targetVol = Math.min(Math.max(volume, 0), 1);
  gainNode.gain.linearRampToValueAtTime(targetVol, audioCtx.currentTime + 0.015);

  source.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  const voiceObj = { source: source, gain: gainNode };
  activeVoices.push(voiceObj);

  source.onended = () => {
    const index = activeVoices.indexOf(voiceObj);
    if (index !== -1) activeVoices.splice(index, 1); 
    
    source.disconnect();
    gainNode.disconnect();
  };

  source.start(0);
}

// === Listen for Events from Background ===

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.ping === "audio") {
    sendResponse({ pong: true });
    return;
  }

  if (msg.action === "play" && msg.file) {
    playSound(msg.file, msg.volume).catch(err => {
      console.warn("Playback error:", err);
    });
  }
});