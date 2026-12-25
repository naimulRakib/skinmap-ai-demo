import { test, expect, type Page } from '@playwright/test';

const openDirector = async (page: Page) => {
  await page.keyboard.press('d');
  await expect(page.locator('#demo-reset')).toBeVisible();
};

test.describe('SkinMap AI Demo Story', () => {
  test('Complete user loop - onboarding to decision', async ({ page }) => {
    // 1. Onboarding loads persona A and goes straight to home
    await page.goto('/');
    await page.waitForURL(/\/bn\//);
    await page.goto('/bn/onboarding');
    await page.getByRole('button', { name: 'শুরু করুন' }).click();
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByRole('heading', { name: 'সকালের রুটিন' })).toBeVisible();

    // 2. Routine tab, and back home
    await page.locator('#tab-routine').click();
    await expect(page).toHaveURL(/\/routine/);
    await expect(page.getByRole('heading', { name: 'আজকের রুটিন' })).toBeVisible();
    await page.locator('#tab-home').click();

    // 3. Check-in from the home button leads to the decision
    await page.getByRole('link', { name: 'আজকের চেক-ইন দিন' }).click();
    await expect(page).toHaveURL(/\/checkin/);
    await page.getByRole('button', { name: 'সংরক্ষণ করুন' }).click();
    await expect(page).toHaveURL(/\/decision/);
    await expect(page.getByRole('heading', { name: 'কেন এই সিদ্ধান্ত?' })).toBeVisible();

    // 4. Demo Director: time travel reloads the page
    await openDirector(page);
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: '+5' }).click()]);
    await expect(page.getByRole('heading', { name: 'কেন এই সিদ্ধান্ত?' })).toBeVisible();

    // 5. Demo Director: persona C must end in a warning that offers a specialist
    await openDirector(page);
    await Promise.all([page.waitForEvent('load'), page.locator('#demo-persona-persona-c').click()]);
    await page.goto('/bn/decision');
    await expect(
      page.getByText('পর্যালোচনা করুন: নতুন পণ্য বন্ধ করুন, বিশেষজ্ঞ দেখান').or(page.getByText('জরুরি পরামর্শ নিন')),
    ).toBeVisible();

    // 6. Expert handoff
    await page.goto('/bn/expert');
    await expect(page.getByRole('heading', { name: 'ডাক্তারের পরামর্শ', level: 1 })).toBeVisible();

    // 7. Reset returns to onboarding
    await openDirector(page);
    await page.locator('#demo-reset').click();
    await expect(page).toHaveURL(/\/onboarding/);
  });
});
