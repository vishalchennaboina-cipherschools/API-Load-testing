/**
 * lib/endpoint-metrics.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralised per-endpoint metric registry.
 *
 * WHAT CHANGED vs original
 * ─────────────────────────
 * [A] Each endpoint now gets 10 dedicated metric buckets instead of a single
 *     Trend, giving stakeholders granular failure-category breakdowns.
 * [B] record() is the single write-path: it categorises every response into
 *     the correct bucket automatically — no scattered metric.add() calls.
 * [C] getRegistry() is consumed by html-report.js and handleSummary so the
 *     same object describes what was registered vs what was measured.
 */

import { Counter, Trend, Rate } from 'k6/metrics';

// ── Internal store ────────────────────────────────────────────────────────────
const _registry = {};   // key → { duration, success, failure, … }

/**
 * registerEndpoint(key)
 * Call once per logical endpoint during init (top-level module scope).
 * Creates 10 metric buckets for that endpoint.
 *
 * @param {string} key  Short identifier, e.g. 'login', 'batch'
 */
export function registerEndpoint(key) {
    if (_registry[key]) return;   // idempotent — safe to call twice

    _registry[key] = {
        // ── Timing ────────────────────────────────────────────────────────────
        duration:  new Trend  (`ep_${key}_duration`,  true),   // 'true' = high-res

        // ── Outcome counters ──────────────────────────────────────────────────
        success:   new Counter(`ep_${key}_success`),
        failure:   new Counter(`ep_${key}_failure`),

        // ── Failure-category counters ─────────────────────────────────────────
        http4xx:   new Counter(`ep_${key}_http4xx`),   // 400–499 (excl. 401, 429)
        http5xx:   new Counter(`ep_${key}_http5xx`),   // 500–599
        timeout:   new Counter(`ep_${key}_timeout`),   // status 0, likely timeout
        rateLimit: new Counter(`ep_${key}_ratelimit`), // 429
        authFail:  new Counter(`ep_${key}_authfail`),  // 401 / 403
        netFail:   new Counter(`ep_${key}_netfail`),   // status 0, no TCP

        // ── Success rate (for threshold: rate>0.99) ───────────────────────────
        successRate: new Rate(`ep_${key}_success_rate`),
    };
}

/**
 * record(key, res, passed)
 * Single write-path. Call after every HTTP response.
 *
 * @param {string}  key     Endpoint key (must have been registered)
 * @param {object}  res     k6 HTTP response object
 * @param {boolean} passed  Whether all k6 checks passed
 */
export function record(key, res, passed) {
    const m = _registry[key];
    if (!m) return;   // silently ignore unregistered keys

    const dur    = res?.timings?.duration ?? 0;
    const status = res?.status           ?? 0;

    // Record duration regardless of outcome — gives full picture
    m.duration.add(dur);
    m.successRate.add(passed ? 1 : 0);

    if (passed) {
        m.success.add(1);
        return;
    }

    // ── Categorise failure ────────────────────────────────────────────────────
    m.failure.add(1);

    if (status === 0) {
        // No TCP connection at all — could be timeout or hard network error.
        // k6 sets status=0 for both; treat as netFail here; callers can
        // additionally increment timeout if they detect a timeout header.
        m.netFail.add(1);
    } else if (status === 429) {
        m.rateLimit.add(1);
    } else if (status === 401 || status === 403) {
        m.authFail.add(1);
    } else if (status >= 400 && status < 500) {
        m.http4xx.add(1);
    } else if (status >= 500) {
        m.http5xx.add(1);
    }
    // 3xx or unexpected codes fall through without a category counter —
    // they still land in failure so they're never silently lost.
}

/**
 * recordTimeout(key)
 * Call in addition to record() when you can confirm the failure was a timeout
 * (e.g. status 0 AND the k6 error_code indicates a timeout).
 */
export function recordTimeout(key) {
    const m = _registry[key];
    if (m) m.timeout.add(1);
}

/**
 * getRegistry()
 * Returns the full registry map for inspection / report generation.
 */
export function getRegistry() {
    return _registry;
}
