/**
 * lib/logger.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Structured JSON logger for k6 VU context.
 *
 * WHAT CHANGED vs original
 * ─────────────────────────
 * [A] Every log line is a self-contained JSON object — parseable by Loki,
 *     Elasticsearch, Datadog, or any log aggregator without a custom parser.
 * [B] All log lines carry: timestamp, level, endpoint, vu, iter, status,
 *     duration_ms, reason. Optional extra fields are spread in.
 * [C] logFailure() is the primary failure path — it covers every failure
 *     category (network, timeout, rate-limit, auth, 4xx, 5xx).
 * [D] statusReason() gives a human-readable category for any HTTP status code
 *     so reports don't just show raw numbers.
 */

// ── Private helper ─────────────────────────────────────────────────────────────
function _emit(level, endpoint, extra = {}) {
    const line = JSON.stringify({
        ts:        new Date().toISOString(),   // ISO-8601, sortable
        level,
        endpoint,
        vu:        __VU,
        iter:      __ITER,
        ...extra,
    });

    // k6 routes console output levels to its own log system.
    // Using console.error for ERROR so CI pipelines can grep for failures.
    if (level === 'ERROR') {
        console.error(line);
    } else if (level === 'WARN') {
        console.warn(line);
    } else {
        console.log(line);
    }
}

// ── Public API ──────────────────────────────────────────────────────────────────

/**
 * Log a successful HTTP call.
 *
 * @param {string} endpoint   Endpoint key
 * @param {number} status     HTTP status code
 * @param {number} durationMs Response time in ms
 * @param {object} extra      Any additional context fields
 */
export function logSuccess(endpoint, status, durationMs, extra = {}) {
    _emit('INFO', endpoint, {
        event:       'http_success',
        status,
        duration_ms: Math.round(durationMs),
        ...extra,
    });
}

/**
 * Log a failed HTTP call with full diagnostic context.
 *
 * @param {string} endpoint   Endpoint key
 * @param {number} status     HTTP status code (0 = no connection)
 * @param {number} durationMs Response time in ms
 * @param {string} reason     Human-readable failure category
 * @param {object} extra      Additional context (body preview, email, etc.)
 */
export function logFailure(endpoint, status, durationMs, reason, extra = {}) {
    _emit('ERROR', endpoint, {
        event:       'http_failure',
        status,
        duration_ms: Math.round(durationMs),
        reason,
        ...extra,
    });
}

/**
 * Log a network-level failure (status 0 — no TCP connection established).
 *
 * @param {string} endpoint   Endpoint key
 * @param {object} extra      Additional context
 */
export function logNetworkFailure(endpoint, extra = {}) {
    _emit('ERROR', endpoint, {
        event:       'network_failure',
        status:      0,
        duration_ms: 0,
        reason:      'no_tcp_connection',
        ...extra,
    });
}

/**
 * Log a non-fatal warning (rate limits, retries, slow responses, parse errors).
 *
 * @param {string} endpoint   Endpoint key
 * @param {string} reason     Short machine-readable reason
 * @param {object} extra      Additional context
 */
export function logWarning(endpoint, reason, extra = {}) {
    _emit('WARN', endpoint, {
        event: 'warning',
        reason,
        ...extra,
    });
}

/**
 * Map an HTTP status code to a human-readable failure reason.
 * Used in log lines and HTML report failure tables.
 *
 * @param  {number} status  HTTP status code
 * @returns {string}        Short reason string
 */
export function statusReason(status) {
    if (status === 0)   return 'network_error_or_timeout';
    if (status === 400) return 'bad_request';
    if (status === 401) return 'unauthorized';
    if (status === 403) return 'forbidden';
    if (status === 404) return 'not_found';
    if (status === 408) return 'request_timeout';
    if (status === 422) return 'unprocessable_entity';
    if (status === 429) return 'rate_limited';
    if (status === 500) return 'internal_server_error';
    if (status === 502) return 'bad_gateway';
    if (status === 503) return 'service_unavailable';
    if (status === 504) return 'gateway_timeout';
    if (status >= 400 && status < 500) return `http_4xx_${status}`;
    if (status >= 500) return `http_5xx_${status}`;
    return `unexpected_status_${status}`;
}
