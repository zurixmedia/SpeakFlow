const input = document.getElementById("scriptInput");
const display = document.getElementById("scriptDisplay");
const micBtn = document.getElementById("micBtn");
const speechStatus = document.getElementById("speechStatus");
const transcriptText = document.getElementById("transcriptText");

let words = [];
let currentIndex = 0;
let recognition = null;
let isListening = false;

function setStatus(message) {
  speechStatus.textContent = message;
}

function updateTranscript(text) {
  transcriptText.textContent = text || "No speech detected yet.";
}

function initSpeechRecognition() {
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) {
    setStatus("Speech recognition is not supported in this browser.");
    micBtn.disabled = true;
    micBtn.textContent = "Microphone unavailable";
    return null;
  }

  recognition = new SpeechRecognitionCtor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  recognition.onstart = () => {
    isListening = true;
    micBtn.textContent = "Stop Listening";
    setStatus("Listening...");
  };

  recognition.onresult = (event) => {
    let finalTranscript = "";
    let interimTranscript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const currentResult = event.results[i];
      const transcript = currentResult[0].transcript.trim();

      if (currentResult.isFinal) {
        finalTranscript += transcript + " ";
      } else {
        interimTranscript += transcript + " ";
      }
    }

    const combinedTranscript = (finalTranscript + interimTranscript).trim();
    updateTranscript(combinedTranscript || "No speech detected yet.");

    if (combinedTranscript) {
      setStatus("Listening...");
    }
  };

  recognition.onerror = (event) => {
    isListening = false;
    micBtn.textContent = "Start Listening";

    const errorMessages = {
      "not-allowed":
        "Microphone permission denied. Please allow microphone access and try again.",
      "not-available": "Speech recognition is not available on this device.",
      "no-speech": "No speech was detected. Please try again.",
      network:
        "Speech recognition is temporarily unavailable due to a network issue.",
      "service-not-allowed":
        "Microphone access is blocked. Please allow access and try again.",
    };

    setStatus(
      errorMessages[event.error] || `Speech recognition error: ${event.error}`,
    );
  };

  recognition.onend = () => {
    isListening = false;
    micBtn.textContent = "Start Listening";

    if (
      speechStatus.textContent !==
        "Speech recognition is not supported in this browser." &&
      speechStatus.textContent !==
        "Microphone permission denied. Please allow microphone access and try again." &&
      speechStatus.textContent !==
        "Speech recognition is not available on this device."
    ) {
      setStatus("Microphone stopped");
    }
  };

  return recognition;
}

function startListening() {
  if (!recognition) {
    recognition = initSpeechRecognition();
  }

  if (!recognition || isListening) {
    return;
  }

  try {
    recognition.start();
  } catch (error) {
    setStatus("Microphone is already starting. Please wait a moment.");
  }
}

function stopListening() {
  if (recognition && isListening) {
    recognition.stop();
  }
}

micBtn.onclick = () => {
  if (isListening) {
    stopListening();
  } else {
    startListening();
  }
};

document.getElementById("startBtn").onclick = () => {
  display.innerHTML = "";

  words = input.value.trim().split(/\s+/);
  currentIndex = 0;

  words.forEach((word) => {
    const span = document.createElement("span");

    span.textContent = word + " ";
    span.className = "word";

    display.appendChild(span);
  });

  updateHighlight();
};

document.getElementById("nextBtn").onclick = () => {
  if (currentIndex < words.length - 1) {
    currentIndex++;
    updateHighlight();
  }
};

function updateHighlight() {
  const spans = display.querySelectorAll(".word");

  spans.forEach((span, index) => {
    span.className = "word";

    if (index < currentIndex) {
      span.classList.add("completed");
    } else if (index === currentIndex) {
      span.classList.add("current");
    }
  });
}

recognition = initSpeechRecognition();
