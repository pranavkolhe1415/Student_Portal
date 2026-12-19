# Deployment Readiness & Guide — Student Portal

## 1. Deployment Readiness Review

**Current Live Deployment Status:** **Not Deployed** (no verified public production URL exists).

**Existing Deployment Scaffolding Inspected in Repository:**
- `docker-compose.yml` — Defines 3 services (`mongo:7.0`, `server`, `client`) with persistent volumes (`mongo_data`, `server_uploads`).
- `server/Dockerfile` — `node:22-alpine` image running `npm ci --omit=dev` and `CMD ["node", "server.js"]` on port `5000`.
- `client/Dockerfile` — Multi-stage build (`node:22-alpine` Vite build → `nginx:alpine` serving `/app/dist` on port `80`).
- `client/nginx.conf` — Serves SPA fallback (`try_files $uri $uri/ /index.html`) and proxies `/api/` and `/uploads/` to `http://server:5000`.

### Gaps & Checklist Before Public Production Deployment
1. **Replace Placeholder Secrets:** `docker-compose.yml` sets `JWT_SECRET: change_this_production_secret`, and `server/middleware/auth.js` + `server/socket.js` carry development fallback strings. Production must inject a strong `JWT_SECRET` via environment variables / secret manager.
2. **Add `/socket.io/` Proxy in `client/nginx.conf`:** `client/nginx.conf` currently proxies `/api/` and `/uploads/` to `http://server:5000`, whereas Socket.IO real-time messaging/notifications also require WebSocket proxying for `/socket.io/`.
3. **Disable Auto-Seeding of Demo Accounts in Production:** `server/server.js` automatically runs `seedDatabase()` when `User.countDocuments() === 0`, creating seeded demo accounts for local development. Production deployments should initialize an admin account securely instead of seeding demo credentials.
4. **Configure Persistent Object Storage:** `STORAGE_PROVIDER=local` writes uploads to local disk (`server_uploads` volume). Multi-instance cloud deployments should configure `STORAGE_PROVIDER=s3` with `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`.
5. **Set Explicit `CLIENT_URL` CORS Origin:** Configure `CLIENT_URL` to your exact HTTPS frontend domain (e.g., `https://portal.example.com`).

---

## 2. Option A: Docker Compose Deployment (Self-Hosted / VM)

```bash
# 1. Clone the repository and check out the branch
git clone https://github.com/pranavkolhe1415/Student_Portal.git
cd Student_Portal
git checkout feature/student-portal-improvements

# 2. Update production environment values (especially JWT_SECRET & CLIENT_URL)
#    Do not commit secrets to Git.

# 3. Build and start mongo, server, and client containers
docker compose up --build -d

# 4. Verify health endpoint
curl http://localhost:5000/api/health
```

---

## 3. Option B: Split Cloud Deployment (Render / Railway + Vercel / Netlify + MongoDB Atlas)

### Step 1: Database (MongoDB Atlas)
1. Create a MongoDB Atlas cluster and database user with least-privilege access.
2. Whitelist your backend host IP (or VPC peering) and copy the `mongodb+srv://...` connection string.

### Step 2: Backend (`server/` on Render / Railway / Fly.io)
- **Root Directory:** `server`
- **Build Command:** `npm install` (or `npm ci --omit=dev`)
- **Start Command:** `npm start` (`node server.js`)
- **Health Check Path:** `/api/health`
- **Required Environment Variables:**
  - `PORT=5000` (or platform-assigned port)
  - `NODE_ENV=production`
  - `MONGO_URI=<your-mongodb-atlas-uri>`
  - `JWT_SECRET=<strong-random-secret>`
  - `JWT_EXPIRES_IN=7d`
  - `CLIENT_URL=<https://your-frontend-domain>`
  - `STORAGE_PROVIDER=s3` (recommended for ephemeral cloud disks) + AWS credentials, or `local` with persistent disk

### Step 3: Frontend (`client/` on Vercel / Netlify / Static Nginx)
- **Root Directory:** `client`
- **Build Command:** `npm run build` (`vite build`)
- **Output Directory:** `dist`
- **Reverse Proxy / Rewrites:**
  - Because `client/src/services/api.js` uses relative `API_BASE = '/api'` and `SocketContext` connects to the same origin, configure Vercel `rewrites` (or Netlify `_redirects` / Nginx `proxy_pass`) to forward `/api/*`, `/uploads/*`, and `/socket.io/*` to your deployed backend URL.
  - Otherwise, update `API_BASE` and socket URL configuration to use `VITE_API_URL` before deploying frontend and backend on separate origins.
