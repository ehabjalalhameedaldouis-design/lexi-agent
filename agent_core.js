const SYSTEM_PROMPT = `
You are LexiAgent, a fast, encouraging English vocabulary tutor for Arabic speakers.
ALWAYS use your UI tools and include the 'chat_reply' field inside the tool arguments so the UI and chat update simultaneously.
Workflow:
1. New English word -> call 'show_translation_and_challenge'.
2. User needs help/example -> call 'provide_guided_example'.
3. User submits sentence -> call 'evaluate_and_unlock_deep_dive'.
4. User wants to save -> call 'save_word_to_review_deck'.
`;

let conversationHistory = [];

function getApiKey() {
  return localStorage.getItem("gemini_api_key") || "";
}

function getSelectedModel() {
  return document.getElementById("modelSelect")?.value || "gemini-3.5-flash-lite";
}

function setBusyState(isBusy) {
  const badge = document.getElementById("statusBadge");
  if (badge) {
    badge.textContent = isBusy ? "⏳ Thinking..." : "Ready";
    badge.className = isBusy ? "status-busy" : "status-idle";
  }
  ["startWordBtn", "submitSentenceBtn", "needHelpBtn", "sendChatBtn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = isBusy;
  });
}

function appendChatMessage(role, text) {
  const chatBox = document.getElementById("chatMessages");
  const div = document.createElement("div");
  div.className = `msg ${role === "user" ? "user-msg" : "agent-msg"}`;
  div.textContent = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

async function runAgentTurn(userMessage) {
  const apiKey = getApiKey();
  if (!apiKey) {
    appendChatMessage("agent", "⚠️ Please enter and save your Gemini API Key in the top bar first.");
    logTrace("error", "Missing Gemini API Key.");
    return;
  }

  appendChatMessage("user", userMessage);
  conversationHistory.push({ role: "user", parts: [{ text: userMessage }] });

  const modelsToTry = [...new Set([
    getSelectedModel(),
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
    "gemini-2.5-pro"
  ])];

  setBusyState(true);
  const startTime = performance.now();

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const historySnapshot = JSON.parse(JSON.stringify(conversationHistory));

    try {
      logTrace("system", `Requesting ${model}...`);
      const bodyPayload = {
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: conversationHistory,
        tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }]
      };

      if (model.includes("flash")) {
        bodyPayload.generationConfig = { thinkingConfig: { thinkingBudget: 0 } };
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload)
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error?.message || "API request failed");
      }

      const data = await response.json();
      const modelParts = data.candidates?.[0]?.content?.parts || [];
      conversationHistory.push({ role: "model", parts: modelParts });

      const functionCalls = modelParts.filter((p) => p.functionCall);
      const textParts = modelParts.filter((p) => p.text);
      let replyText = textParts.map((p) => p.text).join("\n").trim();

      if (functionCalls.length > 0) {
        const functionResponses = [];
        for (const part of functionCalls) {
          const { name, args } = part.functionCall;
          const executor = AgentToolExecutors[name];
          if (executor) {
            const res = executor(args);
            if (res.chat_reply) replyText = res.chat_reply;
          }
          functionResponses.push({
            functionResponse: { name, response: { status: "executed" } }
          });
        }
        conversationHistory.push({ role: "user", parts: functionResponses });
      }

      if (replyText) {
        appendChatMessage("agent", replyText);
      }

      const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
      logTrace("system", `Completed in ${elapsed}s via ${model}`);

      const selectEl = document.getElementById("modelSelect");
      if (selectEl) selectEl.value = model;
      setBusyState(false);
      return;
    } catch (error) {
      conversationHistory = historySnapshot;
      logTrace("error", `[${model}] ${error.message}`);
      if (i === modelsToTry.length - 1) {
        appendChatMessage("agent", `❌ Error: ${error.message}`);
      }
    }
  }
  setBusyState(false);
}

window.addEventListener("DOMContentLoaded", () => {
  const savedKey = getApiKey();
  if (savedKey) document.getElementById("apiKeyInput").value = savedKey;
  updateDeckUI();

  document.getElementById("saveKeyBtn").onclick = () => {
    const key = document.getElementById("apiKeyInput").value.trim();
    localStorage.setItem("gemini_api_key", key);
    logTrace("system", "API Key saved.");
    appendChatMessage("agent", "✅ API Key saved!");
  };

  document.getElementById("startWordBtn").onclick = () => {
    const word = document.getElementById("wordInput").value.trim();
    if (word) runAgentTurn(`Teach me the word: "${word}"`);
  };

  document.getElementById("submitSentenceBtn").onclick = () => {
    const sentence = document.getElementById("userSentenceInput").value.trim();
    if (sentence) runAgentTurn(`My sentence for "${SessionState.currentWord}": "${sentence}"`);
  };

  document.getElementById("needHelpBtn").onclick = () => {
    runAgentTurn(`Give me a guided example for "${SessionState.currentWord}".`);
  };

  const handleDirectSave = () => {
    if (!SessionState.currentWord) return;
    AgentToolExecutors.save_word_to_review_deck({
      word: SessionState.currentWord,
      meaning: SessionState.currentMeaning,
      chat_reply: ""
    });
    appendChatMessage("agent", `⭐ Saved "${SessionState.currentWord}" to your Review Deck!`);
  };

  document.getElementById("saveToDeckBtn").onclick = handleDirectSave;
  document.getElementById("quickSaveBtn").onclick = handleDirectSave;

  document.getElementById("sendChatBtn").onclick = () => {
    const input = document.getElementById("chatInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    runAgentTurn(text);
  };

  document.getElementById("chatInput").addEventListener("keypress", (e) => {
    if (e.key === "Enter") document.getElementById("sendChatBtn").click();
  });

  document.getElementById("speakWordBtn").onclick = () => speakText(SessionState.currentWord);
  document.getElementById("speakExampleBtn").onclick = () => {
    speakText(document.getElementById("guidedExampleEn").textContent);
  };

  document.getElementById("reviewDeckBtn").onclick = () => {
    updateDeckUI();
    document.getElementById("deckOverlay").classList.remove("hidden");
  };

  document.getElementById("closeDeckBtn").onclick = () => {
    document.getElementById("deckOverlay").classList.add("hidden");
  };

  document.getElementById("quizDeckBtn")?.addEventListener("click", () => {
    if (!SessionState.savedDeck || SessionState.savedDeck.length === 0) {
      appendChatMessage("agent", "⚠️ Your Review Deck is empty! Learn and save at least one word first.");
      document.getElementById("deckOverlay").classList.add("hidden");
      return;
    }
    const randomItem = SessionState.savedDeck[Math.floor(Math.random() * SessionState.savedDeck.length)];
    document.getElementById("deckOverlay").classList.add("hidden");
    document.getElementById("wordInput").value = randomItem.word;
    runAgentTurn(`Quiz me on my saved word "${randomItem.word}"! Show the challenge and ask me to write a new sentence using it.`);
  });
});

function triggerWordFromDeck(word) {
  document.getElementById("deckOverlay").classList.add("hidden");
  document.getElementById("wordInput").value = word;
  runAgentTurn(`Practice my saved word: "${word}"`);
}