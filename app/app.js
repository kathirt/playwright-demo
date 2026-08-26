// ── State ────────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'playwright-demo-todos';

let todos = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
let currentFilter = 'all';

// ── DOM refs ────────────────────────────────────────────────────────────────
const form = document.querySelector('[data-testid="todo-form"]');
const input = document.querySelector('[data-testid="todo-input"]');
const list = document.querySelector('[data-testid="todo-list"]');
const countEl = document.querySelector('[data-testid="todo-count"]');
const clearBtn = document.querySelector('[data-testid="clear-completed"]');
const filterBtns = document.querySelectorAll('.filter-btn');

// ── Helpers ─────────────────────────────────────────────────────────────────
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

function getFiltered() {
  if (currentFilter === 'active') return todos.filter((t) => !t.completed);
  if (currentFilter === 'completed') return todos.filter((t) => t.completed);
  return todos;
}

function updateCount() {
  const left = todos.filter((t) => !t.completed).length;
  countEl.textContent = `${left} item${left !== 1 ? 's' : ''} left`;
}

// ── Render ───────────────────────────────────────────────────────────────────
function render() {
  const filtered = getFiltered();
  list.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.setAttribute('data-testid', 'empty-state');
    empty.textContent =
      currentFilter === 'all'
        ? 'No todos yet — add one above!'
        : `No ${currentFilter} todos.`;
    list.appendChild(empty);
  } else {
    filtered.forEach((todo) => {
      const li = document.createElement('li');
      li.className = `todo-item${todo.completed ? ' completed' : ''}`;
      li.setAttribute('data-testid', `todo-item-${todo.id}`);

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = todo.completed;
      cb.setAttribute('data-testid', `todo-checkbox-${todo.id}`);
      cb.setAttribute('aria-label', `Mark "${todo.text}" as complete`);
      cb.addEventListener('change', () => toggleTodo(todo.id));

      const span = document.createElement('span');
      span.className = 'todo-text';
      span.setAttribute('data-testid', `todo-text-${todo.id}`);
      span.textContent = todo.text;

      const del = document.createElement('button');
      del.className = 'delete-btn';
      del.setAttribute('data-testid', `todo-delete-${todo.id}`);
      del.setAttribute('aria-label', `Delete "${todo.text}"`);
      del.textContent = '✕';
      del.title = 'Delete';
      del.addEventListener('click', () => deleteTodo(todo.id));

      li.append(cb, span, del);
      list.appendChild(li);
    });
  }

  updateCount();
}

// ── Actions ─────────────────────────────────────────────────────────────────
function addTodo(text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  const todo = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text: trimmed,
    completed: false,
  };
  todos.push(todo);
  save();
  render();
}

function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (todo) {
    todo.completed = !todo.completed;
    save();
    render();
  }
}

function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  save();
  render();
}

function clearCompleted() {
  todos = todos.filter((t) => !t.completed);
  save();
  render();
}

function setFilter(filter) {
  currentFilter = filter;
  filterBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  render();
}

// ── Events ──────────────────────────────────────────────────────────────────
form.addEventListener('submit', (e) => {
  e.preventDefault();
  addTodo(input.value);
  input.value = '';
  input.focus();
});

clearBtn.addEventListener('click', clearCompleted);

filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});

// ── Init ────────────────────────────────────────────────────────────────────
render();
