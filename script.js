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
const newPracticeBtn =
  typeof document !== "undefined"
    ? document.getElementById("newPracticeBtn")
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
const setupView =
  typeof document !== "undefined" ? document.getElementById("setupView") : null;
const practiceView =
  typeof document !== "undefined"
    ? document.getElementById("practiceView")
    : null;
const activePracticeView =
  typeof document !== "undefined"
    ? document.getElementById("activePracticeView")
    : null;
const setupError =
  typeof document !== "undefined"
    ? document.getElementById("setupError")
    : null;
const completionView =
  typeof document !== "undefined"
    ? document.getElementById("completionView")
    : null;
const completionText =
  typeof document !== "undefined"
    ? document.getElementById("completionText")
    : null;
const completionPracticeAgainBtn =
  typeof document !== "undefined"
    ? document.getElementById("completionPracticeAgainBtn")
    : null;
const completionNewPracticeBtn =
  typeof document !== "undefined"
    ? document.getElementById("completionNewPracticeBtn")
    : null;
const newPracticeConfirm =
  typeof document !== "undefined"
    ? document.getElementById("newPracticeConfirm")
    : null;
const cancelNewPracticeBtn =
  typeof document !== "undefined"
    ? document.getElementById("cancelNewPracticeBtn")
    : null;
const confirmNewPracticeBtn =
  typeof document !== "undefined"
    ? document.getElementById("confirmNewPracticeBtn")
    : null;

let words = [];
let currentIndex = 0;
let previewIndex = 0;
let recognition = null;
let isListening = false;
let suppressRecognitionEndStatus = false;
let intentionalRecognitionStop = false;
let recognitionRestartTimer = null;
let recognitionFatalError = false;
let recognitionStartPending = false;
let recognitionSupported = null;
let recognitionRetryCount = 0;
let recognitionGeneration = 0;
let lastProcessedFinalTranscript = "";
let lastProcessedInterimTranscript = "";
let sessionComplete = false;
let lastScrollIndex = -1;
let lastScrollSessionComplete = false;

function showPracticeView() {
  if (setupView) setupView.hidden = true;
  if (practiceView) practiceView.hidden = false;
  if (activePracticeView) activePracticeView.hidden = false;
  if (completionView) completionView.hidden = true;
  if (newPracticeConfirm) newPracticeConfirm.hidden = true;
}

function showSetupView() {
  if (setupView) setupView.hidden = false;
  if (practiceView) practiceView.hidden = true;
  if (activePracticeView) activePracticeView.hidden = true;
  if (completionView) completionView.hidden = true;
  if (newPracticeConfirm) newPracticeConfirm.hidden = true;
}

function showCompletedView() {
  if (setupView) setupView.hidden = true;
  if (practiceView) practiceView.hidden = false;
  if (activePracticeView) activePracticeView.hidden = true;
  if (completionView) completionView.hidden = false;
  if (newPracticeConfirm) newPracticeConfirm.hidden = true;
}

function clearSetupError() {
  if (setupError) setupError.textContent = "";
}

function hideNewPracticeConfirm() {
  if (newPracticeConfirm) {
    newPracticeConfirm.hidden = true;
  }
}

function showNewPracticeConfirm() {
  if (newPracticeConfirm) {
    newPracticeConfirm.hidden = false;
  }

  if (cancelNewPracticeBtn) {
    cancelNewPracticeBtn.focus();
  }
}

function hasActivePracticeProgress() {
  return (
    !sessionComplete && (currentIndex > 0 || previewIndex > 0 || isListening)
  );
}

function resetSessionState() {
  words = [];
  currentIndex = 0;
  previewIndex = 0;
  lastProcessedFinalTranscript = "";
  lastProcessedInterimTranscript = "";
  sessionComplete = false;
  lastScrollIndex = -1;
  lastScrollSessionComplete = false;
}

function cancelRecognitionRestart() {
  if (recognitionRestartTimer !== null) {
    clearTimeout(recognitionRestartTimer);
    recognitionRestartTimer = null;
  }
}

function stopRecognition({ suppressStatus = false } = {}) {
  intentionalRecognitionStop = true;
  cancelRecognitionRestart();
  recognitionGeneration += 1;

  if (recognition && (isListening || recognitionStartPending)) {
    suppressRecognitionEndStatus = suppressStatus;
    try {
      if (isListening) {
        recognition.stop();
      } else {
        recognition.abort();
      }
    } catch (error) {
      isListening = false;
    }
  }

  isListening = false;
  recognitionStartPending = false;
}

function setReadyStatus() {
  if (recognitionSupported === false) {
    setStatus("Speech recognition is unavailable in this browser.");
    return;
  }

  setStatus("Microphone ready");
}

function resetPracticeInterface() {
  if (display) {
    display.innerHTML = "";
  }

  updateTranscript("");
  updateDebug("", "", false);
  updateProgress();
  setReadyStatus();
}

function resetToSetup({ clearInput = true } = {}) {
  hideNewPracticeConfirm();
  stopRecognition({ suppressStatus: true });
  resetSessionState();
  resetPracticeInterface();
  clearSetupError();

  if (clearInput && input) {
    input.value = "";
  }

  showSetupView();

  if (input) {
    input.focus();
  }
}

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
    .replace(/[.,!?;:()\[\]{}"'“”‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getWordParts(word = "") {
  return normalizeWord(word)
    .replace(/[\-‐‑‒–—―]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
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

function matchesScriptWord(scriptWord, spokenWord) {
  if (!scriptWord || !spokenWord) {
    return false;
  }

  const normalizedScriptWord = normalizeWord(scriptWord);
  const normalizedSpokenWord = normalizeWord(spokenWord);

  return (
    normalizedScriptWord === normalizedSpokenWord ||
    areWordsCompatible(scriptWord, spokenWord)
  );
}

function matchScriptWordAt(spokenWords, scriptIndex, transcriptIndex) {
  const scriptParts = getWordParts(words[scriptIndex]);
  const firstSpokenParts = getWordParts(spokenWords[transcriptIndex]);

  if (
    !scriptParts.length ||
    transcriptIndex >= spokenWords.length ||
    !firstSpokenParts.length
  ) {
    return 0;
  }

  if (
    scriptParts.length > 1 &&
    firstSpokenParts.length === scriptParts.length &&
    scriptParts.every((part, index) =>
      matchesScriptWord(part, firstSpokenParts[index]),
    )
  ) {
    return 1;
  }

  for (let partIndex = 0; partIndex < scriptParts.length; partIndex += 1) {
    const spokenWord = spokenWords[transcriptIndex + partIndex];

    if (!spokenWord || !matchesScriptWord(scriptParts[partIndex], spokenWord)) {
      return 0;
    }
  }

  return scriptParts.length;
}

function matchWords(spokenWords, startIndex = currentIndex) {
  const normalizedWords = getSpeechWords(
    Array.isArray(spokenWords) ? spokenWords.join(" ") : spokenWords,
  );

  if (!normalizedWords.length || startIndex >= words.length) {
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
  const maxTranscriptOffset = Math.min(5, normalizedWords.length - 1);

  for (
    let transcriptOffset = 0;
    transcriptOffset <= maxTranscriptOffset;
    transcriptOffset += 1
  ) {
    let matchedCount = 0;
    let expectedWord = "";
    let heardWord = "";
    let matchType = "no-match";
    let scriptIndex = startIndex;
    let transcriptIndex = transcriptOffset;

    while (
      transcriptIndex < normalizedWords.length &&
      scriptIndex < words.length
    ) {
      const scriptWord = words[scriptIndex];
      const consumedSpokenCount = matchScriptWordAt(
        normalizedWords,
        scriptIndex,
        transcriptIndex,
      );

      if (!consumedSpokenCount) {
        break;
      }

      matchedCount += 1;
      expectedWord = normalizeWord(scriptWord);
      heardWord = normalizedWords[transcriptIndex];
      matchType =
        getWordParts(scriptWord).length > 1
          ? "hyphenated"
          : normalizeWord(scriptWord) === heardWord
            ? "exact"
            : "alias";
      scriptIndex += 1;
      transcriptIndex += consumedSpokenCount;
    }

    if (matchedCount > bestMatch.matchedCount) {
      bestMatch = {
        matchedCount,
        expectedWord,
        heardWord,
        matched: true,
        previewIndex: startIndex + matchedCount,
        matchType,
      };
    }
  }

  return bestMatch;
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
  hideNewPracticeConfirm();
  stopRecognition({ suppressStatus: true });
  setStatus("Speech complete");
  updateProgress();
  updateHighlight();
  if (completionText) {
    completionText.textContent = `100% complete. You completed all ${words.length} words.`;
  }
  showCompletedView();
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

  hideNewPracticeConfirm();
  stopRecognition({ suppressStatus: true });
  clearSetupError();
  updateTranscript("");
  display.innerHTML = "";
  resetSessionState();
  const scriptText = input && input.value ? input.value.trim() : "";
  words = scriptText ? scriptText.split(/\s+/).filter(Boolean) : [];
  showPracticeView();

  if (!words.length) {
    updateProgress();
    updateDebug("", "", false);
    setStatus("Microphone ready");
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

  const match = matchWords(spokenWords, currentIndex);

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

  const match = matchWords(spokenWords, currentIndex);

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

function scheduleRecognitionRestart() {
  if (
    intentionalRecognitionStop ||
    recognitionFatalError ||
    sessionComplete ||
    !words.length ||
    isListening ||
    recognitionStartPending ||
    recognitionRestartTimer !== null
  ) {
    return;
  }

  recognitionRestartTimer = setTimeout(() => {
    recognitionRestartTimer = null;

    if (
      intentionalRecognitionStop ||
      recognitionFatalError ||
      sessionComplete ||
      !words.length ||
      isListening ||
      recognitionStartPending
    ) {
      return;
    }

    setStatus("Listening interrupted — trying to reconnect...");
    recognitionRetryCount += 1;
    startListening({ isRetry: true });
  }, 300);
}

function initSpeechRecognition() {
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) {
    recognitionSupported = false;
    setReadyStatus();
    if (micBtn) {
      micBtn.disabled = true;
      micBtn.textContent = "Speech unavailable";
    }
    return null;
  }

  recognitionSupported = true;
  const speechRecognition = new SpeechRecognitionCtor();
  const generation = recognitionGeneration;
  recognition = speechRecognition;
  speechRecognition.continuous = true;
  speechRecognition.interimResults = true;
  speechRecognition.lang = "en-US";

  speechRecognition.onstart = () => {
    if (
      recognition !== speechRecognition ||
      generation !== recognitionGeneration
    ) {
      speechRecognition.abort();
      return;
    }

    if (intentionalRecognitionStop || sessionComplete) {
      speechRecognition.abort();
      return;
    }

    recognitionStartPending = false;
    isListening = true;
    if (micBtn) {
      micBtn.textContent = "Stop Listening";
    }
    setStatus("Listening...");
  };

  speechRecognition.onresult = (event) => {
    if (
      recognition !== speechRecognition ||
      generation !== recognitionGeneration
    ) {
      return;
    }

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

  speechRecognition.onerror = (event) => {
    if (
      recognition !== speechRecognition ||
      generation !== recognitionGeneration
    ) {
      return;
    }

    recognitionStartPending = false;
    isListening = false;
    if (micBtn) {
      micBtn.textContent = "Start Listening";
    }

    const unrecoverableErrors = new Set([
      "not-allowed",
      "not-available",
      "service-not-allowed",
      "audio-capture",
    ]);

    if (unrecoverableErrors.has(event.error)) {
      recognitionFatalError = true;
    }

    const errorMessages = {
      "not-allowed":
        "Microphone permission denied. Please allow microphone access and try again.",
      "not-available": "Speech recognition is not available on this device.",
      "no-speech": "No speech was detected. Please try again.",
      "audio-capture":
        "The microphone could not be accessed. Please try again.",
      network:
        "Speech recognition is temporarily unavailable due to a network issue.",
      "service-unavailable":
        "The speech recognition service is unavailable. Please try again.",
      "service-not-allowed":
        "Microphone access is blocked. Please allow access and try again.",
      aborted: "Listening was interrupted. Please try again.",
    };

    setStatus(
      errorMessages[event.error] ||
        "Speech recognition could not continue. Try again.",
    );
  };

  speechRecognition.onend = () => {
    if (
      recognition !== speechRecognition ||
      generation !== recognitionGeneration
    ) {
      return;
    }

    recognitionStartPending = false;
    isListening = false;
    if (micBtn) {
      micBtn.textContent = "Start Listening";
    }

    if (suppressRecognitionEndStatus) {
      suppressRecognitionEndStatus = false;
      return;
    }

    if (
      !sessionComplete &&
      !intentionalRecognitionStop &&
      !recognitionFatalError &&
      recognitionRetryCount < 3
    ) {
      scheduleRecognitionRestart();
      return;
    }

    if (!sessionComplete && intentionalRecognitionStop) {
      setStatus("Microphone stopped");
    }
  };

  return speechRecognition;
}

function startListening({ isRetry = false } = {}) {
  if (!recognition) {
    recognition = initSpeechRecognition();
  }

  if (!recognition || isListening || recognitionStartPending) {
    return;
  }

  cancelRecognitionRestart();
  intentionalRecognitionStop = false;
  recognitionFatalError = false;
  if (!isRetry) {
    recognitionRetryCount = 0;
  }
  recognitionStartPending = true;

  try {
    recognition.start();
  } catch (error) {
    recognitionStartPending = false;
    setStatus("Microphone is already starting. Please wait a moment.");
  }
}

function stopListening() {
  stopRecognition({ suppressStatus: false });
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
      if (!input || !input.value.trim()) {
        if (setupError)
          setupError.textContent = "Add a speech before starting practice.";
        input?.focus();
        return;
      }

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

  if (newPracticeBtn) {
    newPracticeBtn.onclick = () => {
      if (hasActivePracticeProgress()) {
        showNewPracticeConfirm();
        return;
      }

      resetToSetup({ clearInput: true });
    };
  }

  if (cancelNewPracticeBtn) {
    cancelNewPracticeBtn.onclick = () => {
      hideNewPracticeConfirm();

      if (newPracticeBtn) {
        newPracticeBtn.focus();
      }
    };
  }

  if (confirmNewPracticeBtn) {
    confirmNewPracticeBtn.onclick = () => {
      resetToSetup({ clearInput: true });
    };
  }

  if (completionPracticeAgainBtn) {
    completionPracticeAgainBtn.onclick = () => {
      renderScript();
    };
  }

  if (completionNewPracticeBtn) {
    completionNewPracticeBtn.onclick = () => {
      resetToSetup({ clearInput: true });
    };
  }

  recognition = initSpeechRecognition();
  showSetupView();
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
