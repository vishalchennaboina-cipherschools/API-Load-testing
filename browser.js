    // import { browser } from 'k6/browser';
    // import { SharedArray } from 'k6/data';
    // import { check } from 'k6';

    // const users = new SharedArray('users', function () {
    //     return JSON.parse(open('./data/users.json'));
    // });

    // export const options = {
    //     scenarios: {
    //         ui: {
    //             executor: 'shared-iterations',
    //             vus: 1,
    //             iterations:5,
    //             maxDuration: '5m',
    //             options: {
    //                 browser: { type: 'chromium' },
    //             },
    //         },
    //     },
    // };

    // // Safe click: try CSS locator first, fall back to text= locator
    // async function clickByTextOrAttr(page, cssSelector, textValue, timeout = 15000) {
    //     try {
    //         const loc = page.locator(cssSelector);
    //         await loc.waitFor({ state: 'visible', timeout: 5000 });
    //         await loc.click();
    //     } catch (_) {
    //         const loc = page.locator(`text=${textValue}`).first();
    //         await loc.waitFor({ state: 'visible', timeout });
    //         await loc.click();
    //     }
    // }

    // // Safe click using only text= (always works in k6)
    // async function clickText(page, text, timeout = 15000) {
    //     const loc = page.locator(`text=${text}`).first();
    //     await loc.waitFor({ state: 'visible', timeout });
    //     await loc.click();
    // }

    // // Safe click using only pure CSS
    // async function clickCSS(page, selector, timeout = 15000) {
    //     const loc = page.locator(selector).first();
    //     await loc.waitFor({ state: 'visible', timeout });
    //     await loc.click();
    // }

    // export default async function () {
    //     const user = users[(__VU - 1) % users.length];
    //     console.log(`VU ${__VU} using ${user.email}`);

    //     const page = await browser.newPage();
    //     page.setDefaultTimeout(30000);

    //     try {

    //         // ── 1. Homepage ──────────────────────────────────────────
    //         await page.goto('https://qa.cipherschools.com/', {
    //             waitUntil: 'domcontentloaded',
    //             timeout: 60000,
    //         });
    //         await page.screenshot({ path: '01-homepage.png' });

    //         // ── 2. Accept cookies ────────────────────────────────────
    //         await page.getByRole('button', { name: 'Accept All' }).click();

    //         // ── 3. Login ─────────────────────────────────────────────
    //         // Use text= only — safe in k6
    //         await page.getByLabel('Signin').click();
    //         await page.screenshot({ path: '02-signin-clicked.png' });

    //         const emailInput = page.locator('input[type="email"]');
    //         await emailInput.waitFor({ state: 'visible', timeout: 15000 });
    //         await emailInput.click();
    //         await emailInput.fill(user.email);

    //         const passwordInput = page.locator('input[type="password"]');
    //         await passwordInput.waitFor({ state: 'visible' });
    //         await passwordInput.click();
    //         await passwordInput.fill(user.password);

    //         await page.screenshot({ path: '03-credentials-filled.png' });

    //         // Click the Signin submit button (last one = inside modal)
    //         await page.getByRole('button', { name: 'Signin' }).click();

    //         // Wait for modal to close = login done
    //         await page.screenshot({ path: '04-logged-in.png' });
    //         console.log('Login complete');

    // // ── 4. Batches ───────────────────────────────────────────
    //     await page.getByRole('link', { name: 'Batches' }).click();
    //     await page.screenshot({ path: '05-batches.png' });

    //     // ── Dismiss onboarding tour if present (new accounts only) ──
    //     try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Batches page ready');

    //     await page.screenshot({ path: '05b-tour-dismissed.png' });



    //         // Click first batch card (recorded ID may be environment-specific)
    //         await page.locator('#batches-tes6b207').getByRole('link').filter({ hasText: /^$/ }).click();
    //         await page.screenshot({ path: '06-batch-detail.png' });

    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Batch detail page ready');

    //     await page.screenshot({ path: '05b-tour-dismissed.png' });

    //         // ── 5. Syllabus ──────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Syllabus' }).click();
    //         console.log('Syllabus page ready');
    //         await page.screenshot({ path: '07-syllabus.png' });

    //         // ── 6. Lectures ──────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Lectures' }).click();
    //         console.log('Lectures page ready');
    //         await page.getByText('Start Now').click();
    //         console.log('Started first lecture');
    //         await page.screenshot({ path: '08-lectures.png' });

    //         // ── 7. Practice ──────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Practice' }).click();
    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Practice page ready');

    //     await page.screenshot({ path: '05b-tour-dismissed.png' });
    //         await page.getByRole('button', { name: 'Problems' }).click();
    //         await page.screenshot({ path: '09-problems.png' });

    //         await page.getByRole('button', { name: 'Assignments' }).click();
    //         await page.screenshot({ path: '10-assignments.png' });

    //         // ── 8. Tests ─────────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Tests' }).click();
    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Tests page ready');
    //     await page.screenshot({ path: '05b-tour-dismissed.png' });
    //         await page.getByRole('button', { name: 'Additional Tests' }).click();
    //         await page.screenshot({ path: '11-additional-tests.png' });

    //         // ── 9. Resources ─────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Resources' }).click();
    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Resources page ready');

    //     await page.screenshot({ path: '05b-tour-dismissed.png' });
    //         await page.screenshot({ path: '12-resources.png' });

    //         // ── 10. Performance ──────────────────────────────────────
    //         await page.getByRole('link', { name: 'Performance' }).click();
    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Performance page ready');
    //     await page.screenshot({ path: '05b-tour-dismissed.png' });
    //         await page.screenshot({ path: '13-performance.png' });

    //         // ── 11. Updates ──────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Updates' }).click();
    //         try {
    //         // Skip button: <button data-testid="button-skip" aria-live="off" label="Skip">
    //         const skipBtn = page.locator('button[data-testid="button-skip"]');
    //         await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
    //         await skipBtn.click();
    //         console.log('Onboarding tour dismissed');

    //         // Tour may have multiple steps — keep clicking Skip/Next until gone
    //         let tourSteps = 0;
    //         while (tourSteps < 10) {
    //             try {
    //                 const nextSkip = page.locator('button[data-testid="button-skip"]');
    //                 await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
    //                 await nextSkip.click();
    //                 tourSteps++;
    //             } catch (_) {
    //                 break; // No more skip buttons — tour is done
    //             }
    //         }
    //         console.log(`Tour fully dismissed after ${tourSteps + 1} step(s)`);
    //     } catch (_) {
    //         console.log('No onboarding tour present — continuing');
    //     }
    //     console.log('Updates page ready');
    //     await page.screenshot({ path: '05b-tour-dismissed.png' });
    //         await page.screenshot({ path: '14-updates.png' });

    //         // ── 12. Support ──────────────────────────────────────────
    //         await page.getByRole('link', { name: 'Support' }).click();
    //         await page.screenshot({ path: '15-support.png' });

    //         // ── 13. Return home ──────────────────────────────────────
    //         // Logo click — use CSS only (aria-label is valid CSS attribute selector)
    //         await page.getByRole('link', { name: 'cipherschools-logo' }).click();

    //         await page.getByRole('link', { name: 'Home' }).click();
    //         await page.screenshot({ path: '16-home-final.png' });

    //         check(page, {
    //             'returned to homepage': p => p.url().includes('cipherschools.com'),
    //         });

    //         console.log('All steps completed successfully');

    //     } catch (err) {
    //         console.error(`Test failed: ${err}`);
    //         await page.screenshot({ path: 'error-state.png' });
    //         throw err;
    //     } finally {
    //         await page.close();
    //     }
    // }

    import { browser } from 'k6/browser';
    import { SharedArray } from 'k6/data';
    import { check } from 'k6';

    const users = new SharedArray('users', function () {
        return JSON.parse(open('./data/users.json'));
    });

    export const options = {
        scenarios: {
            ui: {
                executor: 'shared-iterations',
                vus: 1,
                iterations: 1,
                maxDuration: '10m',          
                options: {
                    browser: { type: 'chromium' },
                },
            },
        },
    };

    // ─────────────────────────────────────────────────────────────
    // Helper: dismiss onboarding tour (shared across all pages)
    // ─────────────────────────────────────────────────────────────
    async function dismissTour(page) {
        try {
            const skipBtn = page.locator('button[data-testid="button-skip"]');
            await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
            await skipBtn.click();
            console.log('Onboarding tour — first step dismissed');

            let steps = 0;
            while (steps < 10) {
                try {
                    const nextSkip = page.locator('button[data-testid="button-skip"]');
                    await nextSkip.waitFor({ state: 'visible', timeout: 2000 });
                    await nextSkip.click();
                    steps++;
                } catch (_) {
                    break;
                }
            }
            console.log(`Tour fully dismissed after ${steps + 1} step(s)`);
        } catch (_) {
            console.log('No onboarding tour present — continuing');
        }
    }

    // ─────────────────────────────────────────────────────────────
    // Helper: safe click by CSS, falls back to text locator
    // ─────────────────────────────────────────────────────────────
    async function clickByTextOrAttr(page, cssSelector, textValue, timeout = 15000) {
        try {
            const loc = page.locator(cssSelector);
            await loc.waitFor({ state: 'visible', timeout: 5000 });
            await loc.click();
        } catch (_) {
            const loc = page.locator(`text=${textValue}`).first();
            await loc.waitFor({ state: 'visible', timeout });
            await loc.click();
        }
    }

    // ─────────────────────────────────────────────────────────────
    // Main test function
    // ─────────────────────────────────────────────────────────────
    export default async function () {
        const user = users[(__VU - 1) % users.length];
        console.log(`VU ${__VU} using ${user.email}`);

        const page = await browser.newPage();
        page.setDefaultTimeout(30000);

        // ✅ Log all failed HTTP responses for debugging
        page.on('response', response => {
            if (response.status() >= 400) {
                console.warn(`HTTP FAIL [${response.status()}]: ${response.url()}`);
            }
        });

        try {

            // ── 1. Homepage ──────────────────────────────────────────────
            await page.goto('https://qa.cipherschools.com/', {
                waitUntil: 'domcontentloaded',
                timeout: 60000,
            });
            await page.screenshot({ path: '01-homepage.png' });

            // ── 2. Accept cookies ────────────────────────────────────────
            await page.getByRole('button', { name: 'Accept All' }).click();

            // ── 3. Login ─────────────────────────────────────────────────
            await page.getByLabel('Signin').click();
            await page.screenshot({ path: '02-signin-clicked.png' });

            const emailInput = page.locator('input[type="email"]');
            await emailInput.waitFor({ state: 'visible', timeout: 15000 });
            await emailInput.click();
            await emailInput.fill(user.email);

            const passwordInput = page.locator('input[type="password"]');
            await passwordInput.waitFor({ state: 'visible' });
            await passwordInput.click();
            await passwordInput.fill(user.password);

            await page.screenshot({ path: '03-credentials-filled.png' });

            await page.getByRole('button', { name: 'Signin' }).click();
            await page.screenshot({ path: '04-logged-in.png' });
            console.log('Login complete');

            // ── 4. Batches ───────────────────────────────────────────────
            await page.getByRole('link', { name: 'Batches' }).click();
            await page.screenshot({ path: '05-batches.png' });
            await dismissTour(page);
            await page.screenshot({ path: '05b-tour-dismissed.png' });
            console.log('Batches page ready');

            // ✅ Check: batches page loaded
            check(page, {
                'batches page loaded': p => p.url().includes('batches'),
            });

            // Click first batch card
            await page.locator('#batches-tes6b207').getByRole('link').filter({ hasText: /^$/ }).click();
            await page.screenshot({ path: '06-batch-detail.png' });
            await dismissTour(page);
            console.log('Batch detail page ready');

            // ── 5. Syllabus ──────────────────────────────────────────────
            await page.getByRole('link', { name: 'Syllabus' }).click();
            await dismissTour(page);
            console.log('Syllabus page ready');
            await page.screenshot({ path: '07-syllabus.png' });

            // ✅ Check: syllabus page loaded
            check(page, {
                'syllabus page loaded': p => p.url().includes('syllabus'),
            });

            // ── 6. Lectures ──────────────────────────────────────────────
            await page.getByRole('link', { name: 'Lectures' }).click();
            await dismissTour(page);
            console.log('Lectures page ready');
            await page.getByText('Start Now').click();
            console.log('Started first lecture');
            await page.screenshot({ path: '08-lectures.png' });

            // ── 7. Practice ──────────────────────────────────────────────
            await page.getByRole('link', { name: 'Practice' }).click();
            await dismissTour(page);
            console.log('Practice page ready');
            await page.screenshot({ path: '09a-practice.png' });

            await page.getByRole('button', { name: 'Problems' }).click();
            await page.screenshot({ path: '09b-problems.png' });

            await page.getByRole('button', { name: 'Assignments' }).click();
            await page.screenshot({ path: '10-assignments.png' });

            // ── 8. Tests ─────────────────────────────────────────────────
            await page.getByRole('link', { name: 'Tests' }).click();
            await dismissTour(page);
            console.log('Tests page ready');
            await page.screenshot({ path: '11a-tests.png' });

            await page.getByRole('button', { name: 'Additional Tests' }).click();
            await page.screenshot({ path: '11b-additional-tests.png' });

            // ── 9. Resources ─────────────────────────────────────────────
            await page.getByRole('link', { name: 'Resources' }).click();
            await dismissTour(page);
            console.log('Resources page ready');
            await page.screenshot({ path: '12-resources.png' });

            // ── 10. Performance ──────────────────────────────────────────
            await page.getByRole('link', { name: 'Performance' }).click();
            await dismissTour(page);
            console.log('Performance page ready');
            await page.screenshot({ path: '13-performance.png' });

            // ── 11. Updates ──────────────────────────────────────────────
            await page.getByRole('link', { name: 'Updates' }).click();
            await dismissTour(page);
            console.log('Updates page ready');
            await page.screenshot({ path: '14-updates.png' });

            // ── 12. Support ──────────────────────────────────────────────
            await page.getByRole('link', { name: 'Support' }).click();
            await page.screenshot({ path: '15-support.png' });

            // ── 13. Return home ──────────────────────────────────────────
            await page.getByRole('link', { name: 'cipherschools-logo' }).click();
            await page.getByRole('link', { name: 'Home' }).click();
            await page.screenshot({ path: '16-home-final.png' });

            // ✅ Final checks
            check(page, {
                'returned to homepage': p => p.url().includes('cipherschools.com'),
            });

            console.log('All steps completed successfully');

        } catch (err) {
            console.error(`Test failed: ${err}`);
            await page.screenshot({ path: `error-state-vu${__VU}.png` });  
            throw err;
        } finally {
            await page.close();
        }
    }