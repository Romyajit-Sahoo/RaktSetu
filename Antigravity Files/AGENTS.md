# AGENTS.md

Instructions for AI coding agents (Google Antigravity and others) working on RaktaSetu AI.

**Before any task:** read `PROJECT_CONTEXT.md` and `PRD.md`. Follow them. If a request conflicts with them, stop and ask.

---

## 1. General engineering rules

- Follow clean code principles: clear names, small functions, single responsibility
- Don't unnecessarily rewrite existing code. Change only what the task needs
- Follow the existing folder structure (see `README.md` section 9). Do not invent new top-level folders
- Don't duplicate components or functions. Search the codebase first and reuse
- Write reusable components. Put shared UI in `frontend/src/components/`
- Handle errors properly: catch, return meaningful messages, never swallow errors silently
- Never hardcode API keys, secrets or passwords. Use environment variables. Update `.env.example` with blank values only
- Test changes before marking tasks complete. Run the app and the relevant tests, and report what you ran
- Don't install unnecessary dependencies. Prefer what is already in `package.json`. Justify any new package in one line
- Explain important architectural changes in your reply and in `docs/` when they matter

## 2. Project-specific rules

### Safety (non-negotiable)
- AI only understands and extracts. It never chooses a donor, certifies eligibility or makes medical decisions
- Never show a request as "submitted" until the server has stored it
- Never show "fulfilled" or "blood arranged" unless authorised staff confirmed it
- Donor matches are **potential** donors. Final screening is by qualified professionals
- Hospital verification must happen before donors are alerted
- Never say blood is unavailable everywhere. Say it could not be confirmed

### Privacy and consent
- Check recorded consent before using a donor's location or contacting them
- Never expose donor phone numbers to patients
- Donor alerts contain only: blood group, component, general area, request reference
- Never log personal data (names, phones, locations, transcripts)
- Use synthetic data only. Never add real personal data to seeds, tests or fixtures
- Tracking uses long random tokens. Never use sequential or guessable IDs

### Backend
- Layering: route → controller → service → model. Keep business logic in services
- Validate all input (Zod or Joi) on every route
- Protect routes with the auth middleware and a role check
- Authenticate Socket.IO handshakes with JWT. Use the defined rooms only
- Emit socket events only after the database write succeeds
- Write an audit log entry for every important state change
- Wrap AI providers in adapters. Validate AI output against a schema before using it. Low confidence means ask the user, never guess
- AI providers: speech uses the Whisper Flow free tier, extraction uses the Gemini free tier. Keys come only from env (`STT_API_KEY`, `GEMINI_API_KEY`). Handle rate limits (HTTP 429) with retry and backoff, then fall back to mock mode or the manual form. Never send real personal data to free-tier AI during development
- Keep a mock AI mode so the project runs without keys
- Use async/await with a central error handler. No unhandled promise rejections

### Frontend
- Voice-first, icon-first, one question per screen
- Every user-facing string goes through i18n (`en.json`, `hi.json`, `or.json`). No hardcoded text
- Body text 18px or larger, buttons 56px or taller, high contrast
- Audio support on every patient screen
- Always show a confirmation screen with read-back before creating a request
- Offline drafts live in IndexedDB and show an orange "Not sent yet" badge until the server confirms
- Keep bundles light for low bandwidth: no heavy images, libraries or animations
- Handle loading, empty and error states in every view

### Naming and style
- Backend files: `camelCase.js` with suffixes (`bloodRequest.controller.js`, `matching.service.js`)
- React components: `PascalCase.jsx`. Hooks: `useSomething.js`
- Constants in one place. No magic numbers (timeouts go in config)
- Comments explain why, not what

## 3. Before you finish a task

1. Does it follow `PROJECT_CONTEXT.md` and `PRD.md`?
2. Did you reuse existing code instead of duplicating?
3. Are errors handled and inputs validated?
4. Are there any hardcoded secrets or personal data? Remove them
5. Did you run and test it? State exactly what you tested
6. Did you add dependencies? List them and why
7. Did you change architecture? Explain it

## 4. When unsure

Ask a short clarifying question instead of guessing, especially on anything touching medical logic, consent, privacy or authentication.
