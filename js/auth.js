/* Quản lý đăng nhập / đăng ký tài khoản (kết nối Node.js + SQLite backend, có fallback local khi mở tĩnh). */
window.Auth = (function () {
  'use strict';

  const API = (window.API_BASE || '').replace(/\/$/, '');
  const S = { mode: 'detecting', ready: false, user: null, googleEnabled: false };
  const subs = new Set();
  const emit = () => subs.forEach((f) => { try { f(S.user); } catch (e) { console.error(e); } });

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('nghidau:auth:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('nghidau:auth:' + k, JSON.stringify(v)); } catch {} },
  };

  async function apiFetch(path, opts) {
    const res = await fetch(API + path, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    }, opts || {}));
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Lỗi máy chủ (${res.status}).`);
    return json;
  }

  let initP = null;
  function init() {
    if (initP) return initP;
    initP = (async () => {
      try {
        const res = await fetch(API + '/api/health', { credentials: 'same-origin' });
        if (res.ok) {
          const j = await res.json();
          if (j && j.ok) {
            S.mode = 'api';
            S.user = j.user || null;
            S.googleEnabled = !!j.googleEnabled;
            S.ready = true;
            emit();
            return S;
          }
        }
      } catch {
        /* không chạy server.js → dùng chế độ local */
      }
      S.mode = 'local';
      S.user = ls.get('cur', null);
      S.ready = true;
      emit();
      return S;
    })();
    return initP;
  }

  async function register(displayName, email, password) {
    await init();
    displayName = String(displayName || '').trim();
    email = String(email || '').trim().toLowerCase();
    password = String(password || '');
    if (displayName.length < 2 || displayName.length > 40) throw new Error('Tên hiển thị cần từ 2 đến 40 ký tự.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email không hợp lệ.');
    if (password.length < 6) throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');

    if (S.mode === 'api') {
      const j = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ displayName, email, password }),
      });
      S.user = j.user;
      emit();
      return S.user;
    }

    const users = ls.get('users', []);
    if (users.some((u) => u.email === email)) throw new Error('Email này đã được đăng ký — hãy chuyển sang Đăng nhập.');
    const user = { id: 'local_' + Math.random().toString(36).slice(2, 10), email, displayName, createdAt: Date.now() };
    users.push(Object.assign({ password }, user));
    ls.set('users', users);
    ls.set('cur', user);
    S.user = user;
    emit();
    return user;
  }

  async function login(email, password) {
    await init();
    email = String(email || '').trim().toLowerCase();
    password = String(password || '');
    if (!email || !password) throw new Error('Hãy nhập đầy đủ email và mật khẩu.');

    if (S.mode === 'api') {
      const j = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      S.user = j.user;
      emit();
      return S.user;
    }

    const users = ls.get('users', []);
    const hit = users.find((u) => u.email === email && u.password === password);
    if (!hit) throw new Error('Email hoặc mật khẩu không đúng.');
    const user = { id: hit.id, email: hit.email, displayName: hit.displayName, createdAt: hit.createdAt };
    ls.set('cur', user);
    S.user = user;
    emit();
    return user;
  }

  async function logout() {
    await init();
    if (S.mode === 'api') {
      try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
    } else {
      ls.set('cur', null);
    }
    S.user = null;
    emit();
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  return {
    get mode() { return S.mode; },
    get ready() { return S.ready; },
    get user() { return S.user; },
    get googleEnabled() { return S.googleEnabled; },
    init, register, login, logout, initials,
    onChange: (f) => { subs.add(f); return () => subs.delete(f); },
  };
})();
