const SessionState = {
  currentWord: "",
  currentMeaning: "",
  savedDeck: JSON.parse(localStorage.getItem("lexi_deck") || "[]")
};

function logTrace(type, message) {
  const traceLog = document.getElementById("traceLog");
  const item = document.createElement("div");
  item.className = `trace-item ${type}`;
  const time = new Date().toLocaleTimeString([], { hour12: false });
  item.textContent = `[${time}] ${message}`;
  traceLog.appendChild(item);
  traceLog.scrollTop = traceLog.scrollHeight;
}

function speakText(text) {
  if (!text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

function updateDeckUI() {
  document.getElementById("deckCount").textContent = SessionState.savedDeck.length;
  const list = document.getElementById("savedWordsList");
  list.innerHTML = "";

  if (SessionState.savedDeck.length === 0) {
    list.innerHTML = "<p class='muted-text'>No saved words yet.</p>";
    return;
  }

  SessionState.savedDeck.forEach((item) => {
    const row = document.createElement("div");
    row.className = "deck-item";
    row.innerHTML = `
      <div>
        <strong>${item.word}</strong> — <span style="color:var(--success)">${item.meaning}</span>
      </div>
      <button class="btn-primary" onclick="triggerWordFromDeck('${item.word}')">Practice</button>
    `;
    list.appendChild(row);
  });
}

// كل أداة تحتوي على chat_reply لتحديث الشاشة والدردشة في طلب API واحد سريع
const AGENT_TOOL_DECLARATIONS = [
  {
    name: "show_translation_and_challenge",
    description: "Displays the Arabic translation and opens the sentence-writing challenge.",
    parameters: {
      type: "OBJECT",
      properties: {
        word: { type: "STRING" },
        arabic_meaning: { type: "STRING" },
        part_of_speech: { type: "STRING" },
        challenge_instruction: { type: "STRING" },
        chat_reply: { type: "STRING", description: "Short encouraging message in Arabic asking the user to write a sentence." }
      },
      required: ["word", "arabic_meaning", "part_of_speech", "challenge_instruction", "chat_reply"]
    }
  },
  {
    name: "provide_guided_example",
    description: "Shows a guided English example sentence right above the input box.",
    parameters: {
      type: "OBJECT",
      properties: {
        example_en: { type: "STRING" },
        example_ar: { type: "STRING" },
        chat_reply: { type: "STRING", description: "Short Arabic message encouraging the user to try writing their own sentence now." }
      },
      required: ["example_en", "example_ar", "chat_reply"]
    }
  },
  {
    name: "evaluate_and_unlock_deep_dive",
    description: "Evaluates the user's sentence and reveals alternative meanings, synonyms, and antonyms.",
    parameters: {
      type: "OBJECT",
      properties: {
        is_correct: { type: "BOOLEAN" },
        feedback_ar: { type: "STRING" },
        alternative_meanings: { type: "ARRAY", items: { type: "STRING" } },
        synonyms: { type: "ARRAY", items: { type: "STRING" } },
        antonyms: { type: "ARRAY", items: { type: "STRING" } },
        chat_reply: { type: "STRING", description: "Short Arabic summary of feedback and invitation to explore synonyms." }
      },
      required: ["is_correct", "feedback_ar", "alternative_meanings", "synonyms", "antonyms", "chat_reply"]
    }
  },
  {
    name: "save_word_to_review_deck",
    description: "Saves the word to the review deck.",
    parameters: {
      type: "OBJECT",
      properties: {
        word: { type: "STRING" },
        meaning: { type: "STRING" },
        chat_reply: { type: "STRING" }
      },
      required: ["word", "meaning", "chat_reply"]
    }
  }
];

const AgentToolExecutors = {
  show_translation_and_challenge: ({ word, arabic_meaning, part_of_speech, challenge_instruction, chat_reply }) => {
    logTrace("tool", `Tool: show_translation_and_challenge("${word}")`);
    SessionState.currentWord = word;
    SessionState.currentMeaning = arabic_meaning;

    document.getElementById("exampleBox").classList.add("hidden");
    document.getElementById("deepDiveCard").classList.add("hidden");
    document.getElementById("sentenceFeedbackBox").classList.add("hidden");
    document.getElementById("userSentenceInput").value = "";

    document.getElementById("targetWordTitle").textContent = word;
    document.getElementById("partOfSpeechBadge").textContent = part_of_speech;
    document.getElementById("arabicMeaningText").textContent = arabic_meaning;
    document.getElementById("translationCard").classList.remove("hidden");

    document.getElementById("challengePromptText").textContent = challenge_instruction;
    const chCard = document.getElementById("challengeCard");
    chCard.classList.remove("hidden");
    chCard.scrollIntoView({ behavior: "smooth", block: "nearest" });

    return { chat_reply };
  },

  provide_guided_example: ({ example_en, example_ar, chat_reply }) => {
    logTrace("tool", `Tool: provide_guided_example()`);
    document.getElementById("guidedExampleEn").textContent = example_en;
    document.getElementById("guidedExampleAr").textContent = example_ar;
    const exBox = document.getElementById("exampleBox");
    exBox.classList.remove("hidden");
    exBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    document.getElementById("userSentenceInput").focus();

    return { chat_reply };
  },

  evaluate_and_unlock_deep_dive: ({ is_correct, feedback_ar, alternative_meanings, synonyms, antonyms, chat_reply }) => {
    logTrace("tool", `Tool: evaluate_and_unlock_deep_dive(valid=${is_correct})`);

    const fbBox = document.getElementById("sentenceFeedbackBox");
    fbBox.textContent = feedback_ar;
    fbBox.style.borderColor = is_correct ? "var(--success)" : "var(--warning)";
    fbBox.classList.remove("hidden");

    const altList = document.getElementById("altMeaningsList");
    altList.innerHTML = "";
    (alternative_meanings || []).forEach((m) => {
      const li = document.createElement("li");
      li.textContent = m;
      altList.appendChild(li);
    });

    const synContainer = document.getElementById("synonymsChips");
    synContainer.innerHTML = "";
    (synonyms || []).forEach((syn) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = syn;
      chip.onclick = () => {
        document.getElementById("wordInput").value = syn;
        document.getElementById("startWordBtn").click();
      };
      synContainer.appendChild(chip);
    });

    const antContainer = document.getElementById("antonymsChips");
    antContainer.innerHTML = "";
    (antonyms || []).forEach((ant) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = ant;
      antContainer.appendChild(chip);
    });

    const deepCard = document.getElementById("deepDiveCard");
    deepCard.classList.remove("hidden");
    deepCard.scrollIntoView({ behavior: "smooth", block: "start" });

    return { chat_reply };
  },

  save_word_to_review_deck: ({ word, meaning, chat_reply }) => {
    logTrace("tool", `Tool: save_word_to_review_deck("${word}")`);
    const exists = SessionState.savedDeck.some((w) => w.word.toLowerCase() === word.toLowerCase());
    if (!exists) {
      SessionState.savedDeck.push({ word, meaning, savedAt: new Date().toISOString() });
      localStorage.setItem("lexi_deck", JSON.stringify(SessionState.savedDeck));
      updateDeckUI();
    }
    return { chat_reply };
  }
};