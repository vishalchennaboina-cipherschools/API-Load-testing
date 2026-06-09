/**
 * tests/stress.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Stress test profile — pushes well beyond expected load to find the system's
 * breaking point and observe degradation behaviour.
 *
 * WHAT CHANGED vs original
 * ─────────────────────────
 * [A] Stages ramp aggressively to 200 VUs — 2× the load test peak.
 * [B] A sustained plateau at peak gives the system time to exhibit steady-state
 *     failure behaviour (not just a transient spike).
 * [C] Thresholds are intentionally more lenient here — the goal is to *observe*
 *     degradation, not to block CI. Set abortOnFail: true if you want hard stops.
 *
 * USAGE:  TEST_TYPE=stress k6 run script.js
 *         npm run cipher:stress
 */
export const options = {
    stages: [
        { duration: '2m',  target: 50  },   // Warm-up
        { duration: '3m',  target: 100 },   // Ramp to load-test level
        { duration: '3m',  target: 150 },   // Beyond expected peak
        { duration: '5m',  target: 200 },   // Stress plateau
        { duration: '3m',  target: 200 },   // Hold: observe steady-state behaviour
        { duration: '2m',  target: 0   },   // Ramp-down: measure recovery
    ],

    // More lenient thresholds — stress tests are expected to breach load-test SLAs.
    // The purpose is visibility, not pass/fail gating.
    thresholds: {
        http_req_failed:   ['rate<0.05'],           // Allow up to 5% errors under stress
        http_req_duration: ['p(95)<6000', 'p(99)<10000'],
    },
};
