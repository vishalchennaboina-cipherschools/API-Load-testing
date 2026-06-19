# 🚀 k6 Load Testing Project (API Performance Testing)

## 📌 Overview

This project performs **API load testing** using **k6**.
It tests the performance, scalability, and reliability of backend APIs
under concurrent user load across multiple sites.

The project is designed with:

- Environment-based configuration (`.env`)
- Multi-site support (CipherSchools & Codefir)
- Smoke / Load / Stress test types
- Custom metrics & thresholds
- Cloudflare bypass support
- SharedArray for realistic multi-user simulation

---

## 🧰 Tech Stack

- **k6** → Load testing tool
- **Node.js** → Runner script with dotenv (`run.js`)
- **JavaScript (ES Modules)** → Test scripting

---

## 📁 Project Structure

load-test /

├── config/
│   ├── cipherschools.js     # thresholds & stages for CipherSchools
│   └── codefir.js           # thresholds & stages for Codefir
├── data/
│   └── users.json           # student credentials (SharedArray)
├── results/
│   └── summary.json         # auto-generated test output (gitignored)
├── tests/
│   ├── smoke.js             # 2 VUs — quick sanity check
│   ├── load.js              # normal traffic
│   └── stress.js            # heavy traffic — find breaking point
├── .env                     # environment variables
├── .gitignore
├── package.json
├── README.md
├── run.js                   # Node.js test runner
└── script.js                # main k6 test script

---

## ⚙️ Setup Instructions

### 1️⃣ Install Dependencies

```bash
npm install
```

### 2️⃣ Install k6

```bash
# Windows
choco install k6

# macOS
brew install k6
```

Verify:

```bash
k6 version
```

---

## 🔑 Environment Configuration

Your `.env` file:

```env
# ─── Site Selection ───────────────────────────
SITE=cipherschools           # cipherschools | codefir
TEST_TYPE=load               # smoke | load | stress

# ─── Base URL ─────────────────────────────────
BASE_URL=https://qa.cipherschools.com/

# ─── API Endpoints ────────────────────────────
COURSES_API=/api/v1/courses/all
BATCH_API=/api/v1/batches/user
FREE_API=/api/v1/free-access

# ─── Query Params ─────────────────────────────
LIMIT=12
DEVICE_ID=test-device-123

# ─── Cloudflare Bypass ────────────────────────
CF_CLEARANCE=               # paste cf_clearance cookie here

# ─── Auth (optional) ──────────────────────────
TOKEN=

# ─── Load Config ──────────────────────────────
VUS=5
DURATION=30s
```

> ⚠️ **CF_CLEARANCE** expires every 30 mins to 24 hours.
> To refresh: Chrome → DevTools → Application → Cookies → copy `cf_clearance`

---

## ▶️ Running Tests

```bash
# CipherSchools
npm run cipher:smoke      # 2 VUs  — quick sanity check
npm run cipher:load       # 10 VUs — normal traffic
npm run cipher:stress     # 100 VUs — find breaking point

# Codefir (exam site)
npm run codefir:smoke
npm run codefir:load
npm run codefir:stress

# Run using SITE + TEST_TYPE from .env
npm run default
```

Or run directly:

```bash
node run.js cipherschools smoke
node run.js cipherschools load
node run.js codefir stress
```

---

## 🌐 Adding a New Site

This project supports **multiple sites** out of the box.
To add a new site, follow these steps:

### 1️⃣ Register the Site in `run.js`

Open `run.js` and add your new site inside the `SITES` object:

```javascript
const SITES = {
    cipherschools: { ... },  // already exists
    codefir:       { ... },  // already exists

    // ✅ Add your new site here
    newsite: {
        BASE_URL:    'https://your-new-site.com',
        COURSES_API: '/api/v1/your-endpoint',
        BATCH_API:   '/api/v1/your-endpoint',
        FREE_API:    '/api/v1/your-endpoint',
    },
};
```

### 2️⃣ Add a Config File in `config/`

Create `config/newsite.js` with your thresholds and stages:

```javascript
export const options = {
    stages: [
        { duration: '30s', target: 5  },
        { duration: '1m',  target: 10 },
        { duration: '30s', target: 0  },
    ],
    thresholds: {
        http_req_failed:   ['rate<0.10'],
        http_req_duration: ['p(95)<3000'],
    },
};
```

### 3️⃣ Add Scripts in `package.json`

```json
"newsite:smoke":  "node run.js newsite smoke",
"newsite:load":   "node run.js newsite load",
"newsite:stress": "node run.js newsite stress"
```

### 4️⃣ Update `.env`

```env
SITE=newsite
BASE_URL=https://your-new-site.com
COURSES_API=/api/v1/your-endpoint
BATCH_API=/api/v1/your-endpoint
FREE_API=/api/v1/your-endpoint
```

### 5️⃣ Fix Cookie Jar in `script.js` (One-time fix)

Make sure the Cloudflare cookie uses `BASE_URL` instead of a hardcoded URL:

```javascript
// ❌ Before (hardcoded)
jar.set('https://qa.cipherschools.com/', 'cf_clearance', CF_CLEARANCE);

// ✅ After (dynamic)
jar.set(BASE_URL, 'cf_clearance', CF_CLEARANCE);
```

> ⚠️ This only needs to be done **once** — all future sites will work automatically.

### 6️⃣ Run Your New Site

```bash
npm run newsite:smoke     # quick sanity check
npm run newsite:load      # normal traffic
npm run newsite:stress    # heavy traffic
```

---

## 📋 New Site Checklist

| Step | What | File |

| 1 | Register site with endpoints | `run.js` |
| 2 | Add stages & thresholds | `config/newsite.js` |
| 3 | Add npm run scripts | `package.json` |
| 4 | Update base URL & endpoints | `.env` |
| 5 | Fix cookie jar (one-time) | `script.js` |
| 6 | Run and verify | terminal |

---

> 💡 **Tip:** If the new site has **different API endpoints or auth**,
> update the checks inside `script.js` to match the new site's response structure.

## 📊 What is Tested

### 🔹 APIs Covered

| API | Endpoint | Auth Required |

| Courses API | `/api/v1/courses/all` | No |
| Batch API | `/api/v1/batches/user` | Optional |
| Free Access API | `/api/v1/free-access` | No |

### 🔹 Metrics Tracked

| Metric | Description |

| `http_req_duration` | Response time per request |
| `http_req_failed` | % of failed requests |
| `failed_requests` | Custom failure counter |
| `network_fail` | Status 0 (connection dropped) |

---

## 🎯 Thresholds

| Test Type | Failure Rate | Response Time |

| Smoke | < 10% | p(95) < 3000ms |
| Load | < 10% | p(95) < 3000ms |
| Stress | < 10% | p(95) < 5000ms |

If thresholds fail → test marked as ❌ failed

---

## 📈 Sample Insights

From test runs:

- System stable up to ~15–20 concurrent users
- Beyond that:
  - ❌ Increased failures (~30%+)
  - ❌ Timeouts (Status 0)
  - ⚠️ Cloudflare blocks (Status 403/503)
  - ⚠️ Slower response times (p95 > 3s)

> 👉 Indicates Cloudflare protection + backend scalability limits

---

## 🛡️ Cloudflare Handling

This project handles Cloudflare protection by:

- Sending **browser-like headers** (`User-Agent`, `Sec-Fetch-*`)
- Passing **`cf_clearance` cookie** via cookie jar
- **Retry logic** — retries up to 2x on `status 0` or `503`
- **Low VU count** — avoids triggering rate limits

/**
 - script.js — CipherSchools Enterprise k6 Load Test Suite
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║   Course / Batch Detail Flow — Change Log Addition               ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * [16] COURSE-STAGES & LECTURE ENDPOINTS ADDED
 *      Reverse-engineered from the Playwright journey:
 *        Courses → Batches → Specific Batch → Lectures → Start Lecture
 *        → Videos / Article / Test tabs → Practice → Stages → Problems
 *        → Assignments → Tests → Stage Tests → Additional Tests
 *        → Projects → Resources → Updates → Support
 *
 *      loadCourseStages()        — GET /api/v3/course-stages?courseId={id}
 *      loadLectureVideo(filter)  — GET /api/v3/course-stages/video?courseId={id}&videoSeqNo={seq}&page=1&limit=15&filter={all|test|article}
 *      loadCourseStagesTests()   — GET /api/v3/course-stages/tests?courseId={id}&page=1&limit=1&type=test
 *      loadBatchProjects()       — GET /api/v1/batches/projects?batchId={id}&page=1&limit=10&search=&status=all
 *      loadBatchResources()      — GET /api/v1/batches/get?batchId={id}&type=resources&page=1&limit=100
 *      loadBatchUpdates()        — GET /api/v1/batches/get?batchId={id}&type=updates&page=1&limit=6
 *      loadBatchSupport()        — GET /api/v1/feedbacks/batch/support?id={id}&page=1&limit=100&filter=all
 *
 *      NOTE: loadPractice() and loadPracticeProblems()/loadAssignments() and
 *      loadBatchTests() already existed and cover the Practice/Problems/
 *      Assignments/Stage-Tests tabs — they are reused as-is, just called at
 *      the correct point in the new flow below.
 *
 * [17] NEW ENV VARS
 *      VIDEO_SEQ_NO — the videoSeqNo query param captured from the "Start Now"
 *                     lecture action (base64-looking token, e.g. 'NTg3OQ==').
 *                     [NEEDS NETWORK VERIFICATION FROM BROWSER DEVTOOLS] — the
 *                     value is almost certainly per-lecture/per-user; the
 *                     constant default below is only a placeholder captured
 *                     from one HAR trace and may not be reusable across VUs.
 *
 * [18] COURSE-STAGES THRESHOLDS
 *      Per-endpoint P95 + failure count thresholds added for every new step,
 *      matching the global SLA used elsewhere (P95 < 3s / P99 < 5s).
 *
 * [19] FLOW POSITION
 *      New steps run as Step 4a–4h, between "Login → Batch" and the existing
 *      Practice/Problems/Assignments/Batch-Tests chain, mirroring the order a
 *      real user clicks through tabs on the lecture page. Labs flow (Step 7+)
 *      is unchanged and still runs last.
 *
 * [20] SAFE DEFAULTS
 *      All new steps follow the existing handleResponse() pattern: on failure
 *      they log and return null but DO NOT abort the VU (these are secondary
 *      tabs, not part of the critical path), except loadCourseStages() which
 *      gates the rest of the new block since it represents the entry point of
 *      the lecture page.
 *
 * Previous change log entries [1]–[15] unchanged — see original header above.
 */
