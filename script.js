const input =
  typeof document !== "undefined"
    ? document.getElementById("scriptInput")
    : null;
const display =
  typeof document !== "undefined"
    ? document.getElementById("scriptDisplay")
    : null;
const micBtn =
  typeof document !== "undefined" ? document.getElementById("micBtn") : null;
const speechStatus =
  typeof document !== "undefined"
    ? document.getElementById("speechStatus")
    : null;
const transcriptText =
  typeof document !== "undefined"
    ? document.getElementById("transcriptText")
    : null;
const debugInfo =
  typeof document !== "undefined"
    ? document.getElementById("speechDebug")
    : null;

let words = [];
let currentIndex = 0;
let previewIndex = 0;
let recognition = null;
let isListening = false;
let lastProcessedFinalTranscript = "";
let lastProcessedInterimTranscript = "";
let sessionComplete = false;

function normalizeWord(word = "") {
  return String(word)
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:()\[\]{}"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getSpeechWords(transcript = "") {
  return String(transcript)
    .split(/\s+/)
    .map((word) => normalizeWord(word))
    .filter(Boolean);
}

function matchWords(spokenWords, startIndex = currentIndex) {
  if (!spokenWords.length || startIndex >= words.length) {
    return {
      matchedCount: 0,
      expectedWord: "",
      heardWord: "",
      matched: false,
      previewIndex: startIndex,
    };
  }

  let matchedCount = 0;
  let expectedWord = "";
  let heardWord = "";

  for (let i = 0; i < spokenWords.length; i++) {
    const scriptWord = words[startIndex + i];
    const spokenWord = spokenWords[i];

    if (!scriptWord) {
      break;
    }

    expectedWord = normalizeWord(scriptWord);
    heardWord = normalizeWord(spokenWord);

    if (expectedWord === heardWord) {
      matchedCount += 1;
    } else {
      break;
    }
  }

  return {
    matchedCount,
    expectedWord,
    heardWord,
    matched: matchedCount > 0,
    previewIndex: startIndex + matchedCount,
  };
}

function setStatus(message) {
  if (speechStatus) {
    speechStatus.textContent = message;
  }
}

function updateTranscript(text) {
  if (transcriptText) {
    transcriptText.textContent = text || "No speech detected yet.";
  }
}

function getDebugWord(index) {
  if (!words[index]) {
    return "—";
  }

  return normalizeWord(words[index]);
}

function updateDebug(expectedWord, heardWord, matched) {
  if (!debugInfo) return;

  const committedWord = getDebugWord(currentIndex);
  const previewWord = getDebugWord(previewIndex);
  const expectedText = expectedWord || committedWord;
  const heardText = heardWord || "—";

  debugInfo.textContent = `Committed: ${committedWord} | Interim: ${previewWord} | Current index: ${currentIndex} | Predicted index: ${previewIndex} | Match: ${matched ? "✓" : "✗"} | Expected: ${expectedText} | Heard: ${heardText}`;
}

function completeSession() {
  sessionComplete = true;
  previewIndex = words.length;
  setStatus("✓ Speech complete");
  updateHighlight();
}

function updateHighlight() {
  if (!display) return;

  const spans = display.querySelectorAll(".word");

  if (!spans.length) {
    return;
  }

  const targetIndex = sessionComplete
    ? words.length - 1
    : Math.max(currentIndex, previewIndex);

  spans.forEach((span, index) => {
    span.className = "word";

    if (index < currentIndex) {
      span.classList.add("completed");
    } else if (index === targetIndex && !sessionComplete) {
      span.classList.add("current");
    }
  });

  if (sessionComplete || currentIndex >= words.length) {
    spans.forEach((span) => span.classList.add("completed"));
  }
}

function processInterimTranscript(transcript) {
  if (!transcript || !words.length || sessionComplete) {
    return;
  }

  const spokenWords = getSpeechWords(transcript);

  if (!spokenWords.length) {
    return;
  }

  const normalizedTranscript = spokenWords.join(" ");

  if (normalizedTranscript === lastProcessedInterimTranscript) {
    return;
  }

  lastProcessedInterimTranscript = normalizedTranscript;

  const match = matchWords(spokenWords, currentIndex);

  if (match.matchedCount > 0) {
    previewIndex = match.previewIndex;
    updateHighlight();
    setStatus("Listening...");
    updateDebug(match.expectedWord, match.heardWord, true);
    return;
  }

  previewIndex = currentIndex;
  updateHighlight();
  updateDebug("", spokenWords[0] || "", false);
}

function processFinalTranscript(transcript) {
  if (!transcript || !words.length || currentIndex >= words.length) {
    if (currentIndex >= words.length) {
      completeSession();
    }
    return;
  }

  const spokenWords = getSpeechWords(transcript);

  if (!spokenWords.length) {
    return;
  }

  const normalizedTranscript = spokenWords.join(" ");

  if (normalizedTranscript === lastProcessedFinalTranscript) {
    return;
  }

  lastProcessedFinalTranscript = normalizedTranscript;

  const match = matchWords(spokenWords, currentIndex);

  if (match.matchedCount > 0) {
    currentIndex += match.matchedCount;
    previewIndex = currentIndex;
    updateHighlight();

    if (currentIndex >= words.length) {
      completeSession();
    } else {
      setStatus("Listening...");
    }
  }

  updateDebug(match.expectedWord, match.heardWord, match.matchedCount > 0);
}

function initSpeechRecognition() {
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) {
    setStatus("Speech recognition is not supported in this browser.");
    if (micBtn) {
      micBtn.disabled = true;
      micBtn.textContent = "Microphone unavailable";
    }
    return null;
  }

  recognition = new SpeechRecognitionCtor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  recognition.onstart = () => {
    isListening = true;
    if (micBtn) {
      micBtn.textContent = "Stop Listening";
    }
    setStatus("Listening...");
  };

  recognition.onresult = (event) => {
    let finalTranscript = "";
    let interimTranscript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const currentResult = event.results[i];
      const transcript = currentResult[0].transcript.trim();

      if (!transcript) {
        continue;
      }

      if (currentResult.isFinal) {
        finalTranscript += transcript + " ";
      } else {
        interimTranscript += transcript + " ";
      }
    }

    const combinedTranscript = (finalTranscript + interimTranscript).trim();
    updateTranscript(combinedTranscript || "No speech detected yet.");

    if (interimTranscript.trim()) {
      processInterimTranscript(interimTranscript.trim());
    }

    if (finalTranscript.trim()) {
      processFinalTranscript(finalTranscript.trim());
    }

    if (combinedTranscript) {
      setStatus("Listening...");
    }
  };

  recognition.onerror = (event) => {
    isListening = false;
    if (micBtn) {
      micBtn.textContent = "Start Listening";
    }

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
    if (micBtn) {
      micBtn.textContent = "Start Listening";
    }

    if (!sessionComplete) {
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

if (typeof document !== "undefined") {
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
    previewIndex = 0;
    lastProcessedFinalTranscript = "";
    lastProcessedInterimTranscript = "";
    sessionComplete = false;

    words.forEach((word) => {
      const span = document.createElement("span");

      span.textContent = word + " ";
      span.className = "word";

      display.appendChild(span);
    });

    updateHighlight();
    setStatus("Microphone ready");
    updateDebug("", "", false);
  };

  document.getElementById("nextBtn").onclick = () => {
    if (currentIndex < words.length) {
      currentIndex++;
      previewIndex = currentIndex;
      updateHighlight();
    }

    if (currentIndex >= words.length) {
      completeSession();
    }
  };

  recognition = initSpeechRecognition();
}

if (typeof module !== "undefined") {
  module.exports = {
    normalizeWord,
    getSpeechWords,
    matchWords,
    processFinalTranscript,
    processInterimTranscript,
    updateHighlight,
  };
}
