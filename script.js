/**
 * script.js — CipherSchools Enterprise k6 Load Test Suite
 *
 * Flow: Login → Batch → Lecture detail (Videos/Article/Test) → Stage Tests
 *       → Practice → Practice Problems → Assignments → Projects → Resources
 *       → Updates → Support
 *
 * NOTE: All CipherLabs ("labs_*") step functions, registrations, thresholds,
 * and default()-flow calls are commented out below. Uncomment to re-enable.
 */

import http             from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray }  from 'k6/data';
import { b64encode }    from 'k6/encoding';
import { textSummary }  from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

import { registerEndpoint, record, recordTimeout } from './lib/endpoint-metrics.js';
import {
    logSuccess, logFailure, logNetworkFailure,
    logWarning, statusReason,
} from './lib/logger.js';
import { generateHtmlReport } from './lib/html-report.js';

import { options as smokeOptions  } from './tests/smoke.js';
import { options as loadOptions   } from './tests/load.js';
import { options as stressOptions } from './tests/stress.js';

// ─── Configuration ─────────────────────────────────────────────────────────
const BASE_URL      = __ENV.BASE_URL      || 'https://qa.cipherschools.com';
const LOGINUSER_API = __ENV.LOGINUSER_API || '/api/v2/users/login';
const TEST_TYPE     = __ENV.TEST_TYPE     || 'load';
const BATCH_SLUG    = __ENV.BATCH_SLUG    || 'newe6f52';
const BATCH_ID      = __ENV.BATCH_ID      || '6a2a53a7929871dcac7e6f52';
const COURSE_ID     = __ENV.COURSE_ID     || '69e7026a8b363a37966f65ca';
const STAGE_ID      = __ENV.STAGE_ID      || '69e7193f8b363a37966f6611';

// videoSeqNo — plain numeric value (e.g. 5993). Base64-encoded automatically
// at request time in loadLectureVideo(), since the API requires it encoded.
const VIDEO_SEQ_NO  = __ENV.VIDEO_SEQ_NO  || '5993';

/*
// ── Labs-specific env vars (disabled along with labs steps below) ─────────
const PROBLEM_SLUG  = __ENV.PROBLEM_SLUG  || 'combine-two-tables';
const PROBLEM_ID    = __ENV.PROBLEM_ID    || '69e635ffc9638eda6350e457';
const CODE_LANGUAGE = __ENV.CODE_LANGUAGE || 'SQL';
const LAB_TYPE      = __ENV.LAB_TYPE      || 'SQL';
const USER_CODE = __ENV.USER_CODE || `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        java.util.Map<Integer, Integer> map = new java.util.HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (map.containsKey(complement)) return new int[]{ map.get(complement), i };
            map.put(nums[i], i);
        }
        return new int[]{};
    }
}`.trim();
*/

// ─── Options ───────────────────────────────────────────────────────────────
const _presets = { smoke: smokeOptions, load: loadOptions, stress: stressOptions };
const _base    = _presets[TEST_TYPE] || loadOptions;

export const options = {
    ..._base,
    thresholds: {
        ...(_base.thresholds || {}),

        http_req_failed:   ['rate<0.01'],
        http_req_duration: ['p(95)<3000', 'p(99)<5000'],

        'ep_login_duration':                  ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_duration':                  ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_tests_duration':            ['p(95)<3000', 'p(99)<5000'],
        'ep_practice_duration':               ['p(95)<3000', 'p(99)<5000'],
        'ep_practice_problems_duration':      ['p(95)<3000', 'p(99)<5000'],
        'ep_assignments_duration':            ['p(95)<3000', 'p(99)<5000'],

        'ep_login_failure':                   ['count<10'],
        'ep_batch_failure':                   ['count<10'],
        'ep_batch_tests_failure':             ['count<10'],
        'ep_practice_failure':                ['count<10'],
        'ep_practice_problems_failure':       ['count<10'],
        'ep_assignments_failure':             ['count<10'],

        // Course-stages / lecture-detail thresholds
        'ep_course_stages_duration':          ['p(95)<3000', 'p(99)<5000'],
        'ep_course_stages_video_duration':    ['p(95)<3000', 'p(99)<5000'],
        'ep_course_stages_tests_duration':    ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_projects_duration':         ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_resources_duration':        ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_updates_duration':          ['p(95)<3000', 'p(99)<5000'],
        'ep_batch_support_duration':          ['p(95)<3000', 'p(99)<5000'],

        'ep_course_stages_failure':           ['count<10'],
        'ep_course_stages_video_failure':     ['count<10'],
        'ep_course_stages_tests_failure':     ['count<10'],
        'ep_batch_projects_failure':          ['count<10'],
        'ep_batch_resources_failure':         ['count<10'],
        'ep_batch_updates_failure':           ['count<10'],
        'ep_batch_support_failure':           ['count<10'],

        /*
        // ── Labs thresholds (disabled) ─────────────────────────────────────
        'ep_labs_problems_duration':          ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_weekly_duration':            ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_problem_detail_duration':    ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_tags_duration':              ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_activity_duration':          ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_submissions_duration':       ['p(95)<3000', 'p(99)<5000'],
        'ep_labs_run_duration':               ['p(95)<10000', 'p(99)<20000'],
        'ep_labs_submit_duration':            ['p(95)<5000',  'p(99)<10000'],

        'ep_labs_problems_failure':           ['count<10'],
        'ep_labs_weekly_failure':             ['count<10'],
        'ep_labs_problem_detail_failure':     ['count<10'],
        'ep_labs_tags_failure':               ['count<10'],
        'ep_labs_activity_failure':           ['count<10'],
        'ep_labs_submissions_failure':        ['count<10'],
        'ep_labs_run_failure':                ['count<10'],
        'ep_labs_submit_failure':             ['count<10'],
        */
    },
};

// ─── Register metric buckets ───────────────────────────────────────────────
registerEndpoint('login');
registerEndpoint('batch');
registerEndpoint('batch_tests');
registerEndpoint('practice');
registerEndpoint('practice_item');
registerEndpoint('practice_problems');
registerEndpoint('practice_problems_item');
registerEndpoint('assignments');
registerEndpoint('assignments_item');

// Course-stages / lecture-detail endpoints
registerEndpoint('course_stages');
registerEndpoint('course_stages_video');
registerEndpoint('course_stages_tests');
registerEndpoint('batch_projects');
registerEndpoint('batch_projects_item');
registerEndpoint('batch_resources');
registerEndpoint('batch_resources_item');
registerEndpoint('batch_updates');
registerEndpoint('batch_updates_item');
registerEndpoint('batch_support');
registerEndpoint('batch_support_item');

/*
// ── Labs endpoints (disabled) ──────────────────────────────────────────────
registerEndpoint('labs_problems');
registerEndpoint('labs_problems_item');
registerEndpoint('labs_weekly');
registerEndpoint('labs_weekly_item');
registerEndpoint('labs_problem_detail');
registerEndpoint('labs_tags');
registerEndpoint('labs_activity');
registerEndpoint('labs_submissions');
registerEndpoint('labs_submissions_item');
registerEndpoint('labs_run');
registerEndpoint('labs_submit');
*/

// ─── Test users ────────────────────────────────────────────────────────────
const users = new SharedArray('users', function () {
    return JSON.parse(open('./data/users.json'));
});

// ══════════════════════════════════════════════════════════════════════════════
// HTTP helpers
// ══════════════════════════════════════════════════════════════════════════════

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

function handleResponse(res, epKey, checks, logCtx = {}) {
    if (res.status === 0) {
        logNetworkFailure(epKey, logCtx);
        record(epKey, res, false);
        if (res.error_code === 1050) recordTimeout(epKey);
        return false;
    }

    const passed = check(res, checks);
    record(epKey, res, passed);

    if (passed) {
        logSuccess(epKey, res.status, res.timings.duration, logCtx);
    } else {
        logFailure(epKey, res.status, res.timings.duration, statusReason(res.status), {
            ...logCtx,
            body_preview: (res.body || '').slice(0, 300),
        });
    }

    if (res.status === 429) {
        logWarning(epKey, 'rate_limited', {
            ...logCtx,
            retry_after: res.headers['Retry-After'],
        });
    }

    return passed;
}

// ══════════════════════════════════════════════════════════════════════════════
// Core step functions
// ══════════════════════════════════════════════════════════════════════════════

function loginOnce(user) {
    sleep((__VU % 10) * 1 + 6);

    const res = http.post(
        `${BASE_URL}${LOGINUSER_API}`,
        JSON.stringify({ email: user.email, password: user.password }),
        { headers: baseHeaders(), timeout: '30s', tags: { type: 'login', endpoint: 'login' } }
    );

    if (res.status === 429) {
        logWarning('login', 'rate_limited_backing_off_15s', { email: user.email });
        sleep(15);
        record('login', res, false);
        return null;
    }

    let body = {};
    try { body = JSON.parse(res.body); } catch { /* non-JSON */ }

    const token  = body?.token || body?.data?.token || null;
    const passed = handleResponse(res, 'login', {
        'login: status 200':  (r) => r.status === 200,
        'login: has token':   ()  => !!token,
        'login: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { email: user.email });

    if (!passed || !token) return null;

    if (res.timings.duration >= 3000) {
        logWarning('login', 'slow_response', { email: user.email, duration_ms: Math.round(res.timings.duration) });
    }

    return token;
}

function loginWithRetry(user, maxRetries = 2) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const token = loginOnce(user);
        if (token) return token;

        if (attempt < maxRetries) {
            const backoff = 5 + attempt * 5;
            logWarning('login', `retry_${attempt + 1}_of_${maxRetries}`, { email: user.email, backoff_s: backoff });
            sleep(backoff);
        }
    }
    logFailure('login', 0, 0, 'all_retries_exhausted', { email: user.email });
    return null;
}

function loadBatch(token) {
    const res = http.get(
        `${BASE_URL}/api/v2/batches?batchSlug=${BATCH_SLUG}`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch', endpoint: 'batch' } }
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
        logWarning('batch', 'json_parse_error_fallback_to_constant', { body_preview: (res.body || '').slice(0, 200) });
        return BATCH_ID;
    }
}

function loadBatchTests(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/tests?batchId=${batchId}&page=1&limit=10&type=test`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch_tests', endpoint: 'batch_tests' } }
    );

    const passed = handleResponse(res, 'batch_tests', {
        'batch-tests: status 200':     (r) => r.status >= 200 && r.status < 300,
        'batch-tests: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                        } catch { return false; } },
        'batch-tests: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);     } catch { return false; } },
        'batch-tests: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body   = JSON.parse(res.body);
        const tests  = body?.result?.data    || [];
        logSuccess('batch_tests', res.status, res.timings.duration, { total_count: body?.result?.totalCount ?? 0, returned: tests.length });
        return tests;
    } catch (e) {
        logWarning('batch_tests', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadPractice(token, courseId) {
    const res = http.get(
        `${BASE_URL}/api/v3/course-stages/practice?courseId=${courseId}&search=&difficulty=&status=&page=1&limit=10&stageNumber=1`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'practice', endpoint: 'practice' } }
    );

    const passed = handleResponse(res, 'practice', {
        'practice: status 200':       (r) => r.status >= 200 && r.status < 300,
        'practice: has result':       (r) => { try { return !!JSON.parse(r.body)?.result; }              catch { return false; } },
        'practice: has result array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result); } catch { return false; } },
        'practice: fast (<5 s)':      (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body      = JSON.parse(res.body);
        const practices = body?.result || [];
        logSuccess('practice', res.status, res.timings.duration, { returned: practices.length });
        for (const p of practices) {
            logSuccess('practice_item', 200, 0, { title: p.title, difficulty: p.difficulty, stageNumber: p.stageNumber });
        }
        return practices;
    } catch (e) {
        logWarning('practice', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadPracticeProblems(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=problems&page=1&limit=10&questionType=All`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'practice_problems', endpoint: 'practice_problems' } }
    );

    const passed = handleResponse(res, 'practice_problems', {
        'practice_problems: status 200':     (r) => r.status >= 200 && r.status < 300,
        'practice_problems: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                        } catch { return false; } },
        'practice_problems: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);     } catch { return false; } },
        'practice_problems: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body     = JSON.parse(res.body);
        const problems = body?.result?.data || [];
        logSuccess('practice_problems', res.status, res.timings.duration, { total_count: body?.result?.totalCount ?? 0, returned: problems.length });
        for (const pp of problems) {
            logSuccess('practice_problems_item', 200, 0, { title: pp.title, difficulty: pp.difficulty });
        }
        return problems;
    } catch (e) {
        logWarning('practice_problems', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadAssignments(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=assignments&page=1&limit=10`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'assignments', endpoint: 'assignments' } }
    );

    const passed = handleResponse(res, 'assignments', {
        'assignments: status 200':     (r) => r.status >= 200 && r.status < 300,
        'assignments: has result':     (r) => { try { return !!JSON.parse(r.body)?.result;                        } catch { return false; } },
        'assignments: has data array': (r) => { try { return Array.isArray(JSON.parse(r.body)?.result?.data);     } catch { return false; } },
        'assignments: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body        = JSON.parse(res.body);
        const assignList  = body?.result?.data || [];
        logSuccess('assignments', res.status, res.timings.duration, { total_count: body?.result?.totalCount ?? 0, returned: assignList.length });
        for (const a of assignList) {
            logSuccess('assignments_item', 200, 0, { title: a.title, linkType: a.linkType, expiredIn: a.expiredIn });
        }
        return assignList;
    } catch (e) {
        logWarning('assignments', 'json_parse_error', { error: String(e) });
        return null;
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// Course-stages / lecture-detail step functions
// ══════════════════════════════════════════════════════════════════════════════

function loadCourseStages(token, courseId) {
    const res = http.get(
        `${BASE_URL}/api/v3/course-stages?courseId=${courseId}`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'course_stages', endpoint: 'course_stages' } }
    );

    const passed = handleResponse(res, 'course_stages', {
        'course_stages: status 200':  (r) => r.status >= 200 && r.status < 300,
        'course_stages: has result':  (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data); } catch { return false; } },
        'course_stages: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { course_id: courseId });

    if (!passed) return null;

    try {
        const body  = JSON.parse(res.body);
        const stage = body?.result || body?.data || {};
        logSuccess('course_stages', res.status, res.timings.duration, { course_id: courseId });
        return stage;
    } catch (e) {
        logWarning('course_stages', 'json_parse_error', { error: String(e) });
        return null;
    }
}

// Shared by Videos / Article / Test tabs — same endpoint, differing `filter`.
// NOTE: this endpoint requires courseId and videoSeqNo base64-encoded
// (confirmed: plain values return 403 "Argument passed in must be a string
// of 12 bytes or a string of 24 hex characters or an integer").
function loadLectureVideo(token, courseId, filter) {
    const encodedCourseId  = encodeURIComponent(b64encode(courseId));
    const encodedVideoSeqNo = encodeURIComponent(b64encode(String(VIDEO_SEQ_NO)));

    const res = http.get(
        `${BASE_URL}/api/v3/course-stages/content?courseId=${encodedCourseId}&videoSeqNo=${encodedVideoSeqNo}&page=1&limit=15&filter=${filter}`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'course_stages_video', endpoint: 'course_stages_video', filter } }
    );

    const passed = handleResponse(res, 'course_stages_video', {
        [`lecture_video_${filter}: status 200`]:  (r) => r.status >= 200 && r.status < 300,
        [`lecture_video_${filter}: fast (<5 s)`]: (r) => r.timings.duration < 5000,
    }, { course_id: courseId, filter });

    return passed;
}

function loadCourseStagesTests(token, courseId) {
    const res = http.get(
        `${BASE_URL}/api/v3/course-stages/tests?courseId=${courseId}&page=1&limit=1&type=test`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'course_stages_tests', endpoint: 'course_stages_tests' } }
    );

    const passed = handleResponse(res, 'course_stages_tests', {
        'course_stages_tests: status 200':  (r) => r.status >= 200 && r.status < 300,
        'course_stages_tests: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { course_id: courseId });

    return passed;
}

function loadBatchProjects(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/projects?batchId=${batchId}&page=1&limit=10&search=&status=all`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch_projects', endpoint: 'batch_projects' } }
    );

    const passed = handleResponse(res, 'batch_projects', {
        'batch_projects: status 200':  (r) => r.status >= 200 && r.status < 300,
        'batch_projects: has result':  (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data); } catch { return false; } },
        'batch_projects: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { batch_id: batchId });

    if (!passed) return null;

    try {
        const body     = JSON.parse(res.body);
        const projects = body?.result?.data || body?.result || body?.data || [];
        logSuccess('batch_projects', res.status, res.timings.duration, { batch_id: batchId, returned: projects.length });
        for (const p of projects) {
            logSuccess('batch_projects_item', 200, 0, { title: p.title || p.name, status: p.status });
        }
        return projects;
    } catch (e) {
        logWarning('batch_projects', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadBatchResources(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=resources&page=1&limit=100`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch_resources', endpoint: 'batch_resources' } }
    );

    const passed = handleResponse(res, 'batch_resources', {
        'batch_resources: status 200':  (r) => r.status >= 200 && r.status < 300,
        'batch_resources: has result':  (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data); } catch { return false; } },
        'batch_resources: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { batch_id: batchId });

    if (!passed) return null;

    try {
        const body      = JSON.parse(res.body);
        const resources = body?.result?.data || body?.result || body?.data || [];
        logSuccess('batch_resources', res.status, res.timings.duration, { batch_id: batchId, returned: resources.length });
        for (const r of resources) {
            logSuccess('batch_resources_item', 200, 0, { title: r.title || r.name, type: r.type });
        }
        return resources;
    } catch (e) {
        logWarning('batch_resources', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadBatchUpdates(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/batches/get?batchId=${batchId}&type=updates&page=1&limit=6`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch_updates', endpoint: 'batch_updates' } }
    );

    const passed = handleResponse(res, 'batch_updates', {
        'batch_updates: status 200':  (r) => r.status >= 200 && r.status < 300,
        'batch_updates: has result':  (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data); } catch { return false; } },
        'batch_updates: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { batch_id: batchId });

    if (!passed) return null;

    try {
        const body    = JSON.parse(res.body);
        const updates = body?.result?.data || body?.result || body?.data || [];
        logSuccess('batch_updates', res.status, res.timings.duration, { batch_id: batchId, returned: updates.length });
        for (const u of updates) {
            logSuccess('batch_updates_item', 200, 0, { title: u.title, createdAt: u.createdAt });
        }
        return updates;
    } catch (e) {
        logWarning('batch_updates', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadBatchSupport(token, batchId) {
    const res = http.get(
        `${BASE_URL}/api/v1/feedbacks/batch/support?id=${batchId}&page=1&limit=100&filter=all`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'batch_support', endpoint: 'batch_support' } }
    );

    const passed = handleResponse(res, 'batch_support', {
        'batch_support: status 200':  (r) => r.status >= 200 && r.status < 300,
        'batch_support: has result':  (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data); } catch { return false; } },
        'batch_support: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { batch_id: batchId });

    if (!passed) return null;

    try {
        const body    = JSON.parse(res.body);
        const tickets = body?.result?.data || body?.result || body?.data || [];
        logSuccess('batch_support', res.status, res.timings.duration, { batch_id: batchId, returned: tickets.length });
        for (const t of tickets) {
            logSuccess('batch_support_item', 200, 0, { subject: t.subject || t.title, status: t.status });
        }
        return tickets;
    } catch (e) {
        logWarning('batch_support', 'json_parse_error', { error: String(e) });
        return null;
    }
}

/*
// ══════════════════════════════════════════════════════════════════════════════
// Labs step functions — CipherLabs full journey (DISABLED)
// ══════════════════════════════════════════════════════════════════════════════

function loadLabsProblems(token) {
    const res = http.get(
        `${BASE_URL}/api/v1/labs/problems?type=normal&problemType=all&page=1&limit=10`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_problems', endpoint: 'labs_problems' } }
    );

    const passed = handleResponse(res, 'labs_problems', {
        'labs_problems: status 200':     (r) => r.status >= 200 && r.status < 300,
        'labs_problems: has result':     (r) => { try { const b = JSON.parse(r.body); return !!b?.result || !!b?.data; } catch { return false; } },
        'labs_problems: fast (<5 s)':    (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body     = JSON.parse(res.body);
        const problems = body?.result?.data || body?.result || body?.data || [];
        const total    = body?.result?.totalCount ?? body?.totalCount ?? problems.length;

        logSuccess('labs_problems', res.status, res.timings.duration, {
            type:        'normal',
            total_count: total,
            returned:    problems.length,
        });

        for (const p of problems) {
            logSuccess('labs_problems_item', 200, 0, {
                title:       p.title      || p.name,
                slug:        p.slug,
                difficulty:  p.difficulty,
                type:        p.type       || p.problemType,
                tags:        Array.isArray(p.tags) ? p.tags.join(',') : p.tags,
                solved:      p.isSolved   ?? p.solved,
            });
        }

        return problems;
    } catch (e) {
        logWarning('labs_problems', 'json_parse_error', { error: String(e), body_preview: (res.body || '').slice(0, 300) });
        return null;
    }
}

function loadLabsWeekly(token) {
    const res = http.get(
        `${BASE_URL}/api/v1/labs/problems?type=weekly&problemType=all&page=1&limit=10`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_weekly', endpoint: 'labs_weekly' } }
    );

    const passed = handleResponse(res, 'labs_weekly', {
        'labs_weekly: status 200':  (r) => r.status >= 200 && r.status < 300,
        'labs_weekly: has result':  (r) => { try { const b = JSON.parse(r.body); return !!b?.result || !!b?.data; } catch { return false; } },
        'labs_weekly: fast (<5 s)': (r) => r.timings.duration < 5000,
    });

    if (!passed) return null;

    try {
        const body     = JSON.parse(res.body);
        const problems = body?.result?.data || body?.result || body?.data || [];
        const total    = body?.result?.totalCount ?? body?.totalCount ?? problems.length;

        logSuccess('labs_weekly', res.status, res.timings.duration, {
            type:        'weekly',
            total_count: total,
            returned:    problems.length,
        });

        for (const p of problems) {
            logSuccess('labs_weekly_item', 200, 0, {
                title:      p.title || p.name,
                slug:       p.slug,
                difficulty: p.difficulty,
                expiry:     p.expiry || p.expiryDate || p.endDate,
                solved:     p.isSolved ?? p.solved,
            });
        }

        return problems;
    } catch (e) {
        logWarning('labs_weekly', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadLabsProblemDetail(token) {
    if (!PROBLEM_SLUG) {
        logWarning('labs_problem_detail', 'skipped_no_slug_env_var', { hint: 'Set -e PROBLEM_SLUG=your-slug' });
        return null;
    }

    const res = http.get(
        `${BASE_URL}/api/v1/labs/problem?slug=${PROBLEM_SLUG}&type=${LAB_TYPE}`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_problem_detail', endpoint: 'labs_problem_detail' } }
    );

    const passed = handleResponse(res, 'labs_problem_detail', {
        'labs_detail: status 200':  (r) => r.status >= 200 && r.status < 300,
        'labs_detail: has result':  (r) => { try { return !!JSON.parse(r.body)?.result; } catch { return false; } },
        'labs_detail: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { slug: PROBLEM_SLUG, lab_type: LAB_TYPE });

    if (!passed) return null;

    try {
        const body    = JSON.parse(res.body);
        const problem = body?.result || body?.data || {};

        logSuccess('labs_problem_detail', res.status, res.timings.duration, {
            slug:        PROBLEM_SLUG,
            title:       problem.title || problem.name,
            difficulty:  problem.difficulty,
            lab_type:    LAB_TYPE,
            problem_id:  problem._id || problem.id || PROBLEM_ID,
        });

        return problem;
    } catch (e) {
        logWarning('labs_problem_detail', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function loadLabsTags(token) {
    const resProblem = http.get(
        `${BASE_URL}/api/v1/labs/tags?type=problem`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_tags', endpoint: 'labs_tags' } }
    );

    handleResponse(resProblem, 'labs_tags', {
        'labs_tags_problem: status 200':  (r) => r.status >= 200 && r.status < 300,
        'labs_tags_problem: has data':    (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data || b?.tags); } catch { return false; } },
        'labs_tags_problem: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { tag_type: 'problem' });

    sleep(0.5);

    const resCompany = http.get(
        `${BASE_URL}/api/v1/labs/tags?type=company`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_tags', endpoint: 'labs_tags' } }
    );

    const passed = handleResponse(resCompany, 'labs_tags', {
        'labs_tags_company: status 200':  (r) => r.status >= 200 && r.status < 300,
        'labs_tags_company: has data':    (r) => { try { const b = JSON.parse(r.body); return !!(b?.result || b?.data || b?.tags); } catch { return false; } },
        'labs_tags_company: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { tag_type: 'company' });

    return passed;
}

function loadLabsActivity(token) {
    const variants = [
        { url: `${BASE_URL}/api/v1/labs/activity`,              label: 'all'    },
        { url: `${BASE_URL}/api/v1/labs/activity?type=normal`,  label: 'normal' },
        { url: `${BASE_URL}/api/v1/labs/activity?type=weekly`,  label: 'weekly' },
    ];

    let allPassed = true;

    for (const v of variants) {
        const res = http.get(
            v.url,
            { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_activity', endpoint: 'labs_activity' } }
        );

        const passed = handleResponse(res, 'labs_activity', {
            [`labs_activity_${v.label}: status 200`]:  (r) => r.status >= 200 && r.status < 300,
            [`labs_activity_${v.label}: fast (<5 s)`]: (r) => r.timings.duration < 5000,
        }, { activity_type: v.label });

        if (!passed) allPassed = false;

        sleep(0.3);
    }

    return allPassed;
}

function loadLabsSubmissions(token) {
    if (!PROBLEM_ID) {
        logWarning('labs_submissions', 'skipped_no_problem_id_env_var', { hint: 'Set -e PROBLEM_ID=your-id' });
        return null;
    }

    const res = http.get(
        `${BASE_URL}/api/v1/labs/submissions?problemId=${PROBLEM_ID}&type=${LAB_TYPE}`,
        { headers: baseHeaders(token), timeout: '30s', tags: { type: 'labs_submissions', endpoint: 'labs_submissions' } }
    );

    const passed = handleResponse(res, 'labs_submissions', {
        'labs_submissions: status 200':  (r) => r.status >= 200 && r.status < 300,
        'labs_submissions: fast (<5 s)': (r) => r.timings.duration < 5000,
    }, { problem_id: PROBLEM_ID, lab_type: LAB_TYPE });

    if (!passed) return null;

    try {
        const body        = JSON.parse(res.body);
        const submissions = body?.result?.data || body?.result || body?.data || [];

        logSuccess('labs_submissions', res.status, res.timings.duration, {
            problem_id: PROBLEM_ID,
            returned:   submissions.length,
        });

        for (const s of submissions) {
            logSuccess('labs_submissions_item', 200, 0, {
                status:   s.status   || s.verdict,
                language: s.language || s.lang,
                runtime:  s.runtime  || s.executionTime,
                memory:   s.memory,
                created:  s.createdAt,
            });
        }

        return submissions;
    } catch (e) {
        logWarning('labs_submissions', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function runLabsSolution(token) {
    if (!PROBLEM_ID || !PROBLEM_SLUG) {
        logWarning('labs_run', 'skipped_missing_env_vars', {
            hint:       'Set -e PROBLEM_ID=... -e PROBLEM_SLUG=... -e USER_CODE=... -e CODE_LANGUAGE=...',
            problem_id: PROBLEM_ID || 'MISSING',
            slug:       PROBLEM_SLUG || 'MISSING',
        });
        return null;
    }

    const payload = {
        problemId: PROBLEM_ID,
        slug:      PROBLEM_SLUG,
        userCode:  USER_CODE,
        language:  CODE_LANGUAGE,
    };

    const res = http.post(
        `${BASE_URL}/api/v1/labs/run`,
        JSON.stringify(payload),
        { headers: baseHeaders(token), timeout: '60s', tags: { type: 'labs_run', endpoint: 'labs_run' } }
    );

    const passed = handleResponse(res, 'labs_run', {
        'labs_run: accepted':       (r) => r.status === 200 || r.status === 202,
        'labs_run: has result':     (r) => { try { const b = JSON.parse(r.body); return !!b?.result || !!b?.data || !!b?.output; } catch { return false; } },
        'labs_run: under 10 s':     (r) => r.timings.duration < 10000,
    }, { problem_id: PROBLEM_ID, slug: PROBLEM_SLUG, language: CODE_LANGUAGE });

    if (!passed) return null;

    try {
        const body   = JSON.parse(res.body);
        const result = body?.result || body?.data || {};

        logSuccess('labs_run', res.status, res.timings.duration, {
            problem_id:    PROBLEM_ID,
            language:      CODE_LANGUAGE,
            verdict:       result.status  || result.verdict,
            passed_cases:  result.passedTestCases  ?? result.passed,
            total_cases:   result.totalTestCases   ?? result.total,
            runtime_ms:    result.runtime || result.executionTime,
            memory_kb:     result.memory,
        });

        return result;
    } catch (e) {
        logWarning('labs_run', 'json_parse_error', { error: String(e) });
        return null;
    }
}

function submitLabsSolution(token) {
    if (!PROBLEM_ID || !PROBLEM_SLUG) {
        logWarning('labs_submit', 'skipped_missing_env_vars', {
            hint:       'Set -e PROBLEM_ID=... -e PROBLEM_SLUG=...',
            problem_id: PROBLEM_ID || 'MISSING',
            slug:       PROBLEM_SLUG || 'MISSING',
        });
        return null;
    }

    const payload = {
        problemId: PROBLEM_ID,
        slug:      PROBLEM_SLUG,
        userCode:  USER_CODE,
        language:  CODE_LANGUAGE,
    };

    const res = http.post(
        `${BASE_URL}/api/v1/labs/submit`,
        JSON.stringify(payload),
        { headers: baseHeaders(token), timeout: '60s', tags: { type: 'labs_submit', endpoint: 'labs_submit' } }
    );

    const passed = handleResponse(res, 'labs_submit', {
        'labs_submit: accepted':    (r) => r.status === 200 || r.status === 202,
        'labs_submit: has result':  (r) => { try { const b = JSON.parse(r.body); return !!b?.result || !!b?.data; } catch { return false; } },
        'labs_submit: under 5 s':   (r) => r.timings.duration < 5000,
    }, { problem_id: PROBLEM_ID, slug: PROBLEM_SLUG, language: CODE_LANGUAGE });

    if (!passed) return null;

    try {
        const body   = JSON.parse(res.body);
        const result = body?.result || body?.data || {};

        logSuccess('labs_submit', res.status, res.timings.duration, {
            problem_id:   PROBLEM_ID,
            language:     CODE_LANGUAGE,
            verdict:      result.status  || result.verdict,
            passed_cases: result.passedTestCases  ?? result.passed,
            total_cases:  result.totalTestCases   ?? result.total,
            score:        result.score,
            runtime_ms:   result.runtime || result.executionTime,
        });

        return result;
    } catch (e) {
        logWarning('labs_submit', 'json_parse_error', { error: String(e) });
        return null;
    }
}
*/

// ══════════════════════════════════════════════════════════════════════════════
// Default function — full VU scenario
// ══════════════════════════════════════════════════════════════════════════════

export default function () {
    const user = users[__VU % users.length];

    // Step 1: Login
    const token = loginWithRetry(user);
    if (!token) {
        logWarning('flow', 'vu_aborted_no_token', { email: user.email, vu: __VU });
        sleep(5);
        return;
    }
    sleep(2);

    // Step 2: Load batch
    const batchId = loadBatch(token);
    if (!batchId) {
        logWarning('flow', 'vu_aborted_no_batch', { email: user.email, vu: __VU });
        sleep(5);
        return;
    }
    sleep(1);

    // Step 3: Lecture detail block (Lectures → Start Now → tabs)
    const stage = loadCourseStages(token, COURSE_ID);
    if (stage) {
        sleep(1);
        loadLectureVideo(token, COURSE_ID, 'all');
        sleep(1);
        loadLectureVideo(token, COURSE_ID, 'article');
        sleep(1);
        loadLectureVideo(token, COURSE_ID, 'test');
        sleep(1);
    } else {
        logWarning('flow', 'lecture_detail_skipped_no_stage', { email: user.email, vu: __VU, batchId });
    }

    // Step 4: Batch tests (Stage Tests)
    const tests = loadBatchTests(token, batchId);
    if (!tests) {
        logWarning('flow', 'vu_aborted_no_tests', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);

    // Step 4a: Course-stage tests
    loadCourseStagesTests(token, COURSE_ID);
    sleep(1);

    // Step 5: Practice
    const practices = loadPractice(token, COURSE_ID);
    if (!practices) {
        logWarning('flow', 'vu_aborted_no_practices', { email: user.email, vu: __VU });
        sleep(5);
        return;
    }
    sleep(1);

    // Step 6: Practice problems
    const problems = loadPracticeProblems(token, batchId);
    if (!problems) {
        logWarning('flow', 'vu_aborted_no_practice_problems', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);

    // Step 7: Assignments
    const assignmentList = loadAssignments(token, batchId);
    if (!assignmentList) {
        logWarning('flow', 'vu_aborted_no_assignments', { email: user.email, vu: __VU, batchId });
        sleep(5);
        return;
    }
    sleep(1);

    // Step 8: Projects
    loadBatchProjects(token, batchId);
    sleep(1);

    // Step 9: Resources
    loadBatchResources(token, batchId);
    sleep(1);

    // Step 10: Updates
    loadBatchUpdates(token, batchId);
    sleep(1);

    // Step 11: Support
    loadBatchSupport(token, batchId);
    sleep(1);

    /*
    // ── Labs steps (DISABLED) ──────────────────────────────────────────────
    loadLabsTags(token);
    sleep(1);

    loadLabsActivity(token);
    sleep(1);

    loadLabsProblems(token);
    sleep(1);

    loadLabsWeekly(token);
    sleep(1);

    loadLabsProblemDetail(token);
    sleep(1);

    loadLabsSubmissions(token);
    sleep(1);

    runLabsSolution(token);
    sleep(2);

    if (Math.random() < 0.30) {
        submitLabsSolution(token);
        sleep(1);
    }
    */
}

// ══════════════════════════════════════════════════════════════════════════════
// handleSummary — Report generation
// ══════════════════════════════════════════════════════════════════════════════

function extractEpStats(data) {
    const endpoints = [
        'login',
        'batch',
        'course_stages',
        'course_stages_video',
        'batch_tests',
        'course_stages_tests',
        'practice',
        'practice_problems',
        'assignments',
        'batch_projects',
        'batch_resources',
        'batch_updates',
        'batch_support',
        // Labs endpoints (disabled — uncomment if labs steps are re-enabled)
        // 'labs_problems',
        // 'labs_weekly',
        // 'labs_problem_detail',
        // 'labs_tags',
        // 'labs_activity',
        // 'labs_submissions',
        // 'labs_run',
        // 'labs_submit',
    ];

    const result = {};

    for (const key of endpoints) {
        const v = (metric) => data.metrics[metric]?.values ?? {};

        const dv = v(`ep_${key}_duration`);
        const sv = v(`ep_${key}_success`);
        const fv = v(`ep_${key}_failure`);
        const q4 = v(`ep_${key}_http4xx`);
        const q5 = v(`ep_${key}_http5xx`);
        const to = v(`ep_${key}_timeout`);
        const rl = v(`ep_${key}_ratelimit`);
        const af = v(`ep_${key}_authfail`);
        const nf = v(`ep_${key}_netfail`);

        const success  = sv.count ?? 0;
        const failure  = fv.count ?? 0;
        const requests = success + failure;
        const failRate = requests === 0 ? 0 : (failure / requests) * 100;

        result[key] = {
            requests, success, failure, failRate,
            avg: dv.avg      ?? 0,
            med: dv.med      ?? 0,
            p90: dv['p(90)'] ?? 0,
            p95: dv['p(95)'] ?? 0,
            p99: dv['p(99)'] ?? 0,
            min: dv.min      ?? 0,
            max: dv.max      ?? 0,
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
    const epStats = extractEpStats(data);

    const html = generateHtmlReport(data, epStats, {
        testType:  TEST_TYPE,
        baseUrl:   BASE_URL,
        loginApi:  LOGINUSER_API,
        batchSlug: BATCH_SLUG,
        batchId:   BATCH_ID,
        courseId:  COURSE_ID,
    });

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
    console.log('  ' + ['Endpoint'.padEnd(24), 'Reqs'.padStart(6), 'Fail'.padStart(6), 'Fail%'.padStart(7), 'Avg'.padStart(8), 'P95'.padStart(8), 'Net'.padStart(5), '5xx'.padStart(5)].join('  '));
    console.log('  ' + '─'.repeat(87));
    for (const [ep, s] of Object.entries(epStats)) {
        console.log('  ' + [
            ep.padEnd(24),
            String(s.requests).padStart(6),
            String(s.failure).padStart(6),
            `${s.failRate.toFixed(1)}%`.padStart(7),
            `${s.avg.toFixed(0)}ms`.padStart(8),
            `${s.p95.toFixed(0)}ms`.padStart(8),
            String(s.netFail).padStart(5),
            String(s.http5xx).padStart(5),
        ].join('  '));
    }
    console.log(hr);

    return {
        'results/report.html':    html,
        'results/summary.json':   JSON.stringify(data),
        'results/endpoints.json': JSON.stringify(epStats, null, 2),
        stdout:                   textSummary(data, { indent: ' ', enableColors: true }),
    };
}