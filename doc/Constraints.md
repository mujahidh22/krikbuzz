# Project constraints

- Keep the agreed Express 5, PostgreSQL and TypeScript stack and preserve the [required HTTP and WebSocket contracts](architecture.md#required-routes).
- Keep SQL and transaction handling in `backend/src/database/`. Never reset live history, reuse a committed sequence or broadcast an uncommitted ball.
- Never trust client roles, expose secrets, or log passwords, tokens or rejected chat text.
- Never let AI requests block scoring or use model-generated numbers as match facts.
- Keep changes within the active feature or bug. Never discard unrelated work, edit unrelated modules or publish externally without authorization.
- The user approved Node.js, TypeScript, Express 5, the PostgreSQL driver, their type definitions, React, Vite and `ws` together. Ask before adding any other direct dependency. Document each meaningful choice in [Decisions](Decisions.md).
- Keep frontend and backend installs independent. Do not import source across project folders, commit local `.env` files or send server configuration to the browser.
- Keep the records current. Never mark unrun checks as passing.
