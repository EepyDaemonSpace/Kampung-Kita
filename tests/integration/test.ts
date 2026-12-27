/** Playwright's `test`, with a kampung already named so the naming screen does not stand in every test's way. */
import { test as base } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

export const test = base.extend<object, { named: void }>({
  named: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await context.addInitScript(() => localStorage.setItem('kampung-kita-name', 'Desa Uji'));
        return context;
      };
      await use();
      browser.newContext = newContext;
    },
    { scope: 'worker', auto: true },
  ],
});
