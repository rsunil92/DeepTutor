# Astitvam (DeepTutor) — User Guide, Features & Modules

This guide explains how to use the application, what each feature and mode does, and how the modular architecture is organized.

---

## 1. Getting Started

1. **Sign In / Register:**
   - The first user who registers becomes the **Admin**.
   - Additional users can register at `/register` or be provisioned by the Admin under **Admin → Users** (`/admin/users`).
2. **Configure AI Models (Admin):**
   - Open **Settings → Providers** to add your API provider (OpenAI, Gemini, Anthropic, OpenRouter, etc.) and credentials.
   - Open **Settings → Language models** to select your active chat model, and optionally configure **Embedding models** (for Knowledge Bases), **Search** (for web search), **Voice** (TTS/STT), and **Multimodal generation** (image/video).
   - If you have non-admin users, grant them access to models in **Admin → Users**.
3. **Start Learning:**
   - Use the **Mode** selector in the chat composer to pick how you want to work, or navigate using the left sidebar to **Knowledge Bases**, **Learning** (Mastery, Reading, Books, Practice), **Co-Writer**, **Notebooks**, **Calendar**, or **Partners**.

---

## 2. Chat & Learning Modes (Capabilities)

In the chat composer, click **Mode** to switch between multi-stage capabilities:

| Mode | What It Does | Best For |
| --- | --- | --- |
| **Chat** (`chat`) | Default single agentic loop with tool use | Everyday Q&A, explanations, quick coding/math help |
| **Ask Questions** (`ask_questions`) | Interactive clarification loop before answering | Ambiguous problems where you want guided scoping |
| **Deep Solve** (`deep_solve`) | Step-by-step structured problem solving with planning tools | Complex math, physics, or engineering problems |
| **Deep Question** (`deep_question`) | Ideation → generation of structured practice questions | Creating quizzes and exam-style problems |
| **Deep Research** (`deep_research`) | Rephrasing → decomposing → researching → reporting | In-depth multi-source research reports with citations |
| **Visualize** (`visualize`) | Analyzing → generating → reviewing (SVG, Chart.js, Mermaid, HTML, or Manim) | Diagrams, charts, flowcharts, and interactive visuals |
| **Math Animator** (`math_animator`) | Concept analysis → design → Manim code generation → render output | Animated math videos *(requires `manim` + `ffmpeg`)* |
| **Mastery Path** (`mastery_path`) | Guided learning loop with diagnostics, Feynman checks, and spaced review | Mastering a full topic systematically |
| **Immersive Reading** (`immersive_reading`) | Document- or timestamp-grounded reading & media companion | Studying PDFs, EPUBs, and lecture videos side-by-side |
| **Video Lesson** (`video_lesson`) | Remotion-based lesson generation with TTS narration | Interactive narrated video lessons in the browser |

---

## 3. On-Demand Tools

In **Settings → Tools** (or via CLI `--tool`), you can toggle 8 optional tools that the AI invokes automatically when helpful:

| Tool | Purpose |
| --- | --- |
| `brainstorm` | Breadth-first idea exploration with rationale |
| `web_search` | Live web search with citations |
| `paper_search` | Search arXiv preprints |
| `zotero_search` | Search a configured Zotero reference library |
| `reason` | Dedicated deep-reasoning LLM call |
| `geogebra_analysis` | Analyze math images into GeoGebra commands |
| `imagegen` | Generate images |
| `videogen` | Generate videos |

Additional context-gated tools (`rag`, memory, notebooks, skills, MCP/CLI tools, `exec`, `ask_user`, mastery navigation) mount automatically based on your active workspace and mode.

---

## 4. Key Workspaces & Features

### Knowledge Bases (`/knowledge-bases`)
- Upload PDFs, Word docs, Markdown, or link GitHub repositories and web documentation URLs.
- Documents are indexed (e.g., via LightRAG or PageIndex) so you can ground any chat, Deep Solve, or Deep Research turn in your own sources.

### Learning Hub (`/learning`)
- **Mastery Paths (`/learning/mastery`):** Turn any topic or document into a structured curriculum with modules, knowledge points, diagnostic quizzes, Feynman explanations, and spaced repetition reviews.
- **Immersive Reading (`/learning/reading`):** Read PDFs/EPUBs or watch videos with inline annotations, translations, vocabulary capture, and grounded Q&A.
- **Books (`/learning/books`):** Author and compile structured multi-chapter books from your learning intent and knowledge sources.
- **Practice & Question Bank (`/learning/practice`):** Practice generated questions with AI grading (`quiz_judge`).

### Co-Writer & Notebooks (`/co-writer`, `/notebooks`)
- **Co-Writer:** Draft, edit, and import Word (`.docx`) documents with AI-assisted rewriting and formatting.
- **Notebooks:** Save highlights, notes, and chat excerpts into organized study notebooks.

### Organization & Memory (`/calendar`, `/kanban`, `/memory`)
- **Calendar & Task Board:** Track study sessions, scheduled tasks, and review reminders.
- **Memory:** Persistent learner memory across conversations (with L1/L2/L3 views and knowledge graph).

### Partners & Agents (`/partners`, `/agents`)
- Connect external IM channels (e.g., Telegram, Slack, DingTalk, WhatsApp, Matrix) or external coding agents (Claude Code, Codex, Grok, etc.).

### Research Collaboration (`/settings/collaboration`)
- Connect with other registered users via mutual requests.
- View each other's **Learning Dashboard** (mastery %, topics studied, active/completed paths, time spent).
- Explicitly share and preview **Knowledge Bases**, **Mastery Paths**, and **Deep Research reports** (with **Real-time** WebSocket or **Async** sync modes and an in-app **Notifications** bell).

---

## 5. Modules Overview

DeepTutor is organized into modular packages declared in `deeptutor/modules/manifests/`:

| Category | Modules |
| --- | --- |
| **Core & Runtime** | `core`, `server`, `web`, `providers` |
| **Knowledge & Parsing** | `knowledge`, `parsing`, `parser-docling`, `parser-liteparse`, `parser-markitdown`, `parser-pymupdf4llm` |
| **Learning & Authoring** | `mastery`, `reading`, `books`, `questions`, `co-writer`, `notebook`, `memory` |
| **Research & Problem Solving** | `research`, `solve` |
| **Visual & Media** | `visualize`, `renderer-manim`, `video-lesson`, `audio-overview` |
| **Productivity & Channels** | `calendar`, `partners` |

Inspect module status from the CLI:

```bash
deeptutor module list
deeptutor plugin list
```

---

## 6. Administration & Reset

- **User Management (`/admin/users`):** Create users, switch presets between **Standard** (full capabilities) and **Learner** (restricted learning surface), grant models/KBs, and reset user passwords.
- **App Reset (`Settings → General → Reset all configurations`):** Completely resets the app to a fresh state, removing all connections, chats, learning progress, knowledge bases, collaborations, accounts, and saved configurations.
