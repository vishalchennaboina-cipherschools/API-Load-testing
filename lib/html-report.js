/**
 * lib/html-report.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Enterprise HTML report generator.
 *
 * WHAT CHANGED vs original
 * ─────────────────────────
 * [A] Completely custom HTML — no third-party benc-uk dependency. Self-contained
 *     single-file output with inlined CSS and JS; opens in any browser offline.
 * [B] Executive Summary card row at the top — management-friendly pass/fail,
 *     total requests, global error rate, and P95.
 * [C] Test Configuration block — records every ENV var used so results are
 *     reproducible and auditable.
 * [D] Per-endpoint table with colour-coded rows: red = failing SLA,
 *     yellow = borderline (p95 > 2 s), green = healthy.
 * [E] Failure Analysis section — one dedicated table per endpoint listing
 *     error category, count, and % share of that endpoint's total requests.
 * [F] SLA Compliance section — explicit pass/fail badge per threshold.
 * [G] Bottleneck Detection — automated rule-based recommendations appended
 *     as a prioritised list at the bottom of the report.
 * [H] All numeric values are right-aligned and formatted for readability.
 */

// ── Formatting helpers ─────────────────────────────────────────────────────────

const fmt  = (n, d = 0) => (typeof n === 'number' ? n.toFixed(d) : '—');
const pct  = (n)        => fmt(n, 1) + '%';
const ms   = (n)        => fmt(n, 0) + ' ms';
const num  = (n)        => (typeof n === 'number' ? n.toLocaleString() : '—');

// ── Colour helpers ─────────────────────────────────────────────────────────────

function rowClass(ep) {
    if (ep.failRate > 1)  return 'row-red';
    if (ep.p95 > 2000)    return 'row-yellow';
    return 'row-green';
}

function badge(pass, passLabel = 'PASS', failLabel = 'FAIL') {
    return pass
        ? `<span class="badge badge-pass">${passLabel}</span>`
        : `<span class="badge badge-fail">${failLabel}</span>`;
}

function slaStatus(value, threshold, lowerBetter = true) {
    const pass = lowerBetter ? value <= threshold : value >= threshold;
    return badge(pass);
}

// ── Bottleneck detection ───────────────────────────────────────────────────────

function detectBottlenecks(globalMetrics, epStats) {
    const recs = [];

    // Global error rate
    if (globalMetrics.failRate > 5) {
        recs.push({
            severity: 'critical',
            area:     'System-wide',
            finding:  `Overall error rate is ${pct(globalMetrics.failRate)} — exceeds critical 5% threshold.`,
            action:   'Stop further load increases. Investigate server logs and autoscaling policies immediately.',
        });
    } else if (globalMetrics.failRate > 1) {
        recs.push({
            severity: 'warning',
            area:     'System-wide',
            finding:  `Overall error rate is ${pct(globalMetrics.failRate)} — exceeds SLA target of <1%.`,
            action:   'Review server capacity, connection pool limits, and upstream dependencies.',
        });
    }

    for (const [ep, s] of Object.entries(epStats)) {
        const name = ep.toUpperCase();

        if (s.p99 > 5000) {
            recs.push({
                severity: 'critical',
                area:     name,
                finding:  `P99 response time is ${ms(s.p99)}, exceeding the 5 000 ms SLA.`,
                action:   'Profile slow query paths. Add caching, index optimisation, or horizontal scaling.',
            });
        } else if (s.p95 > 3000) {
            recs.push({
                severity: 'warning',
                area:     name,
                finding:  `P95 response time is ${ms(s.p95)}, exceeding the 3 000 ms SLA.`,
                action:   'Investigate slow requests in the 95th–99th percentile. Check DB lock contention.',
            });
        }

        if (s.rateLimit > 0) {
            recs.push({
                severity: 'warning',
                area:     name,
                finding:  `${s.rateLimit} requests hit rate-limiting (HTTP 429).`,
                action:   'Implement token-bucket client-side throttling or negotiate higher API rate limits.',
            });
        }

        if (s.authFail > 0) {
            recs.push({
                severity: 'warning',
                area:     name,
                finding:  `${s.authFail} authentication failures (HTTP 401/403).`,
                action:   'Verify token refresh logic. Ensure test credentials have not expired mid-test.',
            });
        }

        if (s.netFail > 0) {
            recs.push({
                severity: 'critical',
                area:     name,
                finding:  `${s.netFail} network-level failures (connection refused / DNS failure).`,
                action:   'Check service health, DNS resolution, and firewall rules from the load-generator host.',
            });
        }

        if (s.http5xx > 0) {
            recs.push({
                severity: 'critical',
                area:     name,
                finding:  `${s.http5xx} server-side errors (HTTP 5xx).`,
                action:   'Examine application error logs and APM traces for the duration of this test run.',
            });
        }

        if (s.requests > 0 && s.max > s.avg * 10) {
            recs.push({
                severity: 'info',
                area:     name,
                finding:  `Max response time (${ms(s.max)}) is >10× the average (${ms(s.avg)}) — high variance detected.`,
                action:   'Look for GC pauses, cold starts, or CPU throttling causing tail latency spikes.',
            });
        }
    }

    if (recs.length === 0) {
        recs.push({
            severity: 'info',
            area:     'System-wide',
            finding:  'All SLA thresholds met. No bottlenecks detected at this load level.',
            action:   'Consider running a stress test to find the breaking point.',
        });
    }

    return recs;
}

// ── Main export ────────────────────────────────────────────────────────────────

/**
 * generateHtmlReport(data, epStats, config)
 *
 * @param {object} data      Raw k6 summary data object (passed to handleSummary)
 * @param {object} epStats   Plain-object snapshot from extractEpStats()
 * @param {object} config    { testType, baseUrl, loginApi, batchSlug, batchId }
 * @returns {string}         Complete HTML string for writing to results/report.html
 */
export function generateHtmlReport(data, epStats, config = {}) {
    const r  = (m, k) => data.metrics[m]?.values[k]        ?? 0;
    const rc = (m)    => data.metrics[m]?.values?.count     ?? 0;

    // ── Global metrics ─────────────────────────────────────────────────────────
    const totalReqs   = rc('http_reqs');
    const failedRate  = r('http_req_failed', 'rate') * 100;
    const successRate = 100 - failedRate;
    const avgDur      = r('http_req_duration', 'avg');
    const p95Dur      = r('http_req_duration', 'p(95)');
    const p99Dur      = r('http_req_duration', 'p(99)');
    const vus         = r('vus_max', 'max') || r('vus', 'max') || 0;
    const testDurSec  = (r('iteration_duration', 'max') || 0) / 1000;
    const rps         = testDurSec > 0 ? (totalReqs / testDurSec).toFixed(1) : '—';

    // Aggregate failure categories across all endpoints
    let totalNet = 0, total4xx = 0, total5xx = 0, totalTO = 0, totalRL = 0, totalAuth = 0;
    for (const s of Object.values(epStats)) {
        totalNet  += s.netFail;
        total4xx  += s.http4xx;
        total5xx  += s.http5xx;
        totalTO   += s.timeout;
        totalRL   += s.rateLimit;
        totalAuth += s.authFail;
    }

    const globalMetrics = { failRate: failedRate };

    // ── SLA check flags ────────────────────────────────────────────────────────
    const slaErrorRate   = failedRate < 1;
    const slaP95         = p95Dur < 3000;
    const slaP99         = p99Dur < 5000;
    const slaSuccessRate = successRate > 99;
    const overallPass    = slaErrorRate && slaP95 && slaP99 && slaSuccessRate;

    // ── Bottleneck analysis ────────────────────────────────────────────────────
    const recommendations = detectBottlenecks(globalMetrics, epStats);

    // ── Timestamp ─────────────────────────────────────────────────────────────
    const generatedAt = new Date().toLocaleString('en-US', {
        dateStyle: 'full', timeStyle: 'medium',
    });

    // ══════════════════════════════════════════════════════════════════════════
    // HTML assembly
    // ══════════════════════════════════════════════════════════════════════════

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>k6 Load Test Report — ${config.testType?.toUpperCase() ?? 'LOAD'}</title>
<style>
  /* ── Reset & base ─────────────────────────────────────────────── */
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    background: #f0f2f5;
    color: #1a1a2e;
    line-height: 1.6;
  }

  /* ── Page layout ──────────────────────────────────────────────── */
  .page-header {
    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
    color: #fff;
    padding: 36px 40px 28px;
  }
  .page-header h1 { font-size: 26px; font-weight: 700; letter-spacing: -0.5px; }
  .page-header .subtitle { font-size: 13px; opacity: 0.7; margin-top: 4px; }
  .overall-badge {
    display: inline-block;
    margin-top: 12px;
    padding: 6px 20px;
    border-radius: 20px;
    font-weight: 700;
    font-size: 15px;
    letter-spacing: 0.5px;
  }
  .overall-pass { background: #22c55e; color: #fff; }
  .overall-fail { background: #ef4444; color: #fff; }

  .container { max-width: 1280px; margin: 0 auto; padding: 28px 24px; }

  /* ── Section wrapper ──────────────────────────────────────────── */
  .section {
    background: #fff;
    border-radius: 10px;
    padding: 24px 28px;
    margin-bottom: 24px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.08);
  }
  .section-title {
    font-size: 16px;
    font-weight: 700;
    color: #0f3460;
    margin-bottom: 18px;
    padding-bottom: 10px;
    border-bottom: 2px solid #e8ecf0;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .section-title::before {
    content: '';
    display: inline-block;
    width: 4px;
    height: 18px;
    border-radius: 2px;
    background: #0f3460;
  }

  /* ── KPI cards ────────────────────────────────────────────────── */
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 16px;
    margin-bottom: 0;
  }
  .kpi-card {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 16px;
    text-align: center;
  }
  .kpi-card .kpi-value {
    font-size: 26px;
    font-weight: 800;
    line-height: 1.1;
    color: #0f3460;
  }
  .kpi-card .kpi-label { font-size: 11px; color: #64748b; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
  .kpi-card.kpi-danger  .kpi-value { color: #dc2626; }
  .kpi-card.kpi-warning .kpi-value { color: #d97706; }
  .kpi-card.kpi-success .kpi-value { color: #16a34a; }

  /* ── Two-column config grid ───────────────────────────────────── */
  .config-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 32px;
  }
  .config-row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid #f0f2f5; }
  .config-key   { color: #64748b; font-size: 13px; }
  .config-value { font-weight: 600; font-size: 13px; color: #1a1a2e; }

  /* ── Tables ───────────────────────────────────────────────────── */
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  thead th {
    background: #1a1a2e;
    color: #e2e8f0;
    padding: 10px 12px;
    text-align: right;
    font-weight: 600;
    white-space: nowrap;
  }
  thead th:first-child { text-align: left; }
  tbody td { padding: 9px 12px; text-align: right; border-bottom: 1px solid #f0f2f5; }
  tbody td:first-child { text-align: left; font-weight: 600; }
  tbody tr:hover { background: #f8fafc; }

  /* Row colouring */
  .row-red    td:first-child { border-left: 4px solid #dc2626; }
  .row-yellow td:first-child { border-left: 4px solid #f59e0b; }
  .row-green  td:first-child { border-left: 4px solid #22c55e; }

  /* Inline cell highlights */
  .cell-red    { color: #dc2626; font-weight: 700; }
  .cell-yellow { color: #d97706; font-weight: 600; }
  .cell-green  { color: #16a34a; }

  /* ── Badges ───────────────────────────────────────────────────── */
  .badge {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .badge-pass { background: #dcfce7; color: #166534; }
  .badge-fail { background: #fee2e2; color: #991b1b; }
  .badge-warn { background: #fef3c7; color: #92400e; }

  /* ── SLA table ────────────────────────────────────────────────── */
  .sla-table td:last-child { text-align: center; }

  /* ── Recommendations ──────────────────────────────────────────── */
  .rec-list { list-style: none; }
  .rec-item {
    padding: 12px 16px;
    border-radius: 7px;
    margin-bottom: 10px;
    display: grid;
    grid-template-columns: 90px 140px 1fr 1fr;
    gap: 8px;
    align-items: start;
    font-size: 13px;
  }
  .rec-critical { background: #fef2f2; border: 1px solid #fecaca; }
  .rec-warning  { background: #fffbeb; border: 1px solid #fde68a; }
  .rec-info     { background: #f0f9ff; border: 1px solid #bae6fd; }
  .rec-severity { font-weight: 700; text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px; }
  .sev-critical { color: #dc2626; }
  .sev-warning  { color: #d97706; }
  .sev-info     { color: #0284c7; }
  .rec-area     { font-weight: 600; color: #0f3460; }
  .rec-label    { font-size: 11px; color: #64748b; text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.3px; }

  /* ── Error analysis ───────────────────────────────────────────── */
  .error-breakdown {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 20px;
  }
  .error-card {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    overflow: hidden;
  }
  .error-card-header {
    background: #f8fafc;
    padding: 10px 14px;
    font-weight: 700;
    font-size: 13px;
    color: #0f3460;
    border-bottom: 1px solid #e2e8f0;
  }
  .error-card table { margin: 0; }
  .error-card tbody td { padding: 7px 14px; font-size: 13px; }

  /* ── Footer ───────────────────────────────────────────────────── */
  .report-footer {
    text-align: center;
    color: #94a3b8;
    font-size: 12px;
    padding: 20px;
  }

  /* ── Print ────────────────────────────────────────────────────── */
  @media print {
    body { background: #fff; }
    .section { box-shadow: none; border: 1px solid #e2e8f0; }
  }
</style>
</head>
<body>

<!-- ══════════════════════════════════════════════════════ PAGE HEADER -->
<div class="page-header">
  <h1>⚡ k6 Load Test Report</h1>
  <div class="subtitle">Generated: ${generatedAt} &nbsp;·&nbsp; Test Type: ${(config.testType || 'load').toUpperCase()} &nbsp;·&nbsp; Base URL: ${config.baseUrl || '—'}</div>
  <div class="overall-badge ${overallPass ? 'overall-pass' : 'overall-fail'}">
    ${overallPass ? '✅ OVERALL: PASS — All SLA Thresholds Met' : '❌ OVERALL: FAIL — SLA Thresholds Breached'}
  </div>
</div>

<div class="container">

<!-- ══════════════════════════════════════════════════════ EXECUTIVE SUMMARY -->
<div class="section">
  <div class="section-title">Executive Summary</div>
  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-value">${num(totalReqs)}</div>
      <div class="kpi-label">Total Requests</div>
    </div>
    <div class="kpi-card ${successRate >= 99 ? 'kpi-success' : 'kpi-danger'}">
      <div class="kpi-value">${pct(successRate)}</div>
      <div class="kpi-label">Success Rate</div>
    </div>
    <div class="kpi-card ${failedRate < 1 ? '' : failedRate < 5 ? 'kpi-warning' : 'kpi-danger'}">
      <div class="kpi-value">${pct(failedRate)}</div>
      <div class="kpi-label">Error Rate</div>
    </div>
    <div class="kpi-card ${p95Dur < 3000 ? '' : 'kpi-warning'}">
      <div class="kpi-value">${ms(p95Dur)}</div>
      <div class="kpi-label">P95 Latency</div>
    </div>
    <div class="kpi-card ${p99Dur < 5000 ? '' : 'kpi-danger'}">
      <div class="kpi-value">${ms(p99Dur)}</div>
      <div class="kpi-label">P99 Latency</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${ms(avgDur)}</div>
      <div class="kpi-label">Avg Latency</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${num(vus)}</div>
      <div class="kpi-label">Peak VUs</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-value">${rps}</div>
      <div class="kpi-label">Requests/sec</div>
    </div>
  </div>
</div>

<!-- ══════════════════════════════════════════════════════ TEST CONFIGURATION -->
<div class="section">
  <div class="section-title">Test Configuration</div>
  <div class="config-grid">
    <div>
      <div class="config-row"><span class="config-key">Test Type</span><span class="config-value">${config.testType?.toUpperCase() ?? '—'}</span></div>
      <div class="config-row"><span class="config-key">Base URL</span><span class="config-value">${config.baseUrl ?? '—'}</span></div>
      <div class="config-row"><span class="config-key">Login API</span><span class="config-value">${config.loginApi ?? '—'}</span></div>
      <div class="config-row"><span class="config-key">Batch Slug</span><span class="config-value">${config.batchSlug ?? '—'}</span></div>
    </div>
    <div>
      <div class="config-row"><span class="config-key">Batch ID</span><span class="config-value">${config.batchId ?? '—'}</span></div>
      <div class="config-row"><span class="config-key">Peak VUs</span><span class="config-value">${num(vus)}</span></div>
      <div class="config-row"><span class="config-key">Total Requests</span><span class="config-value">${num(totalReqs)}</span></div>
      <div class="config-row"><span class="config-key">Generated At</span><span class="config-value">${generatedAt}</span></div>
    </div>
  </div>
</div>

<!-- ══════════════════════════════════════════════════════ THROUGHPUT METRICS -->
<div class="section">
  <div class="section-title">Throughput &amp; Error Distribution</div>
  <div class="kpi-grid">
    <div class="kpi-card ${totalNet > 0 ? 'kpi-danger' : ''}">
      <div class="kpi-value">${num(totalNet)}</div>
      <div class="kpi-label">Network Failures</div>
    </div>
    <div class="kpi-card ${totalTO > 0 ? 'kpi-warning' : ''}">
      <div class="kpi-value">${num(totalTO)}</div>
      <div class="kpi-label">Timeouts</div>
    </div>
    <div class="kpi-card ${total4xx > 0 ? 'kpi-warning' : ''}">
      <div class="kpi-value">${num(total4xx)}</div>
      <div class="kpi-label">HTTP 4xx</div>
    </div>
    <div class="kpi-card ${total5xx > 0 ? 'kpi-danger' : ''}">
      <div class="kpi-value">${num(total5xx)}</div>
      <div class="kpi-label">HTTP 5xx</div>
    </div>
    <div class="kpi-card ${totalRL > 0 ? 'kpi-warning' : ''}">
      <div class="kpi-value">${num(totalRL)}</div>
      <div class="kpi-label">Rate Limited (429)</div>
    </div>
    <div class="kpi-card ${totalAuth > 0 ? 'kpi-warning' : ''}">
      <div class="kpi-value">${num(totalAuth)}</div>
      <div class="kpi-label">Auth Failures</div>
    </div>
  </div>
</div>

<!-- ══════════════════════════════════════════════════════ ENDPOINT PERFORMANCE TABLE -->
<div class="section">
  <div class="section-title">Per-Endpoint Performance</div>
  <p style="font-size:12px;color:#64748b;margin-bottom:14px;">
    🔴 Red = error rate &gt;1% or SLA breach &nbsp;·&nbsp;
    🟡 Yellow = P95 &gt;2 000 ms (approaching threshold) &nbsp;·&nbsp;
    🟢 Green = healthy
  </p>
  <div style="overflow-x:auto;">
  <table>
    <thead>
      <tr>
        <th>Endpoint</th>
        <th>Requests</th>
        <th>Success</th>
        <th>Failures</th>
        <th>Fail %</th>
        <th>Avg</th>
        <th>Median</th>
        <th>P90</th>
        <th>P95</th>
        <th>P99</th>
        <th>Min</th>
        <th>Max</th>
        <th>Net Fail</th>
        <th>4xx</th>
        <th>5xx</th>
        <th>429</th>
        <th>Auth Fail</th>
      </tr>
    </thead>
    <tbody>
      ${Object.entries(epStats).map(([ep, s]) => `
      <tr class="${rowClass(s)}">
        <td>${ep}</td>
        <td>${num(s.requests)}</td>
        <td class="cell-green">${num(s.success)}</td>
        <td class="${s.failure > 0 ? 'cell-red' : ''}">${num(s.failure)}</td>
        <td class="${s.failRate > 1 ? 'cell-red' : s.failRate > 0 ? 'cell-yellow' : 'cell-green'}">${pct(s.failRate)}</td>
        <td>${ms(s.avg)}</td>
        <td>${ms(s.med)}</td>
        <td>${ms(s.p90)}</td>
        <td class="${s.p95 > 3000 ? 'cell-red' : s.p95 > 2000 ? 'cell-yellow' : ''}">${ms(s.p95)}</td>
        <td class="${s.p99 > 5000 ? 'cell-red' : s.p99 > 4000 ? 'cell-yellow' : ''}">${ms(s.p99)}</td>
        <td>${ms(s.min)}</td>
        <td class="${s.max > 5000 ? 'cell-yellow' : ''}">${ms(s.max)}</td>
        <td class="${s.netFail > 0 ? 'cell-red' : ''}">${num(s.netFail)}</td>
        <td class="${s.http4xx > 0 ? 'cell-yellow' : ''}">${num(s.http4xx)}</td>
        <td class="${s.http5xx > 0 ? 'cell-red' : ''}">${num(s.http5xx)}</td>
        <td class="${s.rateLimit > 0 ? 'cell-yellow' : ''}">${num(s.rateLimit)}</td>
        <td class="${s.authFail > 0 ? 'cell-yellow' : ''}">${num(s.authFail)}</td>
      </tr>`).join('')}
    </tbody>
  </table>
  </div>
</div>

<!-- ══════════════════════════════════════════════════════ FAILURE ANALYSIS -->
<div class="section">
  <div class="section-title">Failure Analysis — Per Endpoint</div>
  <div class="error-breakdown">
    ${Object.entries(epStats).map(([ep, s]) => {
        const categories = [
            { label: 'Network Failure',    count: s.netFail,   reason: 'No TCP connection / DNS failure' },
            { label: 'Timeout',            count: s.timeout,   reason: 'Request timed out before response' },
            { label: 'HTTP 4xx',           count: s.http4xx,   reason: 'Client-side / bad request errors' },
            { label: 'HTTP 5xx',           count: s.http5xx,   reason: 'Server-side errors' },
            { label: 'Rate Limited (429)', count: s.rateLimit, reason: 'Too many requests' },
            { label: 'Auth Failure',       count: s.authFail,  reason: 'HTTP 401 / 403' },
        ].filter(c => c.count > 0);

        return `
        <div class="error-card">
          <div class="error-card-header">
            ${ep.toUpperCase()} &nbsp;
            ${s.failure > 0 ? `<span class="badge badge-fail">${num(s.failure)} failures (${pct(s.failRate)})</span>` : '<span class="badge badge-pass">No Failures</span>'}
          </div>
          ${categories.length === 0 ? '<p style="padding:12px 14px;color:#64748b;font-size:13px;">✅ No failures recorded for this endpoint.</p>' : `
          <table>
            <thead><tr><th>Category</th><th>Count</th><th>% of Requests</th><th>Reason</th></tr></thead>
            <tbody>
              ${categories.map(c => `
              <tr>
                <td style="text-align:left">${c.label}</td>
                <td class="cell-red">${num(c.count)}</td>
                <td>${s.requests > 0 ? pct((c.count / s.requests) * 100) : '—'}</td>
                <td style="text-align:left;color:#64748b">${c.reason}</td>
              </tr>`).join('')}
            </tbody>
          </table>`}
        </div>`;
    }).join('')}
  </div>
</div>

<!-- ══════════════════════════════════════════════════════ SLA COMPLIANCE -->
<div class="section">
  <div class="section-title">SLA Compliance</div>
  <table class="sla-table">
    <thead>
      <tr>
        <th>Threshold</th>
        <th>Target</th>
        <th>Actual</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Global Error Rate</td>
        <td>&lt; 1%</td>
        <td class="${!slaErrorRate ? 'cell-red' : ''}">${pct(failedRate)}</td>
        <td>${badge(slaErrorRate)}</td>
      </tr>
      <tr>
        <td>Global P95 Response Time</td>
        <td>&lt; 3 000 ms</td>
        <td class="${!slaP95 ? 'cell-red' : ''}">${ms(p95Dur)}</td>
        <td>${badge(slaP95)}</td>
      </tr>
      <tr>
        <td>Global P99 Response Time</td>
        <td>&lt; 5 000 ms</td>
        <td class="${!slaP99 ? 'cell-red' : ''}">${ms(p99Dur)}</td>
        <td>${badge(slaP99)}</td>
      </tr>
      <tr>
        <td>Global Success Rate</td>
        <td>&gt; 99%</td>
        <td class="${!slaSuccessRate ? 'cell-red' : ''}">${pct(successRate)}</td>
        <td>${badge(slaSuccessRate)}</td>
      </tr>
      ${Object.entries(epStats).map(([ep, s]) => `
      <tr>
        <td>${ep} — P95</td>
        <td>&lt; 3 000 ms</td>
        <td class="${s.p95 > 3000 ? 'cell-red' : ''}">${ms(s.p95)}</td>
        <td>${badge(s.p95 < 3000)}</td>
      </tr>
      <tr>
        <td>${ep} — P99</td>
        <td>&lt; 5 000 ms</td>
        <td class="${s.p99 > 5000 ? 'cell-red' : ''}">${ms(s.p99)}</td>
        <td>${badge(s.p99 < 5000)}</td>
      </tr>
      <tr>
        <td>${ep} — Failure Count</td>
        <td>&lt; 10 total</td>
        <td class="${s.failure >= 10 ? 'cell-red' : ''}">${num(s.failure)}</td>
        <td>${badge(s.failure < 10)}</td>
      </tr>`).join('')}
    </tbody>
  </table>
</div>

<!-- ══════════════════════════════════════════════════════ BOTTLENECK DETECTION / RECOMMENDATIONS -->
<div class="section">
  <div class="section-title">Bottleneck Detection &amp; Recommendations</div>
  <ul class="rec-list">
    ${recommendations.map(rec => `
    <li class="rec-item rec-${rec.severity}">
      <div>
        <div class="rec-label">Severity</div>
        <div class="rec-severity sev-${rec.severity}">${rec.severity.toUpperCase()}</div>
      </div>
      <div>
        <div class="rec-label">Area</div>
        <div class="rec-area">${rec.area}</div>
      </div>
      <div>
        <div class="rec-label">Finding</div>
        <div>${rec.finding}</div>
      </div>
      <div>
        <div class="rec-label">Recommended Action</div>
        <div>${rec.action}</div>
      </div>
    </li>`).join('')}
  </ul>
</div>

</div><!-- /container -->

<div class="report-footer">
  Generated by k6 Enterprise Load Test Suite &nbsp;·&nbsp; ${generatedAt}
</div>

</body>
</html>`;
}
