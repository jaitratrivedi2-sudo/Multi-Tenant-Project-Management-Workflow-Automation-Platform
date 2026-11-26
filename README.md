# WorkSphere – Multi-Tenant Project Management & Workflow Automation Platform

WorkSphere is a production-grade, multi-tenant SaaS project management and workflow automation platform engineered with strict organization-level data isolation, role-based access control, optimistic concurrency control, real-time background queues, and an integrated Python analytics engine.

---

## 1. System Architecture

WorkSphere is built with a distributed micro-service and worker architecture:

- **Frontend**: Next.js 14 App Router, React 18, TypeScript, TailwindCSS, Zustand, TanStack Query, Radix UI.
- **Core API Backend**: Node.js, Express, TypeScript, Prisma ORM, PostgreSQL 16.
- **Analytics Service**: Python 3.10+, FastAPI, Pydantic v2, SQLAlchemy 2, Pandas, NumPy.
- **Background Worker**: BullMQ, Redis 7, Nodemailer (SMTP), AWS S3 / MinIO file storage.
- **Reverse Proxy**: Nginx with rate-limiting, SSL termination, and security headers.
- **CI/CD**: GitHub Actions matrix workflows for linting, testing, security auditing, and container building.

---

## 2. Key Modules & Capabilities

1. **Multi-Tenancy & Security**:
   - Organization-scoped database records (`orgId`).
   - Tenant isolation middleware resolving organization context via `X-Org-Id` or route params.
   - Granular RBAC (`OWNER`, `ADMIN`, `MEMBER`, `AUDITOR`).
   - JWT authentication with secure refresh-token rotation and token revocation.
2. **Project & Task Management**:
   - Hierarchical projects, milestones, tasks, subtasks, comments, and attachments.
   - Kanban board, timeline view, and task filtering.
   - **Optimistic Concurrency Control**: Prevents silent overwrite conflicts during simultaneous multi-user updates using integer task versioning.
3. **Workflow Automation & Real-Time Queues**:
   - Rule-based triggers (e.g. status changes, task assignment, milestone deadlines).
   - Redis-backed BullMQ job queues for notifications, email delivery, and analytics tasks.
4. **Advanced Python Processing & Analytics**:
   - Memory-efficient streaming CSV chunk processor.
   - Real-time project health scoring, risk assessment (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), team workload distribution, and cycle-time calculations.

---

## 3. Quick Start & Execution

Refer to [RUN_GUIDE.md](RUN_GUIDE.md) for full Windows and Docker instructions.

### Run with Docker Compose:
```bash
docker-compose up --build
```

### Local Verified URLs:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:4000/api/v1
- **Backend Swagger UI**: http://localhost:4000/api/docs
- **FastAPI Analytics API & Docs**: http://localhost:8000/docs
- **Health Check**: http://localhost:4000/health

---

## 4. Testing

Run all automated test suites:

- **Frontend Tests (Vitest)**:
  ```bash
  cd frontend && npm test
  ```
- **Backend Tests (Jest)**:
  ```bash
  cd backend && npm test
  ```
- **Python Processor (Pytest)**:
  ```bash
  cd python-processor && pytest tests/ -v
  ```
- **FastAPI Analytics (Pytest)**:
  ```bash
  cd analytics-service && pytest tests/ -v
  ```

See [TEST_REPORT.md](TEST_REPORT.md) and [PROJECT_AUDIT_REPORT.md](PROJECT_AUDIT_REPORT.md) for full audit reports and scorecards.
