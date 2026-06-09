/**
 * tests/smoke.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Smoke test profile — minimal VUs, short duration.
 * Purpose: verify the system is up and all endpoints return 200 before
 * committing to a full load or stress run.
 *
 * USAGE:  TEST_TYPE=smoke k6 run script.js
 *         npm run cipher:smoke
 */
export const options = {
    // Single VU, 2 minutes — enough to hit every step once
    vus:      1,
    duration: '2m',

    thresholds: {
        // Smoke must be near-perfect — any failure is a blocker
        http_req_failed:   ['rate<0.001'],   // <0.1% errors
        http_req_duration: ['p(95)<5000'],   // more lenient — cold start expected
    },
};
