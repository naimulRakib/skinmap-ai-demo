# AI, MCP and automation

One rule decides what goes where: **fixed rules raise alarms and set times, Gemini explains and prioritises, a doctor decides.**

| Layer | Does | Never does |
|---|---|---|
| Rules (`src/core`) | Decision state, day schedule, UV alerts, red flags | Guess |
| Gemini | Photo description, Bengali coaching, doctor briefs, choosing which tools to call | Raise an alarm, change products or a patient's routine |
| Safety gate (`check_message_safety`) | Blocks diagnosis, cure and prescription claims, after the model has answered | Get skipped by the model |
| MCP server (`/api/mcp`) | Gives any AI client the app's real data and rules, read-only | Return names, notes or photos |
| n8n | Runs jobs on time, connects events to people | Hold medical logic |

## MCP server

Runs inside the app: `http://localhost:3000/api/mcp` (Streamable HTTP, `Authorization: Bearer <CLINIC_API_KEY>`, and `demo-clinic-key` in demo mode, which sees synthetic patients only).

`list_patients` · `get_patient` · `get_doctor_brief` · `get_uv_forecast` · `plan_skin_day` · `check_message_safety` · `get_labeling_progress`, and the prompt `clinic_round`.

Claude Code picks it up from `.mcp.json` when started in this folder. Then ask, for example: *"Use skinmap: who should I see first today, and why?"*

## n8n

```bash
npm run demo         # the app
npm run automation   # n8n in Docker, http://localhost:5679 (create the owner account on the first visit)
```

It has its own container and data, so it does not touch another n8n on this computer. `npm run automation -- stop` stops it. `-- reset-workflows` imports the workflows again and overwrites edits made in n8n.

| Workflow | Starts | Result |
|---|---|---|
| Sun guard | hourly, 5:00-18:00 | Sunscreen reminders from the live UV, also when the app is closed |
| Clinic morning | 8:00 daily | Who needs review, and photos waiting for an expert label |
| Urgent review | immediately, when a patient sharing with the clinic needs review | Alert with a portal link |
| Clinic AI agent | the doctor's question in the n8n chat | Gemini + MCP tools + safety gate |

**Try it now:** open sun guard or clinic morning and run it with **Run now**. The message is in the last node's input.

**Turn on Telegram:** make a bot with @BotFather, put `TELEGRAM_USER_CHAT_ID=` and `TELEGRAM_DOCTOR_CHAT_ID=` in `automation/n8n/.env`, run `npm run automation` again, then add the bot token as a credential on the Telegram nodes, enable them and publish the workflow.

**Turn on the AI agent:** add a Google Gemini credential to the **Gemini** node (`gemini-3.8-flash`). Sample patients only: Google's terms do not allow Gemini in clinical practice.

## Limits

- Demo-grade access: one shared key. Set your own `CLINIC_API_KEY` before the app is reachable from outside this computer.
- The sun guard serves one city and one chat. Personal reminders come from the app itself, for people with an account.
- Message text goes through Telegram's servers, which is why it has patient ids and links only.
