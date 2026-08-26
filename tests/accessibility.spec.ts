import { test, expect } from '@playwright/test';
import { TodoPage } from './fixtures';

/**
 * Accessibility coverage using Playwright's ARIA snapshot support.
 *
 * `page.accessibility` was removed in Playwright 1.57 — aria snapshots
 * and the accessible-name assertions below are the supported replacement.
 */
test.describe('Accessibility', { tag: ['@a11y'] }, () => {
  let todoPage: TodoPage;

  test.beforeEach(async ({ page }) => {
    todoPage = new TodoPage(page);
    await todoPage.reset();
  });

  test('empty page matches the expected accessibility tree', async ({ page }) => {
    await expect(page).toMatchAriaSnapshot(`
      - banner:
        - heading "📝 Todo App" [level=1]
        - paragraph: Azure App Testing & Playwright Demo
      - textbox "New todo":
        - /placeholder: What needs to be done?
      - button "Add"
      - navigation "Todo filters":
        - button "All"
        - button "Active"
        - button "Completed"
      - list "Todo list":
        - listitem: No todos yet — add one above!
      - contentinfo:
        - text: 0 items left
        - button "Clear Completed"
    `);
  });

  test('todo items expose accessible names', async ({ page }) => {
    await todoPage.addTodo('Book flights');

    await expect(page.getByRole('checkbox')).toHaveAccessibleName(
      'Mark "Book flights" as complete',
    );
    await expect(page.getByRole('button', { name: 'Delete "Book flights"' })).toBeVisible();
  });

  test('controls expose the correct roles', async () => {
    await expect(todoPage.input).toHaveRole('textbox');
    await expect(todoPage.addButton).toHaveRole('button');
    await expect(todoPage.todoList).toHaveRole('list');
    await expect(todoPage.title).toHaveRole('heading');
  });

  test('filters are reachable and operable by keyboard', async ({ page }) => {
    await todoPage.addMultipleTodos('Active task', 'Done task');
    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]);

    await todoPage.filterActive.focus();
    await expect(todoPage.filterActive).toBeFocused();
    await page.keyboard.press('Enter');

    await todoPage.expectVisibleTodos(1);
  });

  test('populated list matches the expected accessibility tree', async ({ page }) => {
    await todoPage.addMultipleTodos('Write docs', 'Ship release');

    await expect(page.getByRole('list', { name: 'Todo list' })).toMatchAriaSnapshot(`
      - list "Todo list":
        - listitem:
          - checkbox "Mark \\"Write docs\\" as complete"
          - text: Write docs
          - button "Delete \\"Write docs\\""
        - listitem:
          - checkbox "Mark \\"Ship release\\" as complete"
          - text: Ship release
          - button "Delete \\"Ship release\\""
    `);
  });
});
