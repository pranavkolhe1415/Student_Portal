# Student Portal Development — Enterprise Academic & Project Collaboration System

A full-stack academic governance and project collaboration platform connecting **Admins**, **Faculty (Staff)**, and **Students**.

## Architecture & Tech Stack
- **Frontend:** React 18 (Vite), React Router, **Vanilla CSS3** (structured BEM stylesheets + CSS Custom Properties, zero Tailwind), **GSAP**, **Framer Motion**, Lucide icons.
- **Backend:** Node.js, Express.js, JWT Authentication & Role-Based Access Control (`Admin`, `Staff`, `Student`).
- **Database & ODM:** MongoDB + Mongoose schemas (`User`, `Group`, `Task`, `Submission`, `Meeting`, `Notification`) with strict validation, indexing, and automatic in-memory MongoDB fallback (`mongodb-memory-server`) for zero-config local testing.
- **File Storage:** Local Multer storage with clean AWS S3 (`@aws-sdk/client-s3`) swap via `STORAGE_PROVIDER=s3`.
- **Optional AI Service:** Modular `server/services/aiService.js` ready for local **Ollama** or **Whisper** integration with deterministic structured fallback.

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure environment:**
   Copy `.env.example` or `server/.env.example` to `server/.env` (default `USE_MEMORY_DB=true` boots an automatic in-memory MongoDB instance and seeds realistic sample data if empty).
3. **Run backend & frontend:**
   ```bash
   # Terminal 1
   npm run dev:server
   # Terminal 2
   npm run dev:client
   ```
4. **Optional standalone seed (when using external MongoDB):**
   ```bash
   npm run seed
   ```

## Demo Credentials (Password: `Password@123`)
- **Admin:** `admin@portal.edu` (Dr. Eleanor Vance)
- **Staff (Faculty):** `julian.mercer@portal.edu` (Prof. Julian Mercer)
- **Student:** `student@portal.edu` (Aarav Sharma)

## Containerized Deployment
```bash
docker compose up --build
```
