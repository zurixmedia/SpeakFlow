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
const startBtn =
  typeof document !== "undefined" ? document.getElementById("startBtn") : null;
const nextBtn =
  typeof document !== "undefined" ? document.getElementById("nextBtn") : null;
const practiceAgainBtn =
  typeof document !== "undefined"
    ? document.getElementById("practiceAgainBtn")
    : null;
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
const progressText =
  typeof document !== "undefined"
    ? document.getElementById("progressText")
    : null;
const progressFill =
  typeof document !== "undefined"
    ? document.getElementById("progressFill")
    : null;

let words = [];
let currentIndex = 0;
let previewIndex = 0;
let recognition = null;
let isListening = false;
let lastProcessedFinalTranscript = "";
let lastProcessedInterimTranscript = "";
let sessionComplete = false;
let lastScrollIndex = -1;
let lastScrollSessionComplete = false;

const SINGLE_WORD_ALIASES = {
  "you've": ["you"],
  "you're": ["you", "are", "you are"],
  "i'm": ["i", "am", "i am"],
  "we're": ["we", "are", "we are"],
  "they're": ["they", "are", "they are"],
  "it's": ["it", "is", "it is"],
  "i'll": ["i", "will", "i will"],
  "can't": ["cannot"],
  "don't": ["do", "not", "do not"],
  "doesn't": ["does", "not", "does not"],
  "didn't": ["did", "not", "did not"],
  "won't": ["will", "not", "will not"],
  "isn't": ["is", "not", "is not"],
  "aren't": ["are", "not", "are not"],
  "i've": ["i", "have", "i have"],
  "i'd": ["i", "would", "i would"],
  "let's": ["let", "us", "let us"],
};

const MULTI_WORD_ALIASES = {
  "i am": ["i'm"],
  "you are": ["you're"],
  "we are": ["we're"],
  "they are": ["they're"],
  "it is": ["it's"],
  "i will": ["i'll"],
  "do not": ["don't"],
  "does not": ["doesn't"],
  "did not": ["didn't"],
  "will not": ["won't"],
  "is not": ["isn't"],
  "are not": ["aren't"],
  "i have": ["i've"],
  "i would": ["i'd"],
  "let us": ["let's"],
};

function normalizeWord(word = "") {
  return String(word)
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:()\[\]{}"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getWordCompatibilityVariants(word = "") {
  const normalized = normalizeWord(word);
  const variants = new Set([normalized]);

  if (!normalized) {
    return variants;
  }

  const compact = normalized.replace(/[’']/g, "");
  if (compact !== normalized) {
    variants.add(compact);
  }

  Object.entries(SINGLE_WORD_ALIASES).forEach(([aliasKey, aliasValues]) => {
    if (
      normalized === aliasKey ||
      normalized === aliasKey.replace(/[’']/g, "")
    ) {
      aliasValues.forEach((variant) => {
        variants.add(normalizeWord(variant));
      });
    }
  });

  if (normalized in SINGLE_WORD_ALIASES) {
    SINGLE_WORD_ALIASES[normalized].forEach((variant) => {
      variants.add(normalizeWord(variant));
    });
  }

  const lookup = Object.keys(SINGLE_WORD_ALIASES).find(
    (key) => normalizeWord(key) === normalized,
  );

  if (lookup && SINGLE_WORD_ALIASES[lookup]) {
    SINGLE_WORD_ALIASES[lookup].forEach((variant) => {
      variants.add(normalizeWord(variant));
    });
  }

  return variants;
}

function getPhraseCompatibilityVariants(wordsSequence = []) {
  const sequence = wordsSequence
    .map((value) => normalizeWord(value))
    .filter(Boolean);
  const variants = new Set(sequence.join(" ") ? [sequence.join(" ")] : []);

  if (!sequence.length) {
    return variants;
  }

  const joined = sequence.join(" ");
  const compactJoined = joined.replace(/[’']/g, "");

  if (compactJoined !== joined) {
    variants.add(compactJoined);
  }

  Object.entries(MULTI_WORD_ALIASES).forEach(([phraseKey, aliasValues]) => {
    if (joined === phraseKey || joined === phraseKey.replace(/[’']/g, "")) {
      aliasValues.forEach((alias) => {
        variants.add(normalizeWord(alias));
      });
    }
  });

  const phraseEntry = Object.keys(MULTI_WORD_ALIASES).find(
    (phrase) => normalizeWord(phrase) === joined,
  );

  if (phraseEntry && MULTI_WORD_ALIASES[phraseEntry]) {
    MULTI_WORD_ALIASES[phraseEntry].forEach((alias) => {
      variants.add(normalizeWord(alias));
    });
  }

  return variants;
}

function areWordsCompatible(firstWord = "", secondWord = "") {
  const firstVariants = getWordCompatibilityVariants(firstWord);
  const secondVariants = getWordCompatibilityVariants(secondWord);

  for (const variant of firstVariants) {
    if (secondVariants.has(variant)) {
      return true;
    }
  }

  return false;
}

function getSpeechWords(transcript = "") {
  return String(transcript)
    .split(/\s+/)
    .map((word) => normalizeWord(word))
    .filter(Boolean);
}

function findBestMatch(
  spokenWords,
  startIndex = currentIndex,
  maxLookAhead = 5,
) {
  if (!spokenWords.length || startIndex >= words.length) {
    return {
      matchedCount: 0,
      expectedWord: "",
      heardWord: "",
      matched: false,
      previewIndex: startIndex,
      matchType: "no-match",
    };
  }

  let bestMatch = {
    matchedCount: 0,
    expectedWord: "",
    heardWord: "",
    matched: false,
    previewIndex: startIndex,
    matchType: "no-match",
  };

  const anchorLimit = Math.min(words.length, startIndex + maxLookAhead + 1);

  for (
    let anchorIndex = startIndex;
    anchorIndex < anchorLimit;
    anchorIndex += 1
  ) {
    let matchedCount = 0;
    let expectedWord = "";
    let heardWord = "";
    let matchType = "no-match";

    for (let i = 0; i < spokenWords.length; i += 1) {
      const scriptWord = words[anchorIndex + i];
      const spokenWord = spokenWords[i];

      if (!scriptWord || !spokenWord) {
        break;
      }

      const scriptPhrase = words
        .slice(anchorIndex, Math.min(anchorIndex + 2, words.length))
        .map((item) => normalizeWord(item))
        .filter(Boolean);
      const phraseVariants = getPhraseCompatibilityVariants(scriptPhrase);
      const scriptNormalized = normalizeWord(scriptWord);
      const spokenNormalized = normalizeWord(spokenWord);
      const exactMatch = scriptNormalized === spokenNormalized;
      const aliasMatch = areWordsCompatible(scriptWord, spokenWord);
      const phraseMatch =
        scriptPhrase.length > 1 &&
        i === 0 &&
        spokenWords.length === 1 &&
        phraseVariants.has(spokenNormalized);

      if (phraseMatch) {
        matchedCount += scriptPhrase.length;
        expectedWord = scriptPhrase.join(" ");
        heardWord = spokenNormalized;
        matchType = "alias";
        break;
      }

      if (!exactMatch && !aliasMatch) {
        break;
      }

      matchedCount += 1;
      expectedWord = scriptNormalized;
      heardWord = spokenNormalized;
      matchType = exactMatch ? "exact" : "alias";
    }

    if (matchedCount > bestMatch.matchedCount) {
      bestMatch = {
        matchedCount,
        expectedWord,
        heardWord,
        matched: matchedCount > 0,
        previewIndex: anchorIndex + matchedCount,
        matchType,
      };
    }
  }

  return bestMatch;
}

function matchWords(spokenWords, startIndex = currentIndex) {
  return findBestMatch(spokenWords, startIndex, 5);
}

function getProgressSnapshot() {
  const totalWords = words.length;

  if (!totalWords) {
    return { displayCount: 0, totalWords: 0, percent: 0 };
  }

  const displayCount = sessionComplete
    ? totalWords
    : Math.min(currentIndex + 1, totalWords);
  const percent = Math.round((displayCount / totalWords) * 100);

  return { displayCount, totalWords, percent };
}

function updateProgress() {
  const { displayCount, totalWords, percent } = getProgressSnapshot();

  if (progressText) {
    if (!totalWords) {
      progressText.textContent = "0 / 0 words (0%)";
    } else {
      progressText.textContent = `${displayCount} / ${totalWords} words (${percent}%)`;
    }
  }

  if (progressFill) {
    progressFill.style.width = totalWords ? `${Math.min(percent, 100)}%` : "0%";
  }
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

function updateDebug(expectedWord, heardWord, matched, matchType = "no-match") {
  if (!debugInfo) return;

  const committedWord = getDebugWord(currentIndex);
  const previewWord = getDebugWord(previewIndex);
  const expectedText = expectedWord || committedWord;
  const heardText = heardWord || "—";

  debugInfo.textContent = `Committed: ${committedWord} | Interim: ${previewWord} | Current index: ${currentIndex} | Predicted index: ${previewIndex} | Match: ${matched ? "✓" : "✗"} | Type: ${matchType} | Expected: ${expectedText} | Heard: ${heardText}`;
}

function getFocusRange(index = currentIndex) {
  if (!words.length) {
    return { start: 0, end: 0 };
  }

  const boundedIndex = Math.min(Math.max(index, 0), words.length - 1);
  const targetWindow = Math.min(3, words.length);

  if (words.length <= targetWindow) {
    return { start: 0, end: words.length - 1 };
  }

  let start = Math.max(0, boundedIndex - 1);
  let end = Math.min(words.length - 1, boundedIndex + 1);

  if (end - start + 1 < targetWindow) {
    if (start === 0) {
      end = Math.min(words.length - 1, targetWindow - 1);
    } else if (end === words.length - 1) {
      start = Math.max(0, words.length - targetWindow);
    }
  }

  if (end - start + 1 > targetWindow) {
    if (boundedIndex - start > end - boundedIndex) {
      end = Math.min(words.length - 1, start + targetWindow - 1);
    } else {
      start = Math.max(0, end - targetWindow + 1);
    }
  }

  return { start, end };
}

function updatePhraseFocus() {
  if (!display) return;

  const spans = display.querySelectorAll(".word");

  if (!spans.length) {
    return;
  }

  const focusIndex = sessionComplete
    ? words.length - 1
    : Math.max(currentIndex, previewIndex);
  const focusRange = getFocusRange(focusIndex);

  spans.forEach((span, index) => {
    if (index >= focusRange.start && index <= focusRange.end) {
      span.classList.add("focus-phrase");
    } else {
      span.classList.remove("focus-phrase");
    }
  });
}

function scrollToCurrentWord() {
  if (!display || !words.length) {
    return;
  }

  const targetIndex = sessionComplete
    ? Math.max(words.length - 1, 0)
    : Math.min(Math.max(currentIndex, previewIndex), words.length - 1);
  const spans = display.querySelectorAll(".word");

  if (!spans.length || targetIndex < 0 || targetIndex >= spans.length) {
    return;
  }

  if (
    lastScrollIndex === targetIndex &&
    lastScrollSessionComplete === sessionComplete
  ) {
    return;
  }

  spans[targetIndex].scrollIntoView({
    behavior: "smooth",
    block: "center",
    inline: "nearest",
  });

  lastScrollIndex = targetIndex;
  lastScrollSessionComplete = sessionComplete;
}

function completeSession() {
  sessionComplete = true;
  previewIndex = words.length;
  stopListening();
  setStatus("✓ Speech complete");
  updateProgress();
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
  const focusRange = getFocusRange(targetIndex);

  spans.forEach((span, index) => {
    span.className = "word";

    if (index < currentIndex) {
      span.classList.add("completed");
    }

    if (index >= focusRange.start && index <= focusRange.end) {
      span.classList.add("focus-phrase");
    }

    if (!sessionComplete && index === targetIndex) {
      span.classList.add("current");
    }
  });

  if (sessionComplete || currentIndex >= words.length) {
    spans.forEach((span) => span.classList.add("completed"));
  }

  updatePhraseFocus();
  scrollToCurrentWord();
}

function renderScript() {
  if (!display) {
    return;
  }

  display.innerHTML = "";
  const scriptText = input && input.value ? input.value.trim() : "";
  words = scriptText ? scriptText.split(/\s+/).filter(Boolean) : [];
  currentIndex = 0;
  previewIndex = 0;
  lastProcessedFinalTranscript = "";
  lastProcessedInterimTranscript = "";
  sessionComplete = false;
  lastScrollIndex = -1;
  lastScrollSessionComplete = false;

  if (!words.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "Loading script...";
    display.appendChild(emptyState);
    updateProgress();
    setStatus("Microphone ready");
    updateDebug("", "", false);
    return;
  }

  words.forEach((word) => {
    const span = document.createElement("span");
    span.textContent = word + " ";
    span.className = "word";
    display.appendChild(span);
  });

  display.scrollTop = 0;
  updateHighlight();
  updateProgress();
  setStatus("Microphone ready");
  updateDebug("", "", false);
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

  const match = findBestMatch(spokenWords, currentIndex, 5);

  if (match.matchedCount > 0) {
    previewIndex = Math.max(currentIndex, match.previewIndex);
    updateHighlight();
    setStatus("Listening...");
    updateDebug(match.expectedWord, match.heardWord, true, match.matchType);
    return;
  }

  previewIndex = currentIndex;
  updateHighlight();
  updateDebug("", spokenWords[0] || "", false, "no-match");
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

  const match = findBestMatch(spokenWords, currentIndex, 5);

  if (match.matchedCount > 0) {
    currentIndex += match.matchedCount;
    previewIndex = currentIndex;
    updateHighlight();
    updateProgress();

    if (currentIndex >= words.length) {
      completeSession();
    } else {
      setStatus("Listening...");
    }
  }

  updateDebug(
    match.expectedWord,
    match.heardWord,
    match.matchedCount > 0,
    match.matchType,
  );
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

function advanceWord() {
  if (!words.length || sessionComplete) {
    return;
  }

  if (currentIndex < words.length) {
    currentIndex += 1;
    previewIndex = currentIndex;
    updateHighlight();
    updateProgress();
  }

  if (currentIndex >= words.length) {
    completeSession();
  }
}

if (typeof document !== "undefined") {
  if (micBtn) {
    micBtn.onclick = () => {
      if (isListening) {
        stopListening();
      } else {
        startListening();
      }
    };
  }

  if (startBtn) {
    startBtn.onclick = () => {
      renderScript();
    };
  }

  if (nextBtn) {
    nextBtn.onclick = () => {
      advanceWord();
    };
  }

  if (practiceAgainBtn) {
    practiceAgainBtn.onclick = () => {
      renderScript();
    };
  }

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
    updateProgress,
    renderScript,
  };
}
