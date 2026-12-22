import { expect, test, type Page } from '@playwright/test';

/** The Challenge is the last tab of this lab. These tests are about the tab and its links, not about the game. */

const tab = (page: Page) => page.getByRole('tab', { name: 'Challenge', exact: true });
const heading = (page: Page) => page.locator('#challenge h2').first();

test('the tab puts #challenge in the address, and another tab takes it out', async ({ page }) => {
  await page.goto('.');
  await tab(page).click();
  await expect(page).toHaveURL(/#challenge$/);
  await expect(page.locator('#panel-challenge')).toBeVisible();
  await expect(page.locator('main > .panel:visible')).toHaveCount(1);
  await page.getByRole('tab', { name: /Why HB\+ stops it/ }).click();
  await expect(page).toHaveURL(/\/crypto-lab-noisy-parity\/$/);
  await expect(page.locator('#panel-challenge')).toBeHidden();
});

test('the arrow keys, Home and End reach the tab', async ({ page }) => {
  await page.goto('.');
  await page.getByRole('tab', { name: /One round/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page)).toBeFocused();
  await expect(tab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#challenge$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /One round/ })).toBeFocused();
  await expect(page).not.toHaveURL(/#/);
  await page.keyboard.press('End');
  await expect(tab(page)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('#panel-byhand')).toBeVisible();
});

test('a program survives a change of tab', async ({ page }) => {
  await page.goto('./#challenge');
  await page.locator('#student-code').fill('def recover(oracle) -> bytes:\n    return bytes(8)  # my own program\n');
  // The first visit to tab 1 draws it now, because the page opened with the Challenge.
  await page.getByRole('tab', { name: /One round/ }).click();
  await page.getByRole('button', { name: 'Row 3' }).click();
  await tab(page).click();
  await expect(page.locator('#student-code')).toHaveValue(/my own program/);
});

test('the quick reference and the help say what recover() returns and what it can call', async ({ page }) => {
  await page.goto('./#challenge');
  await expect(page.locator('#student-python-reference')).toContainText(
    'recover(oracle) returns bytes: x (8 bytes) in the first exercise, and x and then y (16 bytes together) in the second.',
  );
  await expect(page.locator('#student-python-reference')).not.toContainText('serialized bytes');
  // The help above the editor starts a new line for each oracle call.
  await page.locator('#student-exercise').selectOption('hb-plus-man-in-the-middle');
  const help = (await page.locator('#student-code-help').innerText()).split('\n');
  for (const call of ['oracle.tamper(delta, times)', 'oracle.false_tag(b, x)', 'oracle.ask_tag(challenge, times)']) {
    expect(help.filter((line) => line.startsWith(call)), call).toHaveLength(1);
  }
});

for (const [name, width] of [['desktop', 1280], ['phone', 380]] as const) {
  test(`every link to the Challenge shows its title (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./#challenge');
    await expect(heading(page)).toBeInViewport();
    await page.locator('#student-share').click();
    const share = new URL(await page.locator('#student-share-link').inputValue()).hash;
    expect(share).toMatch(/^#share=/);
    for (const link of ['#attack-challenge', '#student-adversary', share]) {
      const other = await page.context().newPage();
      await other.setViewportSize({ width, height: 800 });
      await other.goto(`./${link}`);
      await expect(tab(other)).toHaveAttribute('aria-selected', 'true');
      await expect(heading(other), link.slice(0, 20)).toBeInViewport();
      // The sticky bar at the top of the site must not cover the title.
      await expect.poll(async () => {
        const bar = await other.locator('.cl-topbar').boundingBox();
        const title = await heading(other).boundingBox();
        return title!.y >= bar!.y + bar!.height;
      }, { message: link.slice(0, 20) }).toBe(true);
      await other.close();
    }
  });
}
