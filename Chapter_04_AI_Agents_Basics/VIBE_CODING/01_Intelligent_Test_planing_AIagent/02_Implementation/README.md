# Jira Test Plan Generator

Enter a Jira issue ID → backend reads it from Jira (read-only) → LLM fills `../01_plan/Testplan_Template.md` → shown in the browser.

## Setup
Needs Node 18+.
```
npm install
npm start        # builds frontend, serves app + API on http://localhost:3001
```
For frontend/backend dev separately: `npm run build` then `node src/backend/server.js`.

## Configuration
The backend reads `../../.env` (`VIBE_CODING/.env`, not `config.md`) with: `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `GROQ_API_KEY`.
Secrets never reach the browser (shown as "(saved)"). Edits on the Settings page live in memory only.
LLM: Groq (default model `openai/gpt-oss-120b`) or local Ollama (`http://localhost:11434`, model `llama3`) – choose in Settings.

## Layout
`src/backend` – `server.js` (API), `jira.js`, `llm.js`, `plan.js`, `config.js`, `http.js`
`src/frontend` – React (Vite): Main page + Settings page

## Verified
- Build, server start, `.env` loading, secret masking, input validation: yes.
- Live Jira connection test: yes. Missing issue → clear 404 message: yes.
- Groq connection test: yes. Full plan generation on a real issue: not run (no issue key available).
- No mocks used.

## Limitations
Plan quality depends on the model; it is a DRAFT for human review. Only the Jira ticket text is used as input.
