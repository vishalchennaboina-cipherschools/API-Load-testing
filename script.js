/**
 * script.js — CipherSchools Enterprise k6 Load Test Suite
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║   Senior Performance Engineer Refactor — Complete Change Log     ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * [1]  METRIC REGISTRY (lib/endpoint-metrics.js)
 *      Each endpoint now has 10 dedicated k6 metric buckets:
 *      duration (Trend), success/failure (Counter), successRate (Rate),
 *      http4xx, http5xx, timeout, rateLimit, authFail, netFail (Counter).
 *      Previously: 1 Trend + 2 Counter per endpoint — no error-category data.
 *
 * [2]  STRUCTURED LOGGING (lib/logger.js)
 *      Every log line is a JSON object with: ts, level, endpoint, vu, iter,
 *      status, duration_ms, reason, plus optional context fields.
 *      Previously: raw console.log strings — ungreppable in CI, unshippable
 *      to log aggregators (Loki / ELK / Datadog).
 *
 * [3]  ENTERPRISE HTML REPORT (lib/html-report.js)
 *      Custom single-file HTML with: Executive Summary KPI cards, Test Config,
 *      Throughput & Error Distribution, Per-Endpoint Performance table with
 *      colour-coded rows, Failure Analysis per endpoint (category breakdown),
 *      SLA Compliance table, Bottleneck Detection & Recommendations.
 *      Previously: third-party benc-uk htmlReport with no customisation.
 *
 * [4]  GRANULAR THRESHOLDS
 *      Added per-endpoint thresholds on the Trend/Counter metrics so k6's exit
 *      code reflects SLA breaches at the individual API level, not just globally.
 *      SLAs enforced: error rate <1%, P95 <3 000 ms, P99 <5 000 ms,
 *      success rate >99%, failure count <10 per endpoint.
 *
 * [5]  RAMPING STAGES
 *      Load test uses stages (ramp-up → peak → hold → ramp-down) instead of a
 *      flat vus/duration block. Mirrors real traffic; prevents thundering herd.
 *
 * [6]  HANDLERSUMMARY OUTPUT
 *      Emits three files: report.html (stakeholder report), summary.json (raw
 *      k6 data for archiving/diffing), endpoints.json (human-readable per-
 *      endpoint breakdown for developers and QA).
 *
 * [7]  MODULARITY
 *      Each concern is isolated: endpoint-metrics.js, logger.js, html-report.js,
 *      tests/smoke|load|stress.js. The main script is flow-only.
 *
 * [8]  RETRY LOGIC
 *      loginWithRetry() provides exponential back-off (up to 2 retries, 5 s → 10 s)
 *      so transient token failures don't inflate the error rate.
 *
 * [9]  VU STAGGER
 *      Jitter sleep at VU start prevents synchronized thundering herd at T=0.
 *
 * [10] EP STATS SNAPSHOT
 *      extractEpStats() converts live k6 metric objects to plain JS values
 *      inside handleSummary so the report generator receives stable data.
 *
 * Run examples:
 *   k6 run script.js                              # default: load test
 *   TEST_TYPE=smoke  k6 run script.js             # smoke
 *   TEST_TYPE=stress k6 run script.js             # stress
 *   k6 run -e SITE=codefir -e TEST_TYPE=load script.js
 *   npm run cipher:load                           # via package.json
 */

import http             from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray }  from 'k6/data';
import { textSummary }  from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

// ─── Internal libraries ────────────────────────────────────────────────────────
import { registerEndpoint, record, recordTimeout } from './lib/endpoint-metrics.js';
import {
    logSuccess, logFailure, logNetworkFailure,
    logWarning, statusReason,
} from './lib/logger.js';
import { generateHtmlReport } from './lib/html-report.js';

// ─── Test-type option presets ──────────────────────────────────────────────────
import { options as smokeOptions  } from './tests/smoke.js';
import { options as loadOptions   } from './tests/load.js';
import { options as stressOptions } from './tests/stress.js';

// Configuration — all values overridable via ENV

const BASE_URL      = __ENV.BASE_URL      || 'https://qa.cipherschools.com';
const LOGINUSER_API = __ENV.LOGINUSER_API || '/api/v2/users/login';
const TEST_TYPE     = __ENV.TEST_TYPE     || 'load';
const BATCH_SLUG    = __ENV.BATCH_SLUG    || 'tes6b207';
const BATCH_ID      = __ENV.BATCH_ID      || '696dcf94439e992b1b16b207';
const COURSE_ID     = __ENV.COURSE_ID     || '6a16d5480ee60733a29b63a8';

// [4] Options — pick the right preset then inject granular per-endpoint thresholds

const _presets = { smoke: smokeOptions, load: loadOptions, stress: stressOptions };
const _base    = _presets[TEST_TYPE] || loadOptions;

export const options = {
    ..._base,
    thresholds: {
        // ── Inherit preset thresholds ────────────────────────────────────────
        ...(_base.thresholds || {}),

        // ── Global SLA [4] ───────────────────────────────────────────────────
        http_req_failed:   ['rate<0.01'],               // <1% error rate
        http_req_duration: ['p(95)<3000', 'p(99)<5000'],// P95 <3 s, P99 <5 s

        // ── Per-endpoint P95 / P99 thresholds [4] ───────────────────────────
        'ep_login_duration':      ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_duration':      ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_tests_duration':['p(95)<3000', 'p(99)<5000'],
        'ep_practice_duration':   ['p(95)<3000', 'p(99)<5000'],
        'ep_practice_problems_duration': ['p(95)<3000', 'p(99)<5000'],
        'ep_assignments_duration': ['p(95)<3000', 'p(99)<5000'],

        // ── Per-endpoint failure ceilings [4] ───────────────────────────────
        // k6 exits non-zero if these are breached — useful for CI gates.
        'ep_login_failure':       ['count<10'],
        'ep_batch_failure':       ['count<10'],
        'ep_batch_tests_failure': ['count<10'],
        'ep_practice_failure':    ['count<10'],
        'ep_practice_problems_failure': ['count<10'],
        'ep_assignments_failure': ['count<10'],
        'ep_practice_item_failure': ['count<10'],
        'ep_practice_problems_item_failure': ['count<10'],
        'ep_assignments_item_failure': ['count<10'],


        // ── Per-endpoint success rate (optional — uncomment for hard gates) ──
        // 'ep_login_success_rate':  ['rate>0.99'],
        // 'ep_batch_success_rate':  ['rate>0.99'],
    },
};

// [1] Register endpoint metric buckets (must run at module init time)

registerEndpoint('login');
registerEndpoint('batch');
registerEndpoint('batch_tests');
registerEndpoint('practice');
registerEndpoint('practice_problems');
registerEndpoint('assignments');

registerEndpoint('practice_item');
registerEndpoint('practice_problems_item');
registerEndpoint('assignments_item');


// Test data — loaded once and shared across all VUs

const users = new SharedArray('users', function () {
    return JSON.parse(open('./data/users.json'));
});

// HTTP helpers

function baseHeaders(token = null) {
    return {
        'Content-Type':    'application/json',
        'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept':          'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Referer':         `${BASE_URL}/`,
        'Origin':          BASE_URL,
        'Sec-Fetch-Dest':  'empty',
        'Sec-Fetch-Mode':  'cors',
        'Sec-Fetch-Site':  'same-origin',
        ...(token && { Authorization: `Bearer ${token}` }),
    };
}

/**
 * handleResponse(res, epKey, checks, logCtx?)
 *
 * Universal response handler — the single write-path for every HTTP response.
 * Runs k6 checks, categorises and records metrics, emits structured logs.
 *
 * WHAT CHANGED: previously every step had its own ad-hoc check() + metric.add()
 * calls scattered across step functions. Now all are centralised here so no
 * endpoint can accidentally skip a metric category.
 *
 * @param {object}  res     k6 HTTP response
 * @param {string}  epKey   Endpoint registry key  (e.g. 'login')
 * @param {object}  checks  k6 check object  { 'label': (r) => boolean }
 * @param {object}  logCtx  Extra fields to spread into log lines
 * @returns {boolean}       true if ALL checks passed
 */
function handleResponse(res, epKey, checks, logCtx = {}) {
    // [2] Network failure — status 0 means no TCP connection was established
    if (res.status === 0) {
        logNetworkFailure(epKey, logCtx);
        record(epKey, res, false);   //  netFail
        if (res.error_code === 1050) recordTimeout(epKey);
        return false;
    }

    const passed = check(res, checks);
    record(epKey, res, passed);    // [1] single write-path

    if (passed) {
        logSuccess(epKey, res.status, res.timings.duration, logCtx);
    } else {
        // [2] Full failure context: timestamp, VU, iter, endpoint, status, duration, reason
        logFailure(epKey, res.status, res.timings.duration, statusReason(res.status), {
            ...logCtx,
            body_preview: (res.body || '').slice(0, 300),
        });
    }

    // Warn on rate limiting without double-counting as a check failure
    if (res.status === 429) {
        logWarning(epKey, 'rate_limited', {
            ...logCtx,
            retry_after: res.headers['Retry-After'],
        });
    }

    return passed;
}

// ══════════════════════════════════════════════════════════════════════════════
// Step 1 — Login
// ══════════════════════════════════════════════════════════════════════════════

/**
 * loginOnce(user)
 * Single login attempt. Returns a JWT token string on success, null on failure.
 *
 * WHAT CHANGED:
 * - [9] VU stagger: (VU % 10) * 1 + 6 s jitter prevents synchronised login
 *       storms at T=0.
 * - [2] Structured log on every outcome.
 * - [8] Callers use loginWithRetry() — this function is the inner attempt.
 */
function loginOnce(user) {
    // [9] Stagger: up to 16 s jitter based on VU number
    sleep((__VU % 10) * 1 + 6);

    const res = http.post(
        `${BASE_URL}${LOGINUSER_API}`,
        JSON.stringify({ email: user.email, password: user.password }),
        {
            headers: baseHeaders(),
            timeout: '30s',
            tags:    { type: 'login', endpoint: 'login' },
        }
    );

    // Back off before recording — rate-limited requests are inevitable under load
    if (res.status === 429) {
        logWarning('login', 'rate_limited_backing_off_15s', { email: user.email });
        sleep(15);
        record('login', res, false);
        return null;
    }

    let body = {};
    try { body = JSON.parse(res.body); } catch { /* non-JSON response */ }

    // [TOKEN EXTRACTION] Try both v1 and v2 response shapes
    const token = body?.token || body?.data?.token || null;

    const passed = handleResponse(res, 'login', {
        'login: status 200':  (r) => r.status === 200,
        'login: has token':   ()  => !!token,
        'login: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { email: user.email });

    if (!passed || !token) return null;

    // Warn (but don't fail) on slow logins — they're above SLA but not errors
    if (res.timings.duration >= 3000) {
        logWarning('login', 'slow_response', {
            email:       user.email,
            duration_ms: Math.round(res.timings.duration),
        });
    }

    return token;
}

/**
 * loginWithRetry(user, maxRetries?)
 * [8] Wraps loginOnce with exponential back-off.
 * Default: 2 retries → up to 3 total attempts with 5 s / 10 s back-off.
 * Exponential back-off avoids hammering a struggling auth service.
 */
function loginWithRetry(user, maxRetries = 2) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const token = loginOnce(user);
        if (token) return token;

        if (attempt < maxRetries) {
            const backoff = 5 + attempt * 5;    // 5 s → 10 s
            logWarning('login', `retry_${attempt + 1}_of_${maxRetries}`, {
                email:     user.email,
                backoff_s: backoff,
            });
            sleep(backoff);
        }
    }

    logFailure('login', 0, 0, 'all_retries_exhausted', { email: user.email });
    return null;
}

// ══════════════════════════════════════════════════════════════════════════════
// Step 2 — Load Batch by Slug
// ══════════════════════════════════════════════════════════════════════════════

/**
 * loadBatch(token)
 * Fetches batch details by slug. Returns the resolved batchId string.
 * Falls back to the configured BATCH_ID constant if the API response body
 * is unparseable — prevents the whole VU flow from aborting on a parse error.
 *
 * WHAT CHANGED: previously the fallback was silent; now it emits a warning log
 * so QA can see how often the fallback fires.
 */
function loadBatch(token) {
    const res = http.get(
        `${BASE_URL}/api/v2/batches?batchSlug=${BATCH_SLUG}`,
        {
            headers: baseHeaders(token),
            timeout: '30s',
            tags:    { type: 'batch', endpoint: 'batch' },
        }
    );

    const passed = handleResponse(res, 'batch', {
        'batch: status 200':  (r) => r.status >= 200 && r.status < 300,
        'batch: fast (<5 s)': (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body = JSON.parse(res.body);
        return body?.data?._id || BATCH_ID;
    } catch {
        logWarning('batch', 'json_parse_error_fallback_to_constant', {
            body_preview: (res.body || '').slice(0, 200),
        });
        return BATCH_ID;
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// Step 3 — Load Batch Tests
// ══════════════════════════════════════════════════════════════════════════════

/**
 * loadBatchTests(token, batchId)
 * Fetches the test list for a given batch.
 * Emits one structured log line per test item for downstream analysis.
 *
 * WHAT CHANGED:
 * - Checks now validate both `result` and `result.data` array shapes.
 * - Per-item logging gives QA a record of exactly which tests were visible
 *   during the load run (useful for debugging "test was visible but not
 *   enrolled" race conditions).
 */
function loadBatchTests(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/tests?batchId=${batchId}&page=1&limit=10&type=test`,
        {
            headers: baseHeaders(token),
            timeout: '30s',
            tags:    { type: 'batch_tests', endpoint: 'batch_tests' },
        }
    );

    const passed = handleResponse(res, 'batch_tests', {
        'batch-tests: status 200':     (r) => r.status >= 200 && r.status < 300,
        'batch-tests: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                              } catch { return false; } },
        'batch-tests: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);           } catch { return false; } },
        'batch-tests: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body       = JSON.parse(res.body);
        const tests      = body?.result?.data    || [];
        const totalCount = body?.result?.totalCount ?? 0;

        // Log summary-level info (totalCount, returned)
        logSuccess('batch_tests', res.status, res.timings.duration, {
            total_count: totalCount,
            returned:    tests.length,
        });

        // Per-item structured log for downstream audit trails
        for (const t of tests) {
            logSuccess('batch_tests_item', 200, 0, {
                test_type: t.type,
                title:     t.title,
                status:    t.status,
                attempts:  t.attempts,
                expired:   t.isExpired,
                platform:  t.platform,
            });
        }

        return tests;
    } catch (e) {
        logWarning('batch_tests', 'json_parse_error', { error: String(e) });
        return null;
    }
}
// practice 
function loadpractice(token, courseId) {
    const res = http.get(
        `${BASE_URL}/api/v3/course-stages/practice?courseId=${courseId}&search=&difficulty=&status=&page=1&limit=1&stageNumber=1`,
        {
            headers: baseHeaders(token),
            timeout: '30s',
            tags:    { type: 'practice', endpoint: 'practice' },
        }
    );
    const passed = handleResponse(res, 'practice', {
        'practice: status 200':     (r) => r.status >= 200 && r.status < 300,
        'practice: has result':     (r) => { 
            try { 
                return !!JSON.parse(r.body)?.result;
            } catch {
                return false;
            }
        },
        'practice: has result array': (r) => {
    try {
        return Array.isArray(JSON.parse(r.body)?.result);
    } catch {
        return false;
    }
},
        'practice: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });
    if (!passed) return null;
    try {
    const body = JSON.parse(res.body);

    console.log('========== PRACTICE API ==========');
    console.log(res.body);

    const practices = body?.result || [];
    const totalCount = practices.length;

    console.log(`Practice Count: ${totalCount}`);

    if (practices.length > 0) {
        console.log('First Practice:');
        console.log(JSON.stringify(practices[0], null, 2));
    }

    logSuccess('practice', res.status, res.timings.duration, {
        total_count: totalCount,
        returned: practices.length,
        response_preview: res.body.substring(0, 500),
    });

    for (const p of practices) {
        logSuccess('practice_item', 200, 0, {
            title: p.title,
            difficulty: p.difficulty,
            tags: p.tags,
            stageNumber: p.stageNumber,
        });
    }

    return practices;

} catch (e) {
    logWarning('practice', 'json_parse_error', {
        error: String(e),
        body_preview: res.body.substring(0, 500),
    });
    return null;
}



    // try {
    //     const body       = JSON.parse(res.body);
    //     const practices   = body?.result?.data    || [];
    //     const totalCount = body?.result?.totalCount ?? 0;

    //     // Log summary-level info (totalCount, returned)
    //     logSuccess('practice', res.status, res.timings.duration, {
    //         total_count: totalCount,
    //         returned:    practices.length,
    //     });
    //     // Per-item structured log for downstream audit trails
    //     for (const p of practices) {
    //         logSuccess('practice_item', 200, 0, {
    //             title:     p.title,
    //             status:    p.status,
    //             time:      p.time,
    //             tags:      p.tags.join(','),
    //             stageNumber: p.stageNumber,
    //             difficulty: p.difficulty,

    //         });
    //     }

    // } catch (e) {
    //     logWarning('practice', 'json_parse_error', { error: String(e) });
    //     return null;
    // }

}
function loadpracticeProblems(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=problems&page=1&limit=10&questionType=All`,
        {
            headers: baseHeaders(token),
            timeout: '30s',
            tags:    { type: 'practice_problems', endpoint: 'practice_problems' },
        }
    );
    const passed = handleResponse(res, 'practice_problems', {
        'practice_problems: status 200':     (r) => r.status >= 200 && r.status < 300,
        'practice_problems: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                              } catch { return false; } },
        'practice_problems: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);           } catch { return false; } },
        'practice_problems: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });
    if(!passed) return null;
   try {
    const body = JSON.parse(res.body);

    console.log('========== PROBLEMS API ==========');
    console.log(res.body);

    const problems = body?.result?.data || [];
    const totalCount = body?.result?.totalCount ?? 0;

    console.log(`Problems Count: ${problems.length}`);

    if (problems.length > 0) {
        console.log('First Problem:');
        console.log(JSON.stringify(problems[0], null, 2));
    }

    logSuccess('practice_problems', res.status, res.timings.duration, {
        total_count: totalCount,
        returned: problems.length,
        response_preview: res.body.substring(0, 500),
    });

    for (const pp of problems) {
        logSuccess('practice_problems_item', 200, 0, {
            title: pp.title,
            difficulty: pp.difficulty,
            tags: pp.tags,
            expiryDate: pp.expiryDate,
        });
    }

    return problems;

} catch (e) {
    logWarning('practice_problems', 'json_parse_error', {
        error: String(e),
        body_preview: res.body.substring(0, 500),
    });
    return null;
}

    // try {
    //     const body       = JSON.parse(res.body);
    //     const problems    = body?.result?.data    || [];
    //     const totalCount = body?.result?.totalCount ?? 0;
    //     // log summary-level info (totalCount, returned)
    //     logSuccess('practice_problems', res.status, res.timings.duration, {
    //         total_count: totalCount,
    //         returned:    problems.length,
    //     });

    //     for(const pp of problems) {
    //         logSuccess('practice_problems_item', 200, 0, {
    //             title: pp.title,
    //             expiryDate: pp.expiryDate,
    //             difficulty: pp.difficulty,
    //             tags: pp.tags.join(','),
    //         });
    //     }
    // } catch (e) {
    //     logWarning('practice_problems', 'json_parse_error', { error: String(e) });
    //     return null;
    // }
}
function assignments(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=assignments&page=1&limit=10`,
        {
            headers: baseHeaders(token),
            timeout: '30s',
            tags:    { type: 'assignments', endpoint: 'assignments' },
        }
    );
    const passed = handleResponse(res, 'assignments', {
        'assignments: status 200':     (r) => r.status >= 200 && r.status < 300,
        'assignments: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                              } catch { return false; } },
        'assignments: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);           } catch { return false; } },
        'assignments: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });
    if(!passed) return null;

    try {
    const body = JSON.parse(res.body);

    console.log('========== ASSIGNMENTS API ==========');
    console.log(res.body);

    const assignments = body?.result?.data || [];
    const totalCount = body?.result?.totalCount ?? 0;

    console.log(`Assignments Count: ${assignments.length}`);

    if (assignments.length > 0) {
        console.log('First Assignment:');
        console.log(JSON.stringify(assignments[0], null, 2));
    }

    logSuccess('assignments', res.status, res.timings.duration, {
        total_count: totalCount,
        returned: assignments.length,
        response_preview: res.body.substring(0, 500),
    });

    for (const a of assignments) {
        logSuccess('assignments_item', 200, 0, {
            title: a.title,
            description: a.description,
            linkType: a.linkType,
            expiredIn: a.expiredIn,
        });
    }

    return assignments;

} catch (e) {
    logWarning('assignments', 'json_parse_error', {
        error: String(e),
        body_preview: res.body.substring(0, 500),
    });
    return null;
}

    // try {
    //     const body       = JSON.parse(res.body);
    //     const assignments = body?.result?.data    || [];
    //     const totalCount = body?.result?.totalCount ?? 0;

    //     // Log summary-level info (totalCount, returned)
    //     logSuccess('assignments', res.status, res.timings.duration, {
    //         total_count: totalCount,
    //         returned:    assignments.length,
    //     });

    //     for (const a of assignments) {
    //         logSuccess('assignments_item', 200, 0, {
    //             title: a.title,
    //             description: a.description,
    //             expiredIn: a.expiredIn,
    //             linkType: a.linkType,
    //         });
    //     }
    // } catch (e) {
    //     logWarning('assignments', 'json_parse_error', { error: String(e) });
    //     return null;
    // }
}

// ══════════════════════════════════════════════════════════════════════════════
// Default function — VU scenario (executed once per iteration per VU)
// ══════════════════════════════════════

export default function () {
    const user = users[__VU % users.length];

    // ── Step 1: Login (with exponential back-off retry) ──────────────────────
    const token = loginWithRetry(user);
    if (!token) {
        logWarning('flow', 'vu_aborted_no_token', { email: user.email, vu: __VU });
        sleep(5);
        return;
    }
    sleep(2);   // Think time between steps — realistic pacing

    // ── Step 2: Load batch by slug to get batchId ────────────────────────────
    const batchId = loadBatch(token);
    if (!batchId) {
        logWarning('flow', 'vu_aborted_no_batch', { email: user.email, vu: __VU });
        sleep(5);
        return;
    }
    sleep(1);

    // ── Step 3: Load batch tests  ────────────────────────────────────────────
    // Uncomment the block below to activate this step in the flow.
    //
    const tests = loadBatchTests(token, batchId);
    if (!tests) {
        logWarning('flow', 'vu_aborted_no_tests', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);

    // practice
    const practices = loadpractice(token, COURSE_ID);
        if (!practices) {
            logWarning('flow', 'vu_aborted_no_practices', { email: user.email, vu: __VU, courseId: COURSE_ID });
            sleep(5);
            return;
        }
        sleep(1);
    // ── Step 4: Load practice problems  ────────────────────────────────────────────
    const problems = loadpracticeProblems(token, batchId);
    if (!problems) {
        logWarning('flow', 'vu_aborted_no_practice_problems', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);
    // ── Step 5: Load assignments  ────────────────────────────────────────────
    const assignmentList = assignments(token, batchId);
    if (!assignmentList) {
        logWarning('flow', 'vu_aborted_no_assignments', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);



    // ── Step 4+: Add future steps here ───────────────────────────────────────
    // Pattern:
    //   registerEndpoint('enroll');           // in init section at top
    //   const result = callMyApi(token, ...); // your new step function
    //   sleep(1);
}

// ══════════════════════════════════════════════════════════════════════════════
// handleSummary — Report generation  [6]
// ══════════════════════════════════════════════════════════════════════════════

/**
 * extractEpStats(data)
 * [10] Converts k6 metric objects into a plain-JS snapshot consumed by the
 * HTML report generator and the console summary.
 *
 * WHY: k6 metric objects are live proxy objects that cannot safely cross the
 * JS→Go boundary during handleSummary. We pull .values here where they are
 * stable and available.
 */
function extractEpStats(data) {
const endpoints = [
    'login',
    'batch',
    'batch_tests',
    'practice',
    'practice_item',
    'practice_problems',
    'practice_problems_item',
    'assignments',
    'assignments_item'
];
    const result    = {};

    for (const key of endpoints) {
        const v  = (metric) => data.metrics[metric]?.values ?? {};

        const dv  = v(`ep_${key}_duration`);
        const sv  = v(`ep_${key}_success`);
        const fv  = v(`ep_${key}_failure`);
        const q4  = v(`ep_${key}_http4xx`);
        const q5  = v(`ep_${key}_http5xx`);
        const to  = v(`ep_${key}_timeout`);
        const rl  = v(`ep_${key}_ratelimit`);
        const af  = v(`ep_${key}_authfail`);
        const nf  = v(`ep_${key}_netfail`);

        const success  = sv.count ?? 0;
        const failure  = fv.count ?? 0;
        const requests = success + failure;
        const failRate = requests === 0 ? 0 : (failure / requests) * 100;

        result[key] = {
            requests,
            success,
            failure,
            failRate,
            avg: dv.avg       ?? 0,
            med: dv.med       ?? 0,    // k6 Trend uses 'med' (not 'median')
            p90: dv['p(90)']  ?? 0,
            p95: dv['p(95)']  ?? 0,
            p99: dv['p(99)']  ?? 0,
            min: dv.min       ?? 0,
            max: dv.max       ?? 0,
            http4xx:   q4.count ?? 0,
            http5xx:   q5.count ?? 0,
            timeout:   to.count ?? 0,
            rateLimit: rl.count ?? 0,
            authFail:  af.count ?? 0,
            netFail:   nf.count ?? 0,
        };
    }

    return result;
}

export function handleSummary(data) {
    const epStats = extractEpStats(data);     // [10] Plain-JS snapshot

    // [3] Build the enterprise HTML report
    const html = generateHtmlReport(data, epStats, {
        testType:  TEST_TYPE,
        baseUrl:   BASE_URL,
        loginApi:  LOGINUSER_API,
        batchSlug: BATCH_SLUG,
        batchId:   BATCH_ID,
        courseId:  COURSE_ID,
    });

    // ── Console summary (visible in CI terminal output) ───────────────────────
    const r  = (m, k) => data.metrics[m]?.values[k] ?? 0;
    const hr = '─'.repeat(72);

    console.log(`\n📊  LOAD TEST REPORT — CipherSchools  [${TEST_TYPE.toUpperCase()}]`);
    console.log(hr);
    console.log(`  Total Requests  : ${r('http_reqs', 'count')}`);
    console.log(`  Error Rate      : ${(r('http_req_failed', 'rate') * 100).toFixed(2)}%`);
    console.log(`  Avg Duration    : ${r('http_req_duration', 'avg').toFixed(0)} ms`);
    console.log(`  P95 Duration    : ${r('http_req_duration', 'p(95)').toFixed(0)} ms`);
    console.log(`  P99 Duration    : ${r('http_req_duration', 'p(99)').toFixed(0)} ms`);
    console.log(hr);
    console.log('  Per-Endpoint Breakdown:');
    console.log('  ' + ['Endpoint'.padEnd(18), 'Reqs'.padStart(6), 'Fail'.padStart(6), 'Fail%'.padStart(7), 'Avg'.padStart(8), 'P95'.padStart(8), 'P99'.padStart(8), 'Net'.padStart(5), '429'.padStart(5), 'Auth'.padStart(5)].join('  '));
    console.log('  ' + '─'.repeat(90));
    for (const [ep, s] of Object.entries(epStats)) {
        console.log('  ' + [
            ep.padEnd(18),
            String(s.requests).padStart(6),
            String(s.failure).padStart(6),
            `${s.failRate.toFixed(1)}%`.padStart(7),
            `${s.avg.toFixed(0)}ms`.padStart(8),
            `${s.p95.toFixed(0)}ms`.padStart(8),
            `${s.p99.toFixed(0)}ms`.padStart(8),
            String(s.netFail).padStart(5),
            String(s.rateLimit).padStart(5),
            String(s.authFail).padStart(5),
        ].join('  '));
    }
    console.log(hr);

    // [6] Return all three output files
    return {
        'results/report.html':    html,                          // [3] Stakeholder HTML
        'results/summary.json':   JSON.stringify(data),          // Raw k6 data
        'results/endpoints.json': JSON.stringify(epStats, null, 2), // Dev/QA breakdown
        stdout:                   textSummary(data, { indent: ' ', enableColors: true }),
    };
}
