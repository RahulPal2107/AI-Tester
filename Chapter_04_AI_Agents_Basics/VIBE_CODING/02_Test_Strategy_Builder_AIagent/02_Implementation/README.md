# Test Strategy Builder

Jira issue ID → backend reads it (read-only) → LLM fills `../01_plan/Teststrategy_Template.md` → shown in browser.

```
npm install
npm start     # http://localhost:3002
```
Config: reads `../../.env` (`VIBE_CODING/.env`): `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `GROQ_API_KEY`. Secrets stay on the server. LLM (Groq or Ollama) is chosen on the Settings page.

Note: no design was supplied, so the UI mirrors the Test Plan app. Output is a DRAFT for human review.
