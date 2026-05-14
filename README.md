# AI Resume Builder

Full-stack **AI-powered ATS resume** application: **Node.js + Express**, **MongoDB (Mongoose)**, **vanilla HTML/CSS/JS** client. Uses **Google Gemini** (defaults to **`gemini-2.0-flash`** with automatic fallbacks; older IDs like `gemini-1.5-flash` often return **404** from the API) and/or **Hugging Face Inference API** (`mistralai/Mistral-7B-Instruct-v0.2`). UI uses a **light (white) theme** and **Roman (serif) typography**.

Set **`GEMINI_MODEL`** in `.env` to pin a specific model name from [Google’s model list](https://ai.google.dev/gemini-api/docs/models/gemini) if your project requires it.

## Features

1. **Case 1 — Analyze existing resume**  
   Upload `.txt` / `.pdf` or paste resume text, paste a **job description**, pick **Gemini** or **Hugging Face**, run **Analyze & generate ATS resume**. You get **ATS-style score**, **missing keywords**, **suggestions**, and an **optimized resume** text.

2. **Case 2 — Create a new resume**  
   Fill **personal info**, **experience** (add more rows), **education**, **skills**, **projects**, **certifications**, plus **job description**, then analyze the same way.

3. **Auth & storage**  
   **Register / login** with JWT. Resumes and AI outputs are stored in **MongoDB** (Atlas recommended).

4. **Exports**  
   On the results page: **Copy**, **PDF** (jsPDF), **DOCX** (docx via ESM), **Save to my account**.

---

## Folder layout

```
ai-resume-builder/
├── server/
│   ├── config/db.js
│   ├── models/User.js
│   ├── models/Resume.js
│   ├── middleware/authMiddleware.js
│   ├── controllers/authController.js
│   ├── controllers/resumeController.js
│   ├── controllers/aiController.js
│   ├── routes/auth.js
│   ├── routes/resume.js
│   ├── routes/ai.js
│   └── index.js
├── client/
│   ├── index.html
│   ├── dashboard.html
│   ├── builder.html
│   ├── result.html
│   ├── css/style.css
│   └── js/auth.js, builder.js, ai.js, dashboard.js, result.js (ES module)
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

---

## Local setup

### 1. Prerequisites

- **Node.js 18+** (uses global `fetch` on the server for Hugging Face).
- **MongoDB Atlas** account (free) **or** a local MongoDB instance.

### 2. Install dependencies

```bash
cd ai-resume-builder
npm install
```

### 3. Environment variables

Copy the example file and edit values:

```bash
cp .env.example .env
```

Edit `.env`:

| Variable         | Purpose                                      |
|-----------------|----------------------------------------------|
| `PORT`          | Server port (default `5000`)                 |
| `MONGO_URI`     | MongoDB connection string                    |
| `JWT_SECRET`    | Long random string for signing JWTs          |
| `GEMINI_API_KEY`| [Google AI Studio](https://aistudio.google.com) |
| `GEMINI_MODEL`  | Optional. Pin a model ID (default: tries `gemini-2.0-flash` then fallbacks) |
| `HF_API_KEY`    | [Hugging Face](https://huggingface.co) token |
| `NODE_ENV`      | `development` or `production`                |

### 4. Run the server

```bash
npm run dev
```

Open **http://localhost:5000** — you should see the login page.

- **Health check:** `GET http://localhost:5000/api/health` → `{ "ok": true }` (for uptime monitors).

- API base: `http://localhost:5000/api/...`
- Static UI is served from the `client/` folder by Express.

---

## MongoDB Atlas (free cloud) — step by step

1. Go to [https://www.mongodb.com/atlas](https://www.mongodb.com/atlas) and sign up.
2. Create an **organization** and a **project**.
3. **Build a cluster** → choose **FREE (M0)** → pick the nearest **AWS** region.
4. **Database Access** → **Add New Database User**  
   - Example username: `resumeAdmin`  
   - Strong password → save it.
   - Role: **Read and write to any database** (or `readWrite` on your DB).
5. **Network Access** → **Add IP Address** → **Allow access from anywhere** `0.0.0.0/0` (fine for learning; tighten for production).
6. **Clusters** → **Connect** → **Drivers** → copy the **connection string**.
7. Replace `<password>` with your database user password and set a database name, e.g.  
   `...mongodb.net/ai_resume_builder?retryWrites=true&w=majority`  
8. Put the full string in `.env` as `MONGO_URI`.

### Optional: test Atlas from your terminal with `mongosh`

Install MongoDB Shell if you do not have it: see [MongoDB Shell install](https://www.mongodb.com/docs/mongodb-shell/install/).

```bash
mongosh "mongodb+srv://resumeAdmin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/ai_resume_builder"
```

If the prompt connects without auth errors, your URI and network access are correct. You can list collections after the app has run:

```javascript
show collections
db.users.find().limit(1)
```

*(Collection names will appear after Mongoose creates them, e.g. `users`, `resumes`.)*

### Local MongoDB with Docker (alternative)

```bash
docker run -d --name mongo-resume -p 27017:27017 -e MONGO_INITDB_ROOT_USERNAME=admin -e MONGO_INITDB_ROOT_PASSWORD=secret mongo:7
```

Then set:

```env
MONGO_URI=mongodb://admin:secret@127.0.0.1:27017/ai_resume_builder?authSource=admin
```

---

## API keys (free tiers)

### Google Gemini

1. [https://aistudio.google.com](https://aistudio.google.com) → **Get API key**.
2. Put the key in `.env` as `GEMINI_API_KEY`.
3. In the UI, choose **Google Gemini** as the provider.

### Hugging Face

1. [https://huggingface.co](https://huggingface.co) → **Settings** → **Access Tokens** → create a token with **read** access.
2. Put it in `.env` as `HF_API_KEY`.
3. Free inference can return **503** while the model **cold-starts** — wait and retry.

---

## Deployment

### Option A — Render (single web service)

1. Push this folder to **GitHub** (do **not** commit `.env`; use `.env.example` only in git).
2. [https://render.com](https://render.com) → **New** → **Web Service** → connect the repo.
3. **Build command:** `npm install`  
   **Start command:** `node server/index.js`
4. In **Environment**, add all variables from `.env` (`MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `HF_API_KEY`, `PORT` if needed).
5. Deploy and open the given **`.onrender.com`** URL.

### Option B — Railway

1. [https://railway.app](https://railway.app) → **New Project** → **Deploy from GitHub**.
2. Select the repo; set **Start** to `node server/index.js`.
3. Add the same environment variables in **Variables**.
4. Redeploy on every push if CI/CD is enabled.

### Option C — Split frontend / backend

- **Backend** (this repo’s `server/` + same `package.json` start): Railway or Render as above.
- **Frontend only**: not required here because Express already serves `client/`. If you host the client on **Vercel** as static files, set the client’s API base URL to your backend origin (you would need small code changes to use an absolute API URL and **CORS** on the server for that origin).

---

## Security notes

- Never commit real `.env` values.
- Use a long random `JWT_SECRET` in production.
- Prefer restricting Atlas IP ranges to your server IPs instead of `0.0.0.0/0` when you know them.

---

## Troubleshooting

| Issue | What to check |
|--------|----------------|
| `MongoDB connection error` | `MONGO_URI`, password encoding (`@` in password → URL-encode), Atlas IP allowlist |
| `401` on `/api/ai/*` | Logged in? `Authorization: Bearer <token>` present |
| Gemini errors | Valid `GEMINI_API_KEY`; if you still see 404, set `GEMINI_MODEL=gemini-2.0-flash` (see [models doc](https://ai.google.dev/gemini-api/docs/models/gemini)) |
| HF 503 | Cold start — retry after ~30–60 seconds |
| DOCX/PDF buttons | Internet access for CDN; allow popups only if the browser blocks downloads |

---

## License

MIT — use and modify freely for learning and portfolio projects.
