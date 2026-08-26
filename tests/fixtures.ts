import { type Page, type Locator, expect } from '@playwright/test';

/**
 * Page Object Model for the Todo App.
 * Encapsulates selectors and common actions for clean, reusable tests.
 */
export class TodoPage {
  readonly page: Page;

  // ── Selectors ──────────────────────────────────────────────────────────
  readonly title: Locator;
  readonly input: Locator;
  readonly addButton: Locator;
  readonly todoList: Locator;
  readonly todoCount: Locator;
  readonly clearCompletedButton: Locator;
  readonly emptyState: Locator;

  // Filter buttons
  readonly filterAll: Locator;
  readonly filterActive: Locator;
  readonly filterCompleted: Locator;

  constructor(page: Page) {
    this.page = page;
    this.title = page.getByTestId('app-title');
    this.input = page.getByTestId('todo-input');
    this.addButton = page.getByTestId('add-button');
    this.todoList = page.getByTestId('todo-list');
    this.todoCount = page.getByTestId('todo-count');
    this.clearCompletedButton = page.getByTestId('clear-completed');
    this.emptyState = page.getByTestId('empty-state');
    this.filterAll = page.getByTestId('filter-all');
    this.filterActive = page.getByTestId('filter-active');
    this.filterCompleted = page.getByTestId('filter-completed');
  }

  // ── Navigation ─────────────────────────────────────────────────────────
  async goto() {
    await this.page.goto('/');
    await expect(this.title).toBeVisible();
  }

  // ── Actions ────────────────────────────────────────────────────────────
  async addTodo(text: string) {
    await this.input.fill(text);
    await this.addButton.click();
  }

  async addMultipleTodos(...texts: string[]) {
    for (const text of texts) {
      await this.addTodo(text);
    }
  }

  async toggleTodo(id: string) {
    await this.page.getByTestId(`todo-checkbox-${id}`).click();
  }

  async deleteTodo(id: string) {
    const item = this.page.getByTestId(`todo-item-${id}`);
    await item.hover(); // delete button may only appear on hover
    await this.page.getByTestId(`todo-delete-${id}`).click();
  }

  async clearCompleted() {
    await this.clearCompletedButton.click();
  }

  async filterByAll() {
    await this.filterAll.click();
  }

  async filterByActive() {
    await this.filterActive.click();
  }

  async filterByCompleted() {
    await this.filterCompleted.click();
  }

  // ── Assertions ─────────────────────────────────────────────────────────
  async expectTodoCount(count: number) {
    const label = count === 1 ? '1 item left' : `${count} items left`;
    await expect(this.todoCount).toHaveText(label);
  }

  async expectVisibleTodos(count: number) {
    const items = this.todoList.locator('.todo-item');
    await expect(items).toHaveCount(count);
  }

  async expectTodoText(id: string, text: string) {
    await expect(this.page.getByTestId(`todo-text-${id}`)).toHaveText(text);
  }

  async expectTodoCompleted(id: string) {
    const item = this.page.getByTestId(`todo-item-${id}`);
    await expect(item).toHaveClass(/completed/);
  }

  async expectTodoActive(id: string) {
    const item = this.page.getByTestId(`todo-item-${id}`);
    await expect(item).not.toHaveClass(/completed/);
  }

  async expectEmptyState() {
    await expect(this.emptyState).toBeVisible();
  }

  async expectNoEmptyState() {
    await expect(this.emptyState).not.toBeVisible();
  }

  // ── Helpers ────────────────────────────────────────────────────────────

  /** Get all visible todo item testids for dynamic ID lookup */
  async getVisibleTodoIds(): Promise<string[]> {
    const items = this.todoList.locator('.todo-item');
    const count = await items.count();
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const testId = await items.nth(i).getAttribute('data-testid');
      if (testId) {
        ids.push(testId.replace('todo-item-', ''));
      }
    }
    return ids;
  }

  /** Clear localStorage to reset app state */
  async clearStorage() {
    await this.page.localStorage.clear();
  }

  /**
   * Navigate to a clean app with no persisted todos.
   * Uses the WebStorage API so storage can be cleared before the first render.
   */
  async reset() {
    await this.page.goto('/');
    await this.page.localStorage.clear();
    await this.page.reload();
    await expect(this.title).toBeVisible();
  }
}
