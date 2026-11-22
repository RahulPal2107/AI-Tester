# AI Test Case Generator

Enter a Jira issue ID → read-only fetch from Jira → LLM fills `../01_plan/testcase_template.md` → Markdown shown with Copy / Download.

## Run
```
npm install
npm start        # builds the frontend, serves http://localhost:3001
```
Config is read from `../../.env` (`JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `GROQ_API_KEY`); it can also be set on the Settings page (kept in memory only, never written to disk or sent back to the browser). Ollama (local) is selectable in Settings.

## Layout
`src/backend` (Express: config, http, jira, llm, cases, server) · `src/frontend` (React/Vite: Main page, Settings page)

## Verified (live)
Jira test connection, Groq test connection, generation for a real issue (AW-2), invalid ID (400) and unknown issue (404 message).
Not verified live: Ollama, 401/403 paths, Jira Cloud only (API v3).

## Limitations
- Jira is only ever read (GET). Jira text is passed to the LLM as data, but prompt injection cannot be fully excluded.
- Output quality depends on the ticket: missing info yields "Insufficient information to determine."
- Output is a DRAFT and needs human review; the model may not follow the template perfectly.
- Acceptance criteria are taken from the description and any custom field named "acceptance".
