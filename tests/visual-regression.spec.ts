import { test, expect } from '@playwright/test';
import { TodoPage } from './fixtures';

test.describe('Visual Regression', () => {
  let todoPage: TodoPage;

  test.beforeEach(async ({ page }) => {
    todoPage = new TodoPage(page);
    await todoPage.goto();
    await todoPage.clearStorage();
    await todoPage.page.reload();
    await todoPage.goto();
  });

  test('empty state screenshot', async ({ page }) => {
    await expect(page).toHaveScreenshot('todo-empty.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });

  test('with todos screenshot', async ({ page }) => {
    await todoPage.addMultipleTodos(
      'Design wireframes',
      'Implement API',
      'Write tests',
    );

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]); // mark "Implement API" as done

    await expect(page).toHaveScreenshot('todo-with-items.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });

  test('active filter screenshot', async ({ page }) => {
    await todoPage.addMultipleTodos('Active task', 'Done task');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]);
    await todoPage.filterByActive();

    await expect(page).toHaveScreenshot('todo-filter-active.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });

  test('mobile viewport screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await todoPage.addMultipleTodos('Mobile task 1', 'Mobile task 2');

    await expect(page).toHaveScreenshot('todo-mobile.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.02,
    });
  });
});
