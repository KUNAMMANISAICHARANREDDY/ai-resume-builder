/**
 * Auth page: tab switching, register, login.
 * Stores JWT and user profile in localStorage, redirects to dashboard.
 */

const API = '/api/auth';

function showMsg(el, text, type) {
  if (!el) return;
  el.textContent = text || '';
  el.className = 'msg show ' + (type || '');
  if (!text) el.classList.remove('show');
}

function setLoading(on) {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.toggle('show', !!on);
  el.setAttribute('aria-hidden', on ? 'false' : 'true');
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.getAttribute('data-tab');
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.getElementById('panel-login').classList.toggle('active', tab === 'login');
    document.getElementById('panel-register').classList.toggle('active', tab === 'register');
    showMsg(document.getElementById('auth-msg'), '', '');
  });
});

document.getElementById('form-login')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) {
    showMsg(msg, 'Please enter email and password.', 'error');
    return;
  }
  try {
    setLoading(true);
    const res = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      showMsg(msg, data.message || 'Login failed.', 'error');
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showMsg(msg, 'Welcome back! Redirecting…', 'success');
    setTimeout(() => {
      window.location.href = 'dashboard.html';
    }, 400);
  } catch (err) {
    console.error(err);
    showMsg(msg, 'Network error. Is the server running?', 'error');
  } finally {
    setLoading(false);
  }
});

document.getElementById('form-register')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  if (!name || !email || !password) {
    showMsg(msg, 'Please fill all fields.', 'error');
    return;
  }
  if (password.length < 6) {
    showMsg(msg, 'Password must be at least 6 characters.', 'error');
    return;
  }
  try {
    setLoading(true);
    const res = await fetch(`${API}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      showMsg(msg, data.message || 'Registration failed.', 'error');
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showMsg(msg, 'Account created! Redirecting…', 'success');
    setTimeout(() => {
      window.location.href = 'dashboard.html';
    }, 400);
  } catch (err) {
    console.error(err);
    showMsg(msg, 'Network error. Is the server running?', 'error');
  } finally {
    setLoading(false);
  }
});
