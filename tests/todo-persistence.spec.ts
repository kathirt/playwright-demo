import { test, expect } from '@playwright/test';
import { TodoPage } from './fixtures';

test.describe('Todo Persistence (localStorage)', () => {
  let todoPage: TodoPage;

  test.beforeEach(async ({ page }) => {
    todoPage = new TodoPage(page);
    await todoPage.goto();
    await todoPage.clearStorage();
    await todoPage.page.reload();
    await todoPage.goto();
  });

  test('should persist todos after page reload', async () => {
    await todoPage.addMultipleTodos('Persistent 1', 'Persistent 2');
    await todoPage.expectVisibleTodos(2);

    // Reload page
    await todoPage.page.reload();
    await expect(todoPage.title).toBeVisible();

    await todoPage.expectVisibleTodos(2);
    await todoPage.expectTodoCount(2);
  });

  test('should persist completed state after reload', async () => {
    await todoPage.addTodo('Will be completed');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[0]);
    await todoPage.expectTodoCompleted(ids[0]);

    // Reload
    await todoPage.page.reload();
    await expect(todoPage.title).toBeVisible();

    const idsAfter = await todoPage.getVisibleTodoIds();
    await todoPage.expectTodoCompleted(idsAfter[0]);
    await todoPage.expectTodoCount(0);
  });

  test('should persist deletion after reload', async () => {
    await todoPage.addMultipleTodos('Keep', 'Remove');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.deleteTodo(ids[1]);
    await todoPage.expectVisibleTodos(1);

    await todoPage.page.reload();
    await expect(todoPage.title).toBeVisible();

    await todoPage.expectVisibleTodos(1);
    await todoPage.expectTodoCount(1);
  });

  test('should start fresh after clearing storage', async () => {
    await todoPage.addMultipleTodos('Temp 1', 'Temp 2');
    await todoPage.clearStorage();

    await todoPage.page.reload();
    await expect(todoPage.title).toBeVisible();

    await todoPage.expectEmptyState();
    await todoPage.expectTodoCount(0);
  });

  test('should persist across navigation away and back', async ({ page }) => {
    await todoPage.addTodo('Navigate test');

    // Navigate away (blank page)
    await page.goto('about:blank');
    // Navigate back
    await todoPage.goto();

    await todoPage.expectVisibleTodos(1);
    await todoPage.expectTodoCount(1);
  });
});
