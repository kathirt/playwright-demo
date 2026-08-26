import { test, expect } from '@playwright/test';
import { TodoPage } from './fixtures';

test.describe('Todo CRUD Operations', { tag: ['@crud'] }, () => {
  let todoPage: TodoPage;

  test.beforeEach(async ({ page }) => {
    todoPage = new TodoPage(page);
    await todoPage.reset();
  });

  test('should display app title', { tag: '@smoke' }, async () => {
    await expect(todoPage.title).toContainText('Todo App');
  });

  test('should show empty state initially', async () => {
    await todoPage.expectEmptyState();
    await todoPage.expectTodoCount(0);
  });

  test('should add a new todo', { tag: '@smoke' }, async () => {
    await todoPage.addTodo('Buy groceries');

    const ids = await todoPage.getVisibleTodoIds();
    expect(ids).toHaveLength(1);
    await todoPage.expectTodoText(ids[0], 'Buy groceries');
    await todoPage.expectTodoCount(1);
    await todoPage.expectNoEmptyState();
  });

  test('should add multiple todos', async () => {
    await todoPage.addMultipleTodos('Task 1', 'Task 2', 'Task 3');

    await todoPage.expectVisibleTodos(3);
    await todoPage.expectTodoCount(3);
  });

  test('should clear input after adding', async () => {
    await todoPage.addTodo('Write tests');
    await expect(todoPage.input).toHaveValue('');
  });

  test('should not add empty todo', async () => {
    await todoPage.input.fill('   ');
    await todoPage.addButton.click();
    await todoPage.expectEmptyState();
    await todoPage.expectTodoCount(0);
  });

  test('should mark todo as completed', { tag: '@smoke' }, async () => {
    await todoPage.addTodo('Complete this task');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[0]);

    await todoPage.expectTodoCompleted(ids[0]);
    await todoPage.expectTodoCount(0);
  });

  test('should unmark completed todo', async () => {
    await todoPage.addTodo('Toggle me');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[0]); // complete
    await todoPage.toggleTodo(ids[0]); // uncomplete

    await todoPage.expectTodoActive(ids[0]);
    await todoPage.expectTodoCount(1);
  });

  test('should delete a todo', { tag: '@smoke' }, async () => {
    await todoPage.addMultipleTodos('Keep', 'Delete me');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.deleteTodo(ids[1]);

    await todoPage.expectVisibleTodos(1);
    await todoPage.expectTodoCount(1);
  });

  test('should clear all completed todos', async () => {
    await todoPage.addMultipleTodos('Active task', 'Done task 1', 'Done task 2');

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]);
    await todoPage.toggleTodo(ids[2]);

    await todoPage.clearCompleted();

    await todoPage.expectVisibleTodos(1);
    await todoPage.expectTodoCount(1);
  });

  test('should update count when toggling', async () => {
    await todoPage.addMultipleTodos('A', 'B', 'C');
    await todoPage.expectTodoCount(3);

    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[0]);
    await todoPage.expectTodoCount(2);

    await todoPage.toggleTodo(ids[1]);
    await todoPage.expectTodoCount(1);
  });
});
