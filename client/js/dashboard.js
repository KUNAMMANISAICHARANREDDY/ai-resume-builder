/**
 * Dashboard: list saved resumes, view / edit / delete, logout.
 */

const API = '/api/resume';

function getToken() {
  return localStorage.getItem('token');
}

function setLoading(on) {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.toggle('show', !!on);
}

function showMsg(text, type) {
  const el = document.getElementById('dash-msg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'msg show ' + (type || '');
  if (!text) el.classList.remove('show');
}

function authHeaders() {
  const t = getToken();
  return {
    'Content-Type': 'application/json',
    Authorization: t ? `Bearer ${t}` : '',
  };
}

function scoreBadgeClass(score) {
  if (score >= 71) return 'badge-score-high';
  if (score >= 41) return 'badge-score-mid';
  return 'badge-score-low';
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '';
  }
}

async function loadResumes() {
  const listEl = document.getElementById('resume-list');
  if (!getToken()) {
    window.location.href = 'index.html';
    return;
  }

  const userRaw = localStorage.getItem('user');
  try {
    const u = userRaw ? JSON.parse(userRaw) : {};
    document.getElementById('welcome-name').textContent = u.name || 'there';
  } catch {
    document.getElementById('welcome-name').textContent = 'there';
  }

  try {
    setLoading(true);
    const res = await fetch(API, { headers: authHeaders() });
    const data = await res.json();
    if (res.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = 'index.html';
      return;
    }
    if (!data.success) {
      showMsg(data.message || 'Could not load resumes.', 'error');
      return;
    }
    listEl.innerHTML = '';
    if (!data.resumes || data.resumes.length === 0) {
      listEl.innerHTML =
        '<p class="card" style="grid-column:1/-1">No saved resumes yet. Use the builder to create or analyze one.</p>';
      return;
    }
    data.resumes.forEach((r) => {
      const card = document.createElement('article');
      card.className = 'card resume-card';
      const sc = typeof r.atsScore === 'number' ? r.atsScore : 0;
      card.innerHTML = `
        <h3>${escapeHtml(r.title || 'Untitled')}</h3>
        <div class="resume-meta">${formatDate(r.createdAt)}</div>
        <div><span class="badge ${scoreBadgeClass(sc)}">ATS ${sc}</span></div>
        <div class="card-actions">
          <button type="button" class="btn btn-primary btn-sm" data-view="${r._id}">View</button>
          <button type="button" class="btn btn-secondary btn-sm" data-edit="${r._id}">Edit in builder</button>
          <button type="button" class="btn btn-danger btn-sm" data-del="${r._id}">Delete</button>
        </div>
      `;
      listEl.appendChild(card);
    });

    listEl.querySelectorAll('[data-view]').forEach((btn) =>
      btn.addEventListener('click', () => openResume(btn.getAttribute('data-view')))
    );
    listEl.querySelectorAll('[data-edit]').forEach((btn) =>
      btn.addEventListener('click', () => {
        sessionStorage.setItem('editResumeId', btn.getAttribute('data-edit'));
        window.location.href = 'builder.html';
      })
    );
    listEl.querySelectorAll('[data-del]').forEach((btn) =>
      btn.addEventListener('click', () => deleteResume(btn.getAttribute('data-del')))
    );
  } catch (e) {
    console.error(e);
    showMsg('Network error loading resumes.', 'error');
  } finally {
    setLoading(false);
  }
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

async function openResume(id) {
  try {
    setLoading(true);
    const res = await fetch(`${API}/${id}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok || !data.success || !data.resume) {
      showMsg(data.message || 'Could not open resume.', 'error');
      return;
    }
    sessionStorage.setItem(
      'lastResult',
      JSON.stringify({
        atsScore: data.resume.atsScore,
        missingKeywords: data.resume.missingKeywords || [],
        suggestions: data.resume.suggestions || [],
        optimizedResume: data.resume.atsResume || data.resume.originalResume || '',
        jobDescription: data.resume.jobDescription || '',
        title: data.resume.title,
        structuredResume: data.resume.structuredResume,
        originalResumeText: data.resume.originalResume || '',
      })
    );
    window.location.href = 'result.html';
  } catch (e) {
    console.error(e);
    showMsg('Network error.', 'error');
  } finally {
    setLoading(false);
  }
}

async function deleteResume(id) {
  if (!confirm('Delete this resume permanently?')) return;
  try {
    setLoading(true);
    const res = await fetch(`${API}/${id}`, { method: 'DELETE', headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      showMsg(data.message || 'Delete failed.', 'error');
      return;
    }
    await loadResumes();
  } catch (e) {
    console.error(e);
    showMsg('Network error.', 'error');
  } finally {
    setLoading(false);
  }
}

document.getElementById('btn-logout')?.addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'index.html';
});

document.addEventListener('DOMContentLoaded', loadResumes);
