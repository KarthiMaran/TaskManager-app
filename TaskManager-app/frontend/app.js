const API_URL = '';

let allTasks     = [];
let editingId    = null;
let activeFilter = 'all';

const taskList    = document.getElementById('task-list');
const emptyState  = document.getElementById('empty-state');
const loadingState = document.getElementById('loading-state');
const errorBanner = document.getElementById('error-banner');
const errorText   = document.getElementById('error-text');
const modalOverlay = document.getElementById('modal-overlay');
const taskForm    = document.getElementById('task-form');
const modalTitle  = document.getElementById('modal-title');
const submitBtn   = document.getElementById('submit-btn');
const titleInput  = document.getElementById('task-title');
const descInput   = document.getElementById('task-description');
const statusInput = document.getElementById('task-status');
const statusGroup = document.getElementById('status-group');
const pageTitle   = document.querySelector('.page-title');

const STATUS_LABEL = { pending: 'Pending', 'in-progress': 'In Progress', done: 'Done' };
const STATUS_NEXT  = { pending: 'in-progress', 'in-progress': 'done', done: 'pending' };

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function loadTasks() {
  showLoading(true);
  try {
    allTasks = await apiFetch('/api/tasks');
    setApiStatus(true);
    renderTasks();
  } catch (e) {
    setApiStatus(false);
    showError('Cannot reach backend. Is it running on port 5000?');
  } finally {
    showLoading(false);
  }
}

async function createTask(title, description) {
  const task = await apiFetch('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title, description }),
  });
  allTasks.unshift(task);
  renderTasks();
}

async function updateTask(id, fields) {
  const updated = await apiFetch(`/api/tasks/${id}`, {
    method: 'PUT',
    body: JSON.stringify(fields),
  });
  allTasks = allTasks.map(t => t._id === id ? updated : t);
  renderTasks();
}

async function deleteTask(id) {
  await apiFetch(`/api/tasks/${id}`, { method: 'DELETE' });
  allTasks = allTasks.filter(t => t._id !== id);
  renderTasks();
}

function renderTasks() {
  updateCounts();
  const filtered = activeFilter === 'all'
    ? allTasks
    : allTasks.filter(t => t.status === activeFilter);

  Array.from(taskList.querySelectorAll('.task-card')).forEach(el => el.remove());

  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  filtered.forEach(task => {
    const card = document.createElement('div');
    card.className = `task-card${task.status === 'done' ? ' is-done' : ''}`;
    card.dataset.id = task._id;
    card.innerHTML = `
      <div class="task-info">
        <div class="task-title">${escHtml(task.title)}</div>
        ${task.description ? `<div class="task-desc">${escHtml(task.description)}</div>` : ''}
      </div>
      <span class="status-badge badge-${task.status}" title="Click to advance status">
        ${STATUS_LABEL[task.status]}
      </span>
      <div class="task-actions">
        <button class="btn-icon btn-edit" title="Edit">✎</button>
        <button class="btn-icon btn-delete" title="Delete">✕</button>
      </div>
    `;

    card.querySelector('.status-badge').addEventListener('click', async () => {
      try { await updateTask(task._id, { status: STATUS_NEXT[task.status] }); }
      catch (e) { showError('Failed to update status.'); }
    });

    card.querySelector('.btn-edit').addEventListener('click', () => openEditModal(task));

    card.querySelector('.btn-delete').addEventListener('click', async () => {
      try { await deleteTask(task._id); }
      catch (e) { showError('Failed to delete task.'); }
    });

    taskList.appendChild(card);
  });
}

function updateCounts() {
  const counts = { all: allTasks.length, pending: 0, 'in-progress': 0, done: 0 };
  allTasks.forEach(t => { if (counts[t.status] !== undefined) counts[t.status]++; });
  document.getElementById('count-all').textContent         = counts.all;
  document.getElementById('count-pending').textContent     = counts.pending;
  document.getElementById('count-in-progress').textContent = counts['in-progress'];
  document.getElementById('count-done').textContent        = counts.done;
}

function openCreateModal() {
  editingId = null;
  modalTitle.textContent = 'New Task';
  submitBtn.textContent  = 'Create Task';
  taskForm.reset();
  statusGroup.classList.add('hidden');
  modalOverlay.classList.remove('hidden');
  titleInput.focus();
}

function openEditModal(task) {
  editingId = task._id;
  modalTitle.textContent = 'Edit Task';
  submitBtn.textContent  = 'Save Changes';
  titleInput.value       = task.title;
  descInput.value        = task.description || '';
  statusInput.value      = task.status;
  statusGroup.classList.remove('hidden');
  modalOverlay.classList.remove('hidden');
  titleInput.focus();
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  taskForm.reset();
  editingId = null;
}

taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title       = titleInput.value.trim();
  const description = descInput.value.trim();
  const status      = statusInput.value;
  if (!title) return;

  submitBtn.disabled    = true;
  submitBtn.textContent = 'Saving...';
  try {
    if (editingId) {
      await updateTask(editingId, { title, description, status });
    } else {
      await createTask(title, description);
    }
    closeModal();
  } catch (e) {
    showError('Failed to save task. Is the backend running?');
  } finally {
    submitBtn.disabled    = false;
    submitBtn.textContent = editingId ? 'Save Changes' : 'Create Task';
  }
});

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const labels = { all: 'All Tasks', pending: 'Pending', 'in-progress': 'In Progress', done: 'Done' };
    pageTitle.textContent = labels[activeFilter];
    renderTasks();
  });
});

document.getElementById('open-modal-btn').addEventListener('click', openCreateModal);
document.getElementById('close-modal-btn').addEventListener('click', closeModal);
document.getElementById('cancel-btn').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function showLoading(show) { loadingState.style.display = show ? 'flex' : 'none'; }
function showError(msg) {
  errorText.textContent = msg;
  errorBanner.classList.remove('hidden');
  setTimeout(() => errorBanner.classList.add('hidden'), 5000);
}
function setApiStatus(connected) {
  const el = document.getElementById('api-status');
  el.className = `api-status ${connected ? 'connected' : 'error'}`;
  el.querySelector('.status-text').textContent = connected ? 'API connected' : 'API offline';
}
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

loadTasks();