import { test, expect } from '@playwright/test';
import { TodoPage } from './fixtures';

test.describe('Todo Filters', () => {
  let todoPage: TodoPage;

  test.beforeEach(async ({ page }) => {
    todoPage = new TodoPage(page);
    await todoPage.goto();
    await todoPage.clearStorage();
    await todoPage.page.reload();
    await todoPage.goto();

    // Seed data: 3 todos, 1 completed
    await todoPage.addMultipleTodos('Active 1', 'Completed 1', 'Active 2');
    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]); // mark "Completed 1" as done
  });

  test('should show all todos by default', async () => {
    await todoPage.expectVisibleTodos(3);
  });

  test('All filter shows all todos', async () => {
    await todoPage.filterByAll();
    await todoPage.expectVisibleTodos(3);
    await expect(todoPage.filterAll).toHaveClass(/active/);
  });

  test('Active filter shows only incomplete todos', async () => {
    await todoPage.filterByActive();
    await todoPage.expectVisibleTodos(2);
    await expect(todoPage.filterActive).toHaveClass(/active/);
  });

  test('Completed filter shows only completed todos', async () => {
    await todoPage.filterByCompleted();
    await todoPage.expectVisibleTodos(1);
    await expect(todoPage.filterCompleted).toHaveClass(/active/);
  });

  test('should switch between filters', async () => {
    await todoPage.filterByActive();
    await todoPage.expectVisibleTodos(2);

    await todoPage.filterByCompleted();
    await todoPage.expectVisibleTodos(1);

    await todoPage.filterByAll();
    await todoPage.expectVisibleTodos(3);
  });

  test('Completed filter shows empty state after clearing', async () => {
    await todoPage.clearCompleted();
    await todoPage.filterByCompleted();
    await todoPage.expectEmptyState();
  });

  test('count always reflects active items regardless of filter', async () => {
    await todoPage.expectTodoCount(2);

    await todoPage.filterByCompleted();
    await todoPage.expectTodoCount(2); // still 2 active

    await todoPage.filterByActive();
    await todoPage.expectTodoCount(2);
  });
});
