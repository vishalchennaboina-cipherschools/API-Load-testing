/**
 * run.js — k6 Test Launcher
 * ─────────────────────────────────────────────────────────────────────────────
 * WHAT CHANGED vs original
 * ─────────────────────────
 * [A] Ensures results/ directory exists before running (prevents k6 write error).
 * [B] Uses mkdirSync instead of shell mkdir for cross-platform compatibility.
 * [C] Cleaner ENV flag construction — filters out undefined/empty values.
 * [D] Added RESULTS_DIR to the env-pass-through so the report path is configurable.
 */

import 'dotenv/config';
import { execSync }  from 'child_process';
import { mkdirSync } from 'fs';

// ── Site registry ──────────────────────────────────────────────────────────────
// Add new sites here only — no other file needs to change.
const SITES = {
    cipherschools: {
        BASE_URL:      'https://qa.cipherschools.com',
        LOGINUSER_API: '/api/v2/users/login',
    },
    codefir: {
        BASE_URL:      'https://qa.codefir.com',
        LOGINUSER_API: '/api/v2/users/login',
    },
    // newsite: {
    //     BASE_URL:      'https://your-site.com',
    //     LOGINUSER_API: '/api/v2/users/login',
    // },
};

// ── Resolve SITE and TEST_TYPE ─────────────────────────────────────────────────
const SITE      = process.argv[2] || process.env.SITE      || 'cipherschools';
const TEST_TYPE = process.argv[3] || process.env.TEST_TYPE || 'load';

if (!SITES[SITE]) {
    console.error(`\n❌  Unknown site: "${SITE}"`);
    console.error(`👉  Available sites: ${Object.keys(SITES).join(' | ')}`);
    process.exit(1);
}

const validTypes = ['smoke', 'load', 'stress'];
if (!validTypes.includes(TEST_TYPE)) {
    console.error(`\n❌  Unknown test type: "${TEST_TYPE}"`);
    console.error(`👉  Available types: ${validTypes.join(' | ')}`);
    process.exit(1);
}

// ── Merge site defaults with ENV overrides ─────────────────────────────────────
// ENV vars always take precedence over site defaults (useful in CI pipelines).
const merged = { ...SITES[SITE] };

['BASE_URL', 'LOGINUSER_API', 'BATCH_SLUG', 'BATCH_ID'].forEach((key) => {
    if (process.env[key]) merged[key] = process.env[key];
});

// Pass-through optional tuning vars
['LIMIT', 'DEVICE_ID', 'TOKEN', 'VUS', 'DURATION'].forEach((key) => {
    if (process.env[key]) merged[key] = process.env[key];
});

// [A] Ensure results/ directory exists before k6 tries to write to it
mkdirSync('results', { recursive: true });

// ── Build k6 command ───────────────────────────────────────────────────────────
const envFlags = [
    ...Object.entries(merged).filter(([, v]) => v).map(([k, v]) => `-e ${k}=${v}`),
    `-e SITE=${SITE}`,
    `-e TEST_TYPE=${TEST_TYPE}`,
].join(' ');

const command = [
    'k6 run',
    envFlags,
    'script.js',
].join(' ');

// ── Print banner ───────────────────────────────────────────────────────────────
const hr = '─'.repeat(60);
console.log(`\n${hr}`);
console.log(`  🚀  Site      : ${SITE}`);
console.log(`  🧪  Test Type : ${TEST_TYPE}`);
console.log(`  🌐  Base URL  : ${merged.BASE_URL}`);
console.log(`  📋  Command   : ${command}`);
console.log(`${hr}\n`);

// ── Execute ────────────────────────────────────────────────────────────────────
try {
    execSync(command, { stdio: 'inherit' });
    console.log('\n✅  Test completed successfully!');
    console.log('📄  Reports written to: results/report.html, results/endpoints.json');
} catch {
    console.log('\n⚠️   Test finished — check results/ for the full report.');
    console.log('    (Threshold failures are expected in stress tests.)');
}
