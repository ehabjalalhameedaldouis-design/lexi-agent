# LexiAgent — Autonomous AI Vocabulary Tutor

  **LexiAgent** is a browser-native, zero-backend AI agent application built for the **Zyrelyx Global AI Hackathon**. Unlike traditional static dictionaries or generic chat wrappers, LexiAgent uses **Gemini Function Calling** to autonomously orchestrate the web UI, guide learners through active recall challenges, adapt to user struggles with contextual examples, and build a persistent spaced-review vocabulary deck.

---

## 🏗️ System Architecture

```text
+-------------------------------------------------------------------+
|                        Browser Client (UI)                        |
|  [Stage Panel: Translation | Guided Example | Challenge | Network] |
|  [Agent Panel: Interactive Chat | Real-Time Execution Trace]       |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                   Agent Core Runtime (agent_core.js)              |
|  • Single-Turn Tool + Reply Payload (50% latency reduction)       |
|  • Multi-Model Auto-Fallback (3.5-flash-lite -> 3-flash -> 2.5)   |
|  • Conversation State & Error Recovery                            |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                  UI Tool Executors (agent_tools.js)               |
|  1. show_translation_and_challenge()                              |
|  2. provide_guided_example()                                      |
|  3. evaluate_and_unlock_deep_dive()                               |
|  4. save_word_to_review_deck()                                    |
+-------------------------------------------------------------------+
```
## ✨ Key Engineering Highlights

**Autonomous UI Orchestration (Not a Chat Wrapper):**

The agent directly manipulates DOM state and pedagogical progression. Instead of dumping walls of text, it dynamically reveals components based on the learner's state (Translation -> Active Recall Challenge -> Guided Example on demand -> Word Network).

**Single-Turn Latency Optimization:**

Each tool declaration embeds a mandatory chat_reply parameter, enabling simultaneous UI mutation and conversational feedback in a single Gemini API round-trip (~1.0s response time).

**Resilient Multi-Model Auto-Fallback:**

Automatically handles rate limits, quota exhaustion, and model deprecations by snapshotting conversation history and seamlessly failing over across Gemini models (gemini-3.5-flash-lite, gemini-3-flash-preview, gemini-2.5-flash, gemini-2.5-pro).

**Full Observability (Execution Trace):**

Includes a live execution trace panel logging every tool invocation, fallback event, and response latency in real time.

## 🚀 How to Run Locally

Clone this repository:

git clone https://github.com/YOUR_USERNAME/lexi-agent.git
cd lexi-agent

Serve locally using Python or open index.html in any modern browser:

python3 -m http.server 8000
Open http://localhost:8000, enter your free Gemini API Key in the top bar, and start learning.

## 🛠️ Tech Stack
**Frontend:** Vanilla HTML5, CSS3 (Responsive Dark UI), ES6+ JavaScript

**AI & Orchestration:** Google Gemini REST API (generateContent + Function Declarations)

**Speech & Storage:** Web Speech Synthesis API (en-US), Browser localStorage
