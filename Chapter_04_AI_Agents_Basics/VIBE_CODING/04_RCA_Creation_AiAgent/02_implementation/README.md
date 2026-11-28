# Jira RCA Generator

Enter a Jira ticket ID → backend reads the description, comments and attached logs → Groq writes an RCA following `src/backend/template.md` → review → confirm → posted as a Jira comment.

## Run
```bash
npm install
npm start        # builds frontend, serves http://localhost:3001
```
## Config
The backend loads the nearest `.env` in a parent folder: `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `GROQ_API_KEY` (Jira Cloud, REST v3). Settings page values override these per browser (localStorage); secrets never go to the frontend. Jira user needs browse, read-attachment and add-comment permissions.

## Logs
Attachments are streamed (constant memory), so archives of several hundred MB work: plain logs, `.gz`, `.tar`, `.tar.gz`/`.tgz`. Inside a tar, text logs are scanned line by line and summarised (size, error counts, top error patterns with first/last occurrence, first/last lines); the 6 most error-heavy files are detailed, others listed. Images, `.mcap`, `.zip`, nested `.gz`, binaries and JSON > 200 KB are skipped and reported. Limits: 5 attachments, 6 GB scanned. The model sees summaries only (~8k chars), so findings are based on a subset. Secrets are redacted before the LLM, UI and Jira comment.

## Notes
- Only Jira write: add comment, after an explicit confirm click.
- Not verified against live Jira/Groq unless you run it with real credentials; the model can still be wrong — review before posting.
