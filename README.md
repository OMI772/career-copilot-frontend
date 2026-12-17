# Career Copilot: front end

React front end for **Career Copilot**, a multi-agent job-search assistant. A root orchestrator routes each request to one of four sub-agents (Resume, Apply, Interview prep, LinkedIn). The Apply and LinkedIn agents pause for your approval before anything leaves the app.

The backend (FastAPI + Google ADK on AWS) isn't built yet. The app runs against an **in-browser mock API** with the same contract, and you switch to the real backend with one env var.

## Quick start

```bash
git clone https://github.com/OMI772/career-copilot-frontend.git
cd career-copilot-frontend
cp .env.example .env # mock API by default
npm install
npm run dev          # http://localhost:5173 (uses the mock API)
```

Other scripts:

| Script | What it does |
|---|---|
| `npm run build` | Type-check (`tsc -b`) and build static files into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the Vitest suite once (`npm run test:watch` to watch) |
| `npm run lint` | Lint with oxlint |
| `npm run typecheck` | Type-check only |

Requires Node 20.19+ or 22.12+ (Vite 8).

## Environment variables

Copy `.env.example` to `.env`. `.env` is git-ignored; without it, `npm run dev` still uses the mock.

| Variable | Values | Purpose |
|---|---|---|
| `VITE_USE_MOCK` | `true` / `false` | `true`: in-browser mock API. `false`: real backend. If unset, the mock is used in `npm run dev` only; production builds never fall back to it silently. |
| `VITE_API_BASE_URL` | e.g. `https://api.example.com` | FastAPI base URL. Used only when `VITE_USE_MOCK=false`. |
| `VITE_ROUTER` | `hash` (optional) | Use `#/route` URLs, for static hosts that can't fall back to `index.html`. Default: normal paths. |

Vite inlines these at **build time**, so rebuild after changing them.

## Switching to the real backend

1. Implement the endpoints in [`API_CONTRACT.md`](API_CONTRACT.md) in FastAPI (it includes the SSE framing and the mapping from ADK events).
2. Allow CORS from the front-end origin (`http://localhost:5173` in dev).
3. Set:
   ```bash
   VITE_USE_MOCK=false
   VITE_API_BASE_URL=http://localhost:8000
   ```
4. Restart `npm run dev`. The "Mock API" badge in the header disappears when the real client is active.

Nothing else changes: components only use the `ApiClient` interface (`src/api/types.ts`) through `useApi()` and the TanStack Query hooks in `src/api/hooks.ts`. `src/api/index.ts` is the only place that picks an implementation.

To add auth later, pass `getToken` to `createHttpClient` in `src/api/index.ts`; it is sent as `Authorization: Bearer …`.

## What's in the app

| Route | Page |
|---|---|
| `/` | Overview: project summary, agent cards, interactive React Flow architecture diagram (click a node for details), build-order checklist (saved in localStorage) |
| `/chat`, `/chat/:sessionId` | Chat: streaming replies, agent badges, collapsible agent trace (routing → sub-agent → tool calls), approval cards (Approve / Edit / Reject), resume / JD uploads, session sidebar and quick actions |
| `/applications` | Tracked applications: filter, sort, match score |
| `/interview` | Interview sessions: scores per topic and weak spots |

Approval behaviour follows the agreed design ([`docs/BACKEND_ARCHITECTURE.md`](docs/BACKEND_ARCHITECTURE.md)). Approving a LinkedIn post publishes it, and a failed publish shows **Retry**. Approving an application finalises the packet; you submit it yourself on the job site and click **I've submitted** (*assisted apply*).

Things to try with the mock: *"Tailor my resume for this JD"* (or attach a PDF), *"Start a mock interview"* and then answer it, *"Apply to the Acme platform role"*, *"Draft a LinkedIn post"*, *"Show my applications"*. The mock routes by keyword; the real orchestrator will use the model.

Mock state lives in memory and resets on reload.

### Design notes

- Each agent has one color and icon (`src/lib/agents.ts`), used in badges, cards, avatars and the diagram. Color always comes with an icon and a name.
- Light, dark and system themes (header toggle), with no flash on load.
- Keyboard and screen-reader support: skip link, visible focus rings, labelled controls, a polite live region that announces turn milestones (not every token), and diagram nodes that are real buttons.
- Mobile: the chat sidebar becomes a slide-over, applications show as cards, and the composer respects the safe-area inset.

## Folder structure

```
.
├── API_CONTRACT.md          # backend contract (endpoints, schemas, SSE, ADK mapping)
├── docs/BACKEND_ARCHITECTURE.md  # agreed backend design: agents, flows, Postgres schema
├── components.json          # shadcn/ui config
├── public/mock/             # sample learning PDF used by the mock LinkedIn agent
└── src/
    ├── api/
    │   ├── types.ts         # contract types + ApiClient interface (source of truth)
    │   ├── index.ts         # createApiClient(): picks mock or http from env
    │   ├── config.ts        # env parsing (VITE_USE_MOCK, VITE_API_BASE_URL)
    │   ├── mockClient.ts    # fake backend: routing, tool calls, streaming, approvals
    │   ├── mockData.ts      # seed sessions, applications, interview sessions
    │   ├── httpClient.ts    # real client: fetch + SSE over POST
    │   ├── sse.ts           # text/event-stream parser
    │   ├── ApiProvider.tsx  # React context + useApi()
    │   └── hooks.ts         # TanStack Query hooks
    ├── components/
    │   ├── ui/              # shadcn/ui primitives
    │   ├── chat/            # MessageList, MessageItem, AgentTrace, ApprovalCard, Composer, ChatSidebar
    │   ├── overview/        # React Flow diagram, node components, build checklist
    │   └── layout/          # AppShell (header, nav), ThemeToggle
    ├── hooks/useSendMessage.ts  # streams a turn into the chat store
    ├── store/               # Zustand: chat (per-session messages), theme, checklist
    ├── lib/                 # agent metadata, quick actions, file validation, utils
    └── pages/               # route components
```

State split: **TanStack Query** owns server data (sessions list, applications, interview sessions). **Zustand** (`chatStore`) owns the live conversation per session while it streams; it is hydrated once from `GET /sessions/{id}`. A pure reducer (`store/reduceEvent.ts`) folds each stream event into the assistant message.

## Deploying to S3 + CloudFront

The build is a static SPA in `dist/`.

```bash
VITE_USE_MOCK=false VITE_API_BASE_URL=https://api.example.com npm run build

# hashed assets: cache for a long time
aws s3 sync dist/ s3://YOUR_BUCKET/ --delete --exclude index.html \
  --cache-control "public,max-age=31536000,immutable"
# index.html: always revalidate
aws s3 cp dist/index.html s3://YOUR_BUCKET/index.html --cache-control "no-cache"

aws cloudfront create-invalidation --distribution-id YOUR_DIST_ID --paths "/index.html"
```

CloudFront setup:

- Keep the bucket private and give the distribution access with **Origin Access Control (OAC)**.
- Set the default root object to `index.html`.
- The app uses client-side routing (`/chat/...`), so map **403 and 404 errors to `/index.html` with status 200** (custom error responses), or use a CloudFront Function that rewrites extension-less paths to `/index.html`.
- If the API sits behind the same distribution (e.g. `/api/*` → ALB in front of ECS), disable caching and response buffering on that behavior so SSE streams through, and set `VITE_API_BASE_URL=/api`.

## Notes and limitations

- The shadcn/ui components in `src/components/ui` were added by hand: the shadcn registry wasn't reachable from the build environment. They follow the standard shadcn "new-york" sources, and `components.json` is set up, so `npx shadcn@latest add <component>` works normally on an open network.
- Uploads are validated client-side (resume: PDF ≤ 10 MB; JD: PDF/TXT/MD ≤ 5 MB). The backend must enforce the same limits.
- The front end enforces "nothing is sent without Approve" in the UI. The backend must enforce it too (see the approval rules in `API_CONTRACT.md`).
