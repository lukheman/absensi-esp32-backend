import { escapeHtml as e, formatWIB, isUnregisteredUid } from './utils.js';
import { DAYS, wibNow } from './schedule.js';

const icons = {
  dashboard: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>`,
  students: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  schedule: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/></svg>`,
  whatsapp: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/></svg>`,
  report: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
  logout: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>`,
  rfid: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 12.5C5 8.4 8.1 5 12 5a7 7 0 0 1 5.6 2.8"/><path d="M8.5 13C8.5 10.5 10.1 8.5 12 8.5a3.5 3.5 0 0 1 2.8 1.4"/><circle cx="12" cy="14" r="1.5"/></svg>`,
  rfidLarge: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 12.5C5 8.4 8.1 5 12 5a7 7 0 0 1 5.6 2.8"/><path d="M8.5 13C8.5 10.5 10.1 8.5 12 8.5a3.5 3.5 0 0 1 2.8 1.4"/><circle cx="12" cy="14" r="1.5"/></svg>`,
  reader: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="14" x="3" y="5" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 12h.01"/><path d="M17 12h.01"/></svg>`,
  checkCircle: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  plus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  download: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  clock: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  phone: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  alertTriangle: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>`,
  book: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h10"/></svg>`,
  idCard: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="14" x="3" y="5" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M15 9h2"/><path d="M15 13h2"/></svg>`,
  copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  refresh: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`
};

const toastScript = `
<script>
window.toast = function (type, message) {
  if (typeof Swal === 'undefined') {
    console.log('[' + type + '] ' + message);
    return;
  }
  var icon = type === 'success' ? 'success' : type === 'warning' ? 'warning' : type === 'danger' ? 'error' : 'info';
  Swal.fire({
    toast: true,
    position: 'top-end',
    icon: icon,
    title: message,
    showConfirmButton: false,
    timer: 3200,
    timerProgressBar: true,
    didOpen: function (instance) {
      instance.addEventListener('mouseenter', Swal.stopTimer);
      instance.addEventListener('mouseleave', Swal.resumeTimer);
    }
  });
};
</script>`;

const flashScript = `
<script>
window.showConfirmModal = function (opts) {
  var modalEl = document.getElementById('confirmModal');
  if (!modalEl || typeof bootstrap === 'undefined') {
    if (opts && opts.onConfirm) opts.onConfirm();
    return;
  }
  var titleEl = document.getElementById('confirmModalTitle');
  var msgEl = document.getElementById('confirmModalMessage');
  var btnEl = document.getElementById('confirmModalButton');

  if (titleEl) titleEl.textContent = opts.title || 'Konfirmasi Hapus';
  if (msgEl) msgEl.textContent = opts.message || 'Apakah Anda yakin ingin menghapus data ini? Tindakan ini tidak dapat dibatalkan.';
  if (btnEl) {
    btnEl.textContent = opts.confirmText || 'Hapus';
    btnEl.className = 'btn ' + (opts.btnClass || 'btn-danger') + ' w-50';
  }

  var modal = bootstrap.Modal.getOrCreateInstance(modalEl);

  var newBtn = btnEl.cloneNode(true);
  btnEl.parentNode.replaceChild(newBtn, btnEl);
  newBtn.addEventListener('click', function () {
    modal.hide();
    if (opts && opts.onConfirm) opts.onConfirm();
  });

  modal.show();
};

document.addEventListener('DOMContentLoaded', function () {
  var match = document.cookie.match(/(?:^|;\\s*)flash=([^;]*)/);
  if (match) {
    document.cookie = 'flash=; Path=/; Max-Age=0; SameSite=Lax';
    var raw;
    try { raw = decodeURIComponent(match[1]); } catch (err) { raw = match[1]; }
    var sep = raw.indexOf('|');
    var kind = sep >= 0 ? raw.slice(0, sep) : 'info';
    var message = sep >= 0 ? raw.slice(sep + 1) : raw;
    window.toast(kind, message);
  }

  document.addEventListener('submit', function (event) {
    var message = event.target.getAttribute('data-confirm');
    if (message) {
      event.preventDefault();
      var form = event.target;
      window.showConfirmModal({
        title: 'Konfirmasi',
        message: message,
        onConfirm: function () {
          form.removeAttribute('data-confirm');
          form.submit();
        }
      });
    }
  });

  document.querySelectorAll('.nav-link').forEach(function (link) {
    if (link.getAttribute('href') === location.pathname) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });
});
</script>`;

const modernMinimalistCss = `
:root {
  --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --bg-body: #f8fafc;
  --bg-surface: #ffffff;
  --border-color: #e2e8f0;
  --border-light: #f1f5f9;
  --text-primary: #0f172a;
  --text-secondary: #64748b;
  --text-muted: #94a3b8;
  --primary: #0f172a;
  --primary-hover: #1e293b;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-xl: 18px;
  --shadow-subtle: 0 1px 2px 0 rgba(0, 0, 0, 0.04);
  --shadow-card: 0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04);
  --shadow-hover: 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -4px rgba(0, 0, 0, 0.03);
  --shadow-modal: 0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04);
}

* { box-sizing: border-box; }

body {
  font-family: var(--font-sans);
  background-color: var(--bg-body);
  color: var(--text-primary);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

h1, h2, h3, h4, h5, h6, .h1, .h2, .h3, .h4, .h5, .h6 {
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.025em;
}

.card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  background-color: #ffffff;
  border-right: 1px solid var(--border-color);
  padding: 1.5rem 1.25rem;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 1.25rem;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid var(--border-light);
  text-decoration: none;
}

.brand-icon-box {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #0f172a;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 4px rgba(15, 23, 42, 0.12);
  flex-shrink: 0;
}

.brand-title {
  font-weight: 700;
  font-size: 0.95rem;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.brand-sub {
  font-size: 0.6875rem;
  color: var(--text-muted);
  font-weight: 500;
}

.nav-section-label {
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  padding: 0 0.5rem;
  margin-bottom: 0.5rem;
}

.sidebar .nav-link {
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: var(--radius-md);
  padding: 0.625rem 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  transition: all 0.15s ease;
  text-decoration: none;
}

.sidebar .nav-link svg {
  color: var(--text-muted);
  transition: color 0.15s ease;
  flex-shrink: 0;
}

.sidebar .nav-link:hover {
  color: var(--text-primary);
  background-color: #f1f5f9;
}

.sidebar .nav-link:hover svg {
  color: var(--text-primary);
}

.sidebar .nav-link.active {
  color: #ffffff !important;
  background-color: var(--primary) !important;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(15, 23, 42, 0.12);
}

.sidebar .nav-link.active svg {
  color: #ffffff !important;
}

.sidebar-user-pill {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.625rem 0.75rem;
  border-radius: var(--radius-md);
  background-color: #f8fafc;
  border: 1px solid var(--border-light);
  margin-bottom: 0.75rem;
}

.user-avatar-circle {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background-color: #0f172a;
  color: #ffffff;
  font-weight: 600;
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

@media (max-width: 767.98px) {
  .sidebar {
    position: static;
    height: auto;
    border-right: none;
    border-bottom: 1px solid var(--border-color);
    padding: 1rem;
  }
  .sidebar-brand {
    margin-bottom: 0.75rem;
    padding-bottom: 0.75rem;
  }
  .sidebar .nav {
    flex-direction: row !important;
    gap: 0.35rem;
    overflow-x: auto;
    padding-bottom: 0.5rem;
    -webkit-overflow-scrolling: touch;
  }
  .sidebar .nav-link {
    white-space: nowrap;
    padding: 0.5rem 0.75rem;
    font-size: 0.8125rem;
  }
  .sidebar-footer {
    display: none;
  }
  .nav-section-label {
    display: none;
  }
}

.btn {
  font-family: var(--font-sans);
  font-weight: 500;
  font-size: 0.875rem;
  padding: 0.525rem 0.95rem;
  border-radius: var(--radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  transition: all 0.15s ease;
  line-height: 1.4;
}

.btn svg { flex-shrink: 0; }

.btn-primary {
  background-color: var(--primary);
  border-color: var(--primary);
  color: #ffffff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.btn-primary:hover, .btn-primary:focus, .btn-primary:active {
  background-color: var(--primary-hover) !important;
  border-color: var(--primary-hover) !important;
  color: #ffffff !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.12);
}

.btn-outline-primary {
  background-color: #ffffff;
  border: 1px solid var(--border-color);
  color: var(--text-primary);
}

.btn-outline-primary:hover, .btn-outline-primary:focus, .btn-outline-primary:active {
  background-color: var(--primary) !important;
  border-color: var(--primary) !important;
  color: #ffffff !important;
  transform: translateY(-1px);
}

.btn-outline-secondary {
  background-color: #ffffff;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.btn-outline-secondary:hover, .btn-outline-secondary:focus, .btn-outline-secondary:active {
  background-color: #f8fafc !important;
  border-color: #cbd5e1 !important;
  color: var(--text-primary) !important;
}

.btn-outline-danger {
  background-color: #ffffff;
  border: 1px solid #fecaca;
  color: #dc2626;
}

.btn-outline-danger:hover, .btn-outline-danger:focus, .btn-outline-danger:active {
  background-color: #dc2626 !important;
  border-color: #dc2626 !important;
  color: #ffffff !important;
}

.btn-danger {
  background-color: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
  box-shadow: 0 1px 2px rgba(220, 38, 38, 0.12);
}

.btn-danger:hover, .btn-danger:focus, .btn-danger:active {
  background-color: #b91c1c !important;
  border-color: #b91c1c !important;
  color: #ffffff !important;
  transform: translateY(-1px);
}

.btn-outline-light {
  background-color: #ffffff;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.btn-outline-light:hover {
  background-color: #f8fafc;
  color: var(--text-primary);
}

.btn-sm {
  padding: 0.35rem 0.65rem;
  font-size: 0.8125rem;
  border-radius: var(--radius-sm);
}

.form-label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.375rem;
}

.form-control, .form-select {
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color);
  font-size: 0.875rem;
  padding: 0.55rem 0.8rem;
  background-color: #ffffff;
  color: var(--text-primary);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.form-control:focus, .form-select:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.08);
  outline: none;
}

.form-control::placeholder {
  color: var(--text-muted);
}

.table-responsive {
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.table {
  margin-bottom: 0;
  color: var(--text-primary);
  font-size: 0.875rem;
  border-collapse: separate;
  border-spacing: 0;
}

.table thead th {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-weight: 600;
  color: var(--text-secondary);
  background-color: #f8fafc;
  border-bottom: 1px solid var(--border-color);
  border-top: none;
  padding: 0.875rem 1rem;
  white-space: nowrap;
}

.table tbody td {
  padding: 0.875rem 1rem;
  border-bottom: 1px solid var(--border-light);
  vertical-align: middle;
}

.table tbody tr:last-child td {
  border-bottom: none;
}

.table-hover tbody tr {
  transition: background-color 0.15s ease;
}

.table-hover tbody tr:hover {
  background-color: #f8fafc;
}

code, .code-uid {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  padding: 0.2rem 0.5rem;
  border-radius: var(--radius-sm);
  background-color: #f1f5f9;
  color: #0f172a;
  border: 1px solid var(--border-color);
  font-weight: 500;
}

.badge {
  font-family: var(--font-sans);
  font-weight: 500;
  font-size: 0.75rem;
  padding: 0.275rem 0.625rem;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  letter-spacing: 0.01em;
}

.badge.text-bg-success, .badge-success {
  background-color: #ecfdf5 !important;
  color: #047857 !important;
  border: 1px solid #a7f3d0;
}

.badge.text-bg-warning, .badge-warning {
  background-color: #fffbeb !important;
  color: #b45309 !important;
  border: 1px solid #fde68a;
}

.badge.text-bg-danger, .badge-danger {
  background-color: #fef2f2 !important;
  color: #b91c1c !important;
  border: 1px solid #fecaca;
}

.badge.text-bg-secondary, .badge-neutral {
  background-color: #f4f4f5 !important;
  color: #52525b !important;
  border: 1px solid #e4e4e7;
}

.badge.text-bg-primary, .badge-primary {
  background-color: #f1f5f9 !important;
  color: #0f172a !important;
  border: 1px solid #cbd5e1;
}

.badge.text-bg-info, .badge-info {
  background-color: #f0f9ff !important;
  color: #0369a1 !important;
  border: 1px solid #bae6fd;
}

.pulse-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #10b981;
  box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
  animation: pulse-green 2s infinite;
}

@keyframes pulse-green {
  0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
  70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(16, 185, 129, 0); }
  100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
}

.modal-content {
  border-radius: var(--radius-xl);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-modal);
  overflow: hidden;
}

.modal-header {
  border-bottom: 1px solid var(--border-light);
  padding: 1.25rem 1.5rem;
  background-color: #ffffff;
}

.modal-body {
  padding: 1.5rem;
}

.modal-footer {
  border-top: 1px solid var(--border-light);
  padding: 1rem 1.5rem;
  background-color: #f8fafc;
}

.alert {
  border-radius: var(--radius-lg);
  border: 1px solid transparent;
  padding: 1rem 1.25rem;
  font-size: 0.875rem;
}

.alert-success {
  background-color: #f0fdf4;
  border-color: #bbf7d0;
  color: #166534;
}

.alert-warning {
  background-color: #fffbeb;
  border-color: #fde68a;
  color: #854d0e;
}

.alert-info {
  background-color: #f0f9ff;
  border-color: #bae6fd;
  color: #075985;
}

.alert-danger {
  background-color: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.card-action {
  text-decoration: none;
  color: inherit;
  display: block;
}

.card-action:hover {
  border-color: #cbd5e1;
  box-shadow: var(--shadow-hover);
  transform: translateY(-2px);
}

.card-action:hover .action-arrow {
  transform: translateX(4px);
  color: var(--text-primary);
}

.action-arrow {
  transition: transform 0.15s ease, color 0.15s ease;
}

.metric-card {
  transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}

.metric-card:hover {
  border-color: #cbd5e1;
  transform: translateY(-1px);
}

.metric-icon-box {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #f1f5f9;
  color: #475569;
}

/* Day Schedule Cards */
.day-schedule-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
  display: flex;
  flex-direction: column;
}

.day-schedule-card.is-today {
  border-color: #0f172a;
  box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.08);
}

.day-card-header {
  padding: 1rem 1.25rem;
  background-color: #ffffff;
  border-bottom: 1px solid var(--border-light);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.day-schedule-card.is-today .day-card-header {
  background-color: #f8fafc;
}

.day-icon-box {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.day-card-body {
  padding: 1rem 1.25rem;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.day-course-item {
  background-color: #ffffff;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 0.875rem 1rem;
  transition: all 0.15s ease;
}

.day-course-item:hover {
  border-color: #cbd5e1;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.04);
}

.day-course-item.is-ongoing {
  border-color: #a7f3d0;
  background-color: #f0fdf4;
}

.empty-day-box {
  padding: 2rem 1rem;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-color);
  background-color: #fafafa;
  text-align: center;
}

.login-wrapper {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: radial-gradient(circle at 50% 25%, #ffffff 0%, #f1f5f9 100%);
}

.login-card {
  width: 100%;
  max-width: 400px;
  background: #ffffff;
  border-radius: var(--radius-xl);
  border: 1px solid var(--border-color);
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.03);
}

.swal2-popup.swal2-toast {
  border-radius: var(--radius-md) !important;
  border: 1px solid var(--border-color) !important;
  box-shadow: var(--shadow-modal) !important;
  font-family: var(--font-sans) !important;
}
`;

const head = (title, style = '') => `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${e(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <style>
  ${modernMinimalistCss}
  </style>
  ${style}
  <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" defer></script>
  ${toastScript}
  ${flashScript}
</head>`;

const nav = () => `<aside class="col-12 col-md-3 col-lg-2 sidebar d-flex flex-column">
  <a class="sidebar-brand" href="/">
    <div class="brand-icon-box">
      ${icons.rfid}
    </div>
    <div>
      <div class="brand-title">Absensi RFID</div>
      <div class="brand-sub">ESP32 IoT System</div>
    </div>
  </a>
  <div class="nav-section-label">Menu Utama</div>
  <nav class="nav flex-column gap-1">
    <a class="nav-link" href="/">${icons.dashboard} <span>Dashboard</span></a>
    <a class="nav-link" href="/mahasiswa">${icons.students} <span>Mahasiswa &amp; Kartu</span></a>
    <a class="nav-link" href="/perangkat">${icons.reader} <span>Reader RFID</span></a>
    <a class="nav-link" href="/matakuliah">${icons.schedule} <span>Jadwal Matakuliah</span></a>
    <a class="nav-link" href="/whatsapp">${icons.whatsapp} <span>Notifikasi WhatsApp</span></a>
    <a class="nav-link" href="/rekap">${icons.report} <span>Rekap Kehadiran</span></a>
  </nav>
  <div class="sidebar-footer mt-auto pt-3 border-top border-light-subtle">
    <div class="sidebar-user-pill">
      <div class="user-avatar-circle">A</div>
      <div class="lh-sm overflow-hidden text-truncate">
        <div class="fw-semibold text-dark small">Administrator</div>
        <div class="text-secondary" style="font-size: 0.7rem;">Sesi aktif</div>
      </div>
    </div>
    <form method="post" action="/logout">
      <button class="btn btn-outline-secondary btn-sm w-100">
        ${icons.logout} <span>Keluar</span>
      </button>
    </form>
  </div>
</aside>`;

function confirmModalMarkup() {
  return `<div class="modal fade" id="confirmModal" tabindex="-1" aria-labelledby="confirmModalTitle" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered" style="max-width: 400px;">
      <div class="modal-content">
        <div class="modal-body p-4 text-center">
          <div class="mx-auto mb-3 rounded-circle d-flex align-items-center justify-content-center" style="width: 52px; height: 52px; background-color: #fef2f2; color: #dc2626;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
          </div>
          <h3 class="h5 fw-bold mb-2 text-dark" id="confirmModalTitle">Konfirmasi Hapus</h3>
          <p class="text-secondary small mb-4 px-2" id="confirmModalMessage">Apakah Anda yakin ingin menghapus data ini? Tindakan ini tidak dapat dibatalkan.</p>
          <div class="d-flex gap-2 justify-content-center">
            <button type="button" class="btn btn-outline-secondary w-50" data-bs-dismiss="modal">Batal</button>
            <button type="button" class="btn btn-danger w-50" id="confirmModalButton">Hapus</button>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

function page(title, content, options = {}) {
  const script = options.script ?? '';
  const documentHead = head(title, options.style);
  const confirmModal = confirmModalMarkup();
  if (options.nav === false) {
    return `<!doctype html><html lang="id">${documentHead}<body><main class="${options.mainClass ?? 'container py-4'}">${content}</main>${confirmModal}${script}</body></html>`;
  }
  return `<!doctype html><html lang="id">${documentHead}<body>
    <div class="container-fluid"><div class="row g-0 min-vh-100">
      ${nav()}
      <main class="col-12 col-md-9 col-lg-10 px-3 px-md-4 px-xl-5 py-4 py-md-5" style="max-width: 1400px;">${content}</main>
    </div></div>
    ${confirmModal}
    ${script}
  </body></html>`;
}

export function renderLogin() {
  return page(
    'Login Admin · Absensi RFID',
    `<div class="login-wrapper">
      <div class="card login-card">
        <div class="card-body p-4 p-md-5">
          <div class="text-center mb-4">
            <div class="brand-icon-box mx-auto mb-3" style="width: 48px; height: 48px; border-radius: 12px;">
              ${icons.rfidLarge}
            </div>
            <h1 class="h4 mb-1">Absensi RFID</h1>
            <p class="text-secondary small mb-0">Masuk ke panel kontrol admin</p>
          </div>
          <form method="post">
            <div class="mb-3">
              <label class="form-label" for="username">Username</label>
              <input class="form-control" id="username" name="username" required autocomplete="username" placeholder="Masukkan username">
            </div>
            <div class="mb-4">
              <label class="form-label" for="password">Password</label>
              <input class="form-control" id="password" type="password" name="password" required autocomplete="current-password" placeholder="Masukkan password">
            </div>
            <button class="btn btn-primary w-100 py-2">
              <span>Masuk</span>
              ${icons.arrowRight}
            </button>
          </form>
          <div class="text-center mt-4 pt-3 border-top border-light-subtle">
            <span class="text-muted" style="font-size: 0.75rem;">Sistem Presensi RFID Mahasiswa &middot; ESP32</span>
          </div>
        </div>
      </div>
    </div>`,
    {
      nav: false,
      mainClass: 'p-0',
    },
  );
}

export function renderHome(data) {
  const courseAlert = data.activeCourse
    ? `<div class="alert alert-success d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3" role="status">
        <div class="d-flex align-items-center gap-3">
          <span class="pulse-dot flex-shrink-0"></span>
          <div>
            <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
              <strong class="text-success-emphasis">Kelas Aktif:</strong>
              <span class="fw-bold">${e(data.activeCourse.kode)} — ${e(data.activeCourse.nama)}</span>
              <span class="badge text-bg-success ms-1">${e(data.hadirHariIni)} hadir hari ini</span>
            </div>
            <div class="text-secondary small d-flex align-items-center gap-1">
              ${icons.clock} ${e(data.activeCourse.jamMulai)}–${e(data.activeCourse.jamSelesai)} WIB
            </div>
          </div>
        </div>
        <a class="btn btn-sm btn-outline-primary" href="/rekap">Lihat rekap ${icons.arrowRight}</a>
      </div>`
    : `<div class="alert alert-warning d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3" role="status">
        <div class="d-flex align-items-center gap-2">
          <span class="text-warning-emphasis">${icons.alertTriangle}</span>
          <div>
            <strong>Tidak ada kelas aktif saat ini.</strong>
            <div class="text-secondary small">Tap kartu RFID pada reader akan ditolak oleh sistem.</div>
          </div>
        </div>
        <a class="btn btn-sm btn-outline-secondary" href="/matakuliah">Lihat jadwal ${icons.arrowRight}</a>
      </div>`;

  const nextAlert = data.nextCourse
    ? `<div class="d-flex align-items-center gap-2 mb-3 px-3 py-2 rounded-3 bg-white border border-light-subtle small text-secondary">
        <span class="text-muted">${icons.clock}</span>
        <span>Jadwal berikutnya: <strong class="text-dark">${e(data.nextCourse.course.kode)} — ${e(data.nextCourse.course.nama)}</strong> &middot; ${e(DAYS[data.nextCourse.course.hari - 1])} ${e(data.nextCourse.course.jamMulai)} WIB</span>
      </div>`
    : '';

  const enrollmentAlert = data.pendaftaranAktif
    ? `<div class="alert alert-info d-flex justify-content-between align-items-center gap-3 mb-3" role="status">
        <div class="d-flex align-items-center gap-2">
          <span class="spinner-border spinner-border-sm text-info flex-shrink-0" role="status"></span>
          <div><strong>Pendaftaran kartu berjalan</strong> untuk <span class="fw-semibold text-dark">${e(data.namaPendaftaran)}</span>.</div>
        </div>
        <a class="btn btn-sm btn-outline-primary" href="/mahasiswa?aktif=1&perangkat_id=${e(data.pendaftaranPerangkatId)}">Lihat status</a>
      </div>`
    : '';

  const waInfo = data.whatsapp ?? { status: 'nonaktif' };
  const waBadge = {
    terhubung: 'text-bg-success',
    'menunggu-qr': 'text-bg-warning',
    menyambung: 'text-bg-secondary',
    terputus: 'text-bg-danger',
    error: 'text-bg-danger',
    nonaktif: 'text-bg-secondary',
  }[waInfo.status] ?? 'text-bg-secondary';

  const waAlert = `<div class="d-flex align-items-center justify-content-between mb-4 px-3 py-2 rounded-3 bg-white border border-light-subtle small">
    <div class="d-flex align-items-center gap-2 text-secondary">
      <span>${icons.whatsapp}</span>
      <span>Status Notifikasi WhatsApp:</span>
      <a class="badge ${waBadge} text-decoration-none" href="/whatsapp">${e(waInfo.status)}</a>
    </div>
    <a class="text-decoration-none text-secondary hover-dark small d-flex align-items-center gap-1" href="/whatsapp">Kelola koneksi ${icons.arrowRight}</a>
  </div>`;

  const content = `
    <div class="mb-4">
      <h1 class="h3 mb-1">Dashboard</h1>
      <p class="text-secondary mb-0">Kelola data dan pantau presensi RFID mahasiswa secara real-time.</p>
    </div>
    ${courseAlert}
    ${nextAlert}
    ${enrollmentAlert}
    ${waAlert}
    <div class="row g-3 mb-4">
      <div class="col-6 col-md-3">
        <div class="card h-100 metric-card">
          <div class="card-body p-3 p-md-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="text-secondary small fw-medium">Mahasiswa</span>
              <div class="metric-icon-box">${icons.students}</div>
            </div>
            <div class="h3 fw-bold text-dark mb-0">${e(data.mahasiswa)}</div>
            <span class="text-secondary" style="font-size: 0.75rem;">Total terdaftar</span>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card h-100 metric-card">
          <div class="card-body p-3 p-md-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="text-secondary small fw-medium">Reader RFID</span>
              <div class="metric-icon-box">${icons.reader}</div>
            </div>
            <div class="h3 fw-bold text-dark mb-0">${e(data.perangkat)}</div>
            <span class="text-secondary" style="font-size: 0.75rem;">Perangkat aktif</span>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card h-100 metric-card">
          <div class="card-body p-3 p-md-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="text-secondary small fw-medium">Matakuliah</span>
              <div class="metric-icon-box">${icons.book}</div>
            </div>
            <div class="h3 fw-bold text-dark mb-0">${e(data.matakuliah)}</div>
            <span class="text-secondary" style="font-size: 0.75rem;">Jadwal sesi kelas</span>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card h-100 metric-card">
          <div class="card-body p-3 p-md-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="text-secondary small fw-medium">Hadir Hari Ini</span>
              <div class="metric-icon-box text-success">${icons.checkCircle}</div>
            </div>
            <div class="h3 fw-bold text-dark mb-0">${e(data.hadirHariIni)}</div>
            <span class="text-secondary" style="font-size: 0.75rem;">Presensi tercatat</span>
          </div>
        </div>
      </div>
    </div>
    <div class="row g-3">
      <div class="col-sm-6 col-xl-3">
        <a class="card card-action h-100" href="/mahasiswa">
          <div class="card-body p-4 d-flex flex-column">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div class="brand-icon-box" style="width: 34px; height: 34px; border-radius: 8px;">
                ${icons.students}
              </div>
              <span class="text-secondary action-arrow">${icons.arrowRight}</span>
            </div>
            <h2 class="h6 fw-bold mb-1 text-dark">Data dan Kartu RFID</h2>
            <p class="text-secondary small mb-0">Kelola master data mahasiswa dan daftarkan UID kartu secara langsung melalui reader.</p>
          </div>
        </a>
      </div>
      <div class="col-sm-6 col-xl-3">
        <a class="card card-action h-100" href="/perangkat">
          <div class="card-body p-4 d-flex flex-column">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div class="brand-icon-box" style="width: 34px; height: 34px; border-radius: 8px;">
                ${icons.reader}
              </div>
              <span class="text-secondary action-arrow">${icons.arrowRight}</span>
            </div>
            <h2 class="h6 fw-bold mb-1 text-dark">Reader RFID</h2>
            <p class="text-secondary small mb-0">Daftarkan perangkat reader ESP32, atur lokasi, dan kelola API key autentikasi.</p>
          </div>
        </a>
      </div>
      <div class="col-sm-6 col-xl-3">
        <a class="card card-action h-100" href="/matakuliah">
          <div class="card-body p-4 d-flex flex-column">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div class="brand-icon-box" style="width: 34px; height: 34px; border-radius: 8px;">
                ${icons.schedule}
              </div>
              <span class="text-secondary action-arrow">${icons.arrowRight}</span>
            </div>
            <h2 class="h6 fw-bold mb-1 text-dark">Jadwal Matakuliah</h2>
            <p class="text-secondary small mb-0">Atur hari dan jam perkuliahan untuk aktivasi absensi otomatis berbasis sesi.</p>
          </div>
        </a>
      </div>
      <div class="col-sm-6 col-xl-3">
        <a class="card card-action h-100" href="/rekap">
          <div class="card-body p-4 d-flex flex-column">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div class="brand-icon-box" style="width: 34px; height: 34px; border-radius: 8px;">
                ${icons.report}
              </div>
              <span class="text-secondary action-arrow">${icons.arrowRight}</span>
            </div>
            <h2 class="h6 fw-bold mb-1 text-dark">Rekap Kehadiran</h2>
            <p class="text-secondary small mb-0">Pantau catatan kehadiran mahasiswa, audit log tap reader, dan ekspor data CSV.</p>
          </div>
        </a>
      </div>
    </div>`;

  return page('Dashboard · Absensi RFID', content);
}

function enrollmentPanel(data) {
  return `<section class="card mb-4 border-primary-subtle" id="enroll-progress" data-perangkat="${e(data.perangkatId)}" data-expires="${e(data.expires)}">
    <div class="card-body p-4">
      <div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3">
        <div>
          <div class="d-flex align-items-center gap-2 mb-1">
            <span class="pulse-dot"></span>
            <h2 class="h5 mb-0 fw-bold">Pendaftaran Kartu Sedang Berjalan</h2>
          </div>
          <p class="text-secondary small mb-0">${e(data.namaMahasiswa)} &middot; Reader: <strong>${e(data.namaPerangkat)}</strong></p>
        </div>
        <span class="badge text-bg-primary fs-6 px-3 py-2 font-monospace" id="enroll-countdown">03:00</span>
      </div>
      <div class="alert alert-info d-flex align-items-center gap-3 mb-3" id="enroll-status" role="status">
        <span class="spinner-border spinner-border-sm flex-shrink-0" role="status" aria-hidden="true"></span>
        <span id="enroll-status-text">Menunggu tap kartu RFID pada reader…</span>
      </div>
      <div class="alert alert-success d-none mb-3" id="enroll-success" role="alert"></div>
      <div class="alert alert-warning d-none mb-3" id="enroll-expired" role="alert">Waktu habis. Silakan mulai pendaftaran lagi.</div>
      <form method="post" action="/pendaftaran/batal">
        <input type="hidden" name="perangkat_id" value="${e(data.perangkatId)}">
        <button class="btn btn-outline-danger btn-sm" id="enroll-cancel">Batalkan pendaftaran</button>
      </form>
    </div>
  </section>`;
}

function studentModal() {
  return `<div class="modal fade" id="mahasiswaModal" tabindex="-1" aria-labelledby="mahasiswaModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5 fw-bold" id="mahasiswaModalLabel">Tambah Mahasiswa</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
      </div>
      <div class="modal-body">
        <form id="mahasiswa-form">
          <input type="hidden" name="id" id="mf-id">
          <div class="row g-3">
            <div class="col-md-4">
              <label class="form-label" for="mf-nim">NIM</label>
              <input class="form-control" id="mf-nim" name="nim" required placeholder="Contoh: 2101001">
            </div>
            <div class="col-md-8">
              <label class="form-label" for="mf-nama">Nama Lengkap</label>
              <input class="form-control" id="mf-nama" name="nama" required placeholder="Nama mahasiswa">
            </div>
            <div class="col-md-5">
              <label class="form-label" for="mf-no-hp">No. HP / WhatsApp <span class="text-danger">*</span></label>
              <input class="form-control" id="mf-no-hp" name="no_hp" type="tel" inputmode="tel" required placeholder="081234567890">
            </div>
            <div class="col-md-7">
              <label class="form-label" for="mf-uid">UID Kartu <span class="text-secondary fw-normal">(opsional)</span></label>
              <input class="form-control font-monospace" id="mf-uid" name="uid" placeholder="Kosongkan jika daftar via tap reader">
            </div>
          </div>
          <p class="text-secondary small mb-0 mt-3">Nomor WhatsApp diperlukan untuk pengiriman notifikasi presensi real-time. UID lama tetap tersimpan jika kolom UID dikosongkan saat mengubah data.</p>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Batal</button>
        <button type="submit" form="mahasiswa-form" class="btn btn-primary" id="mf-submit">Simpan</button>
      </div>
    </div></div>
  </div>`;
}

const studentModalScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var modalEl = document.getElementById('mahasiswaModal');
  if (!modalEl) return;
  var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  var form = document.getElementById('mahasiswa-form');
  var title = document.getElementById('mahasiswaModalLabel');
  var submitButton = document.getElementById('mf-submit');
  var tbody = document.getElementById('mahasiswa-rows');

  function fill(id, nim, nama, noHp, uid) {
    document.getElementById('mf-id').value = id || '';
    document.getElementById('mf-nim').value = nim || '';
    document.getElementById('mf-nama').value = nama || '';
    document.getElementById('mf-no-hp').value = noHp ? '0' + noHp.slice(2) : '';
    document.getElementById('mf-uid').value = uid || '';
  }

  modalEl.addEventListener('show.bs.modal', function (event) {
    var trigger = event.relatedTarget;
    var mode = trigger ? trigger.getAttribute('data-mode') : 'tambah';
    form.reset();
    if (mode === 'edit' && trigger) {
      title.textContent = 'Ubah Mahasiswa';
      submitButton.textContent = 'Perbarui';
      fill(trigger.dataset.id, trigger.dataset.nim, trigger.dataset.nama, trigger.dataset.noHp, trigger.dataset.uid);
    } else {
      title.textContent = 'Tambah Mahasiswa';
      submitButton.textContent = 'Simpan';
      fill('', '', '', '', '');
    }
  });

  function refreshRows() {
    return fetch('/api/mahasiswa/rows', { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('Gagal memuat data'); return r.json(); })
      .then(function (data) {
        tbody.innerHTML = data.html;
        var warning = document.getElementById('mahasiswa-warning');
        document.getElementById('mahasiswa-warning-count').textContent = data.tanpaNomor;
        warning.classList.toggle('d-none', data.tanpaNomor === 0);
      });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var id = document.getElementById('mf-id').value;
    var payload = {
      id: id,
      nim: document.getElementById('mf-nim').value.trim(),
      nama: document.getElementById('mf-nama').value.trim(),
      no_hp: document.getElementById('mf-no-hp').value.trim(),
      uid: document.getElementById('mf-uid').value.trim()
    };
    submitButton.disabled = true;
    fetch('/api/mahasiswa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        return r.json().then(function (data) { return { ok: r.ok, data: data }; });
      })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.pesan || 'Gagal menyimpan data');
        return refreshRows().then(function () {
          modal.hide();
          window.toast('success', id ? 'Data mahasiswa diperbarui.' : 'Data mahasiswa tersimpan.');
        });
      })
      .catch(function (error) { window.toast('danger', error.message); })
      .finally(function () { submitButton.disabled = false; });
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('.btn-hapus');
    if (!button) return;
    window.showConfirmModal({
      title: 'Hapus Mahasiswa',
      message: button.dataset.label || 'Hapus data mahasiswa ini?',
      confirmText: 'Ya, Hapus',
      onConfirm: function () {
        fetch('/api/mahasiswa/hapus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ id: button.dataset.id })
        })
          .then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
          .then(function (result) {
            if (!result.ok) throw new Error(result.data.pesan || 'Gagal menghapus data');
            return refreshRows();
          })
          .then(function () { window.toast('success', 'Mahasiswa dihapus.'); })
          .catch(function (error) { window.toast('danger', error.message); });
      }
    });
  });
});
</script>`;

export function renderStudentRows(students, blocked) {
  if (!students.length) {
    return '<tr><td colspan="5" class="text-center text-secondary py-5">Belum ada data mahasiswa terdaftar.</td></tr>';
  }
  return students
    .map(
      (s) => `<tr>
        <td class="ps-3"><span class="fw-semibold font-monospace">${e(s.nim)}</span></td>
        <td><div class="fw-medium text-dark">${e(s.nama)}</div></td>
        <td class="text-nowrap">${
          s.noHp
            ? `<span class="small font-monospace text-secondary d-inline-flex align-items-center gap-1">${icons.phone} +${e(s.noHp.slice(0, 2))} ${e(s.noHp.slice(2))}</span>`
            : '<span class="badge text-bg-danger">Belum diisi</span>'
        }</td>
        <td>${
          isUnregisteredUid(s.uid)
            ? '<span class="badge text-bg-secondary">Belum terdaftar</span>'
            : `<code class="code-uid">${e(s.uid)}</code>`
        }</td>
        <td class="text-end pe-3"><div class="d-flex gap-1 justify-content-end">
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit" data-bs-toggle="modal" data-bs-target="#mahasiswaModal" data-mode="edit" data-id="${e(s.id)}" data-nim="${e(s.nim)}" data-nama="${e(s.nama)}" data-no-hp="${e(s.noHp)}" data-uid="${isUnregisteredUid(s.uid) ? '' : e(s.uid)}" title="Ubah">${icons.edit} <span>Ubah</span></button>
          <button type="submit" form="enroll-form" name="mahasiswa_id" value="${e(s.id)}" class="btn btn-sm btn-outline-primary"${blocked ? ' disabled' : ''} title="Daftar kartu RFID">${icons.rfid} <span>Daftar kartu</span></button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-hapus" data-id="${e(s.id)}" data-label="${e(`Hapus mahasiswa ${s.nim} — ${s.nama}?`)}" title="Hapus">${icons.trash}</button>
        </div></td>
      </tr>`,
    )
    .join('');
}

export function renderStudents(students, enrollment) {
  const blocked = enrollment.active || enrollment.devices.length === 0;
  const tanpaNomor = students.filter((s) => !s.noHp).length;
  const devices = enrollment.devices
    .map((d) => `<option value="${e(d.id)}">${e(d.nama)}</option>`)
    .join('');
  const rows = renderStudentRows(students, blocked);

  return page(
    'Mahasiswa & Kartu · Absensi RFID',
    `<div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
      <div>
        <h1 class="h3 mb-1">Mahasiswa &amp; Kartu</h1>
        <p class="text-secondary mb-0">Kelola direktori mahasiswa dan lakukan registrasi kartu RFID via reader.</p>
      </div>
      <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#mahasiswaModal" data-mode="tambah">
        ${icons.plus} <span>Tambah Mahasiswa</span>
      </button>
    </div>
    ${enrollment.active ? enrollmentPanel(enrollment) : ''}
    <div class="alert alert-warning d-flex align-items-center gap-2 mb-4${tanpaNomor ? '' : ' d-none'}" id="mahasiswa-warning" role="alert">
      <span class="text-warning-emphasis">${icons.alertTriangle}</span>
      <div><strong><span id="mahasiswa-warning-count">${tanpaNomor}</span> mahasiswa belum memiliki nomor WhatsApp.</strong> Notifikasi kehadiran tidak akan terkirim hingga nomor diisi.</div>
    </div>
    <section class="card mb-4"><div class="card-body p-4">
      <div class="d-flex align-items-center gap-2 mb-3">
        <span class="text-secondary">${icons.reader}</span>
        <h2 class="h6 fw-bold mb-0">Reader untuk Pendaftaran Kartu</h2>
      </div>
      <form id="enroll-form" method="post" action="/mahasiswa">
        <div class="row align-items-end g-3">
          <div class="col-md-6">
            <label class="form-label" for="perangkat">Pilih Reader RFID Aktif</label>
            <select class="form-select" id="perangkat" name="perangkat_id" required${blocked ? ' disabled' : ''}>${devices}</select>
          </div>
        </div>
      </form>
      ${enrollment.devices.length ? '' : '<p class="text-danger small mt-2 mb-0">Belum ada reader RFID terdaftar di database. Pendaftaran kartu dinonaktifkan. <a href="/perangkat" class="fw-semibold text-danger text-decoration-underline">Daftarkan reader sekarang &rarr;</a></p>'}
      ${enrollment.active ? '<p class="text-secondary small mb-0 mt-2">Pendaftaran kartu sedang berjalan. Reader terkunci sampai selesai atau dibatalkan.</p>' : ''}
    </div></section>
    <section class="card"><div class="card-body p-0">
      <div class="p-4 border-bottom border-light-subtle d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
        <h2 class="h6 fw-bold mb-0">Daftar Mahasiswa Terdaftar</h2>
        <span class="text-secondary small">Klik <strong>Daftar kartu</strong> lalu tap kartu pada reader dalam 3 menit.</span>
      </div>
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th class="ps-3">NIM</th><th>Nama Mahasiswa</th><th>No. WhatsApp</th><th>UID Kartu</th><th class="text-end pe-3">Aksi</th></tr></thead>
        <tbody id="mahasiswa-rows">${rows}</tbody>
      </table></div>
    </div></section>
    ${studentModal()}`,
    { script: `${enrollmentScript}\n${studentModalScript}` },
  );
}

function maskApiKey(value) {
  const key = String(value ?? '');
  if (key.length <= 18) return key;
  return `${key.slice(0, 8)}...${key.slice(-6)}`;
}

function deviceModal() {
  return `<div class="modal fade" id="perangkatModal" tabindex="-1" aria-labelledby="perangkatModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5 fw-bold" id="perangkatModalLabel">Tambah Reader RFID</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
      </div>
      <div class="modal-body">
        <form id="perangkat-form">
          <input type="hidden" name="id" id="pf-id">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label" for="pf-nama">Nama Reader <span class="text-danger">*</span></label>
              <input class="form-control" id="pf-nama" name="nama" required maxlength="255" placeholder="Contoh: Reader Lab Komputer">
            </div>
            <div class="col-md-6">
              <label class="form-label" for="pf-lokasi">Lokasi <span class="text-secondary fw-normal">(opsional)</span></label>
              <input class="form-control" id="pf-lokasi" name="lokasi" maxlength="255" placeholder="Contoh: Gedung A Lt. 2">
            </div>
            <div class="col-12">
              <label class="form-label" for="pf-api-key">API Key (<code>X-Device-Key</code>) <span class="text-danger">*</span></label>
              <div class="input-group">
                <input class="form-control font-monospace" id="pf-api-key" name="api_key" required maxlength="128" placeholder="Tempel DEVICE_API_KEY ESP32 atau klik Generate">
                <button type="button" class="btn btn-outline-secondary d-inline-flex align-items-center gap-1" id="pf-generate-key" title="Buat API key acak">
                  ${icons.refresh} <span>Generate</span>
                </button>
              </div>
              <div class="form-text">Nilai ini harus sama persis dengan konstanta <code>DEVICE_API_KEY</code> di firmware ESP32.</div>
            </div>
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Batal</button>
        <button type="submit" form="perangkat-form" class="btn btn-primary" id="pf-submit">Simpan</button>
      </div>
    </div></div>
  </div>`;
}

const deviceModalScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var modalEl = document.getElementById('perangkatModal');
  if (!modalEl) return;
  var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  var form = document.getElementById('perangkat-form');
  var title = document.getElementById('perangkatModalLabel');
  var submitButton = document.getElementById('pf-submit');
  var tbody = document.getElementById('perangkat-rows');
  var apiKeyInput = document.getElementById('pf-api-key');

  function generateHexKey() {
    var bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        document.body.removeChild(area);
      }
    });
  }

  function refreshRows() {
    return fetch('/api/perangkat/rows', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('Gagal memuat data reader'); return r.json(); })
      .then(function (data) { tbody.innerHTML = data.html; });
  }

  document.getElementById('pf-generate-key').addEventListener('click', function () {
    apiKeyInput.value = generateHexKey();
  });

  modalEl.addEventListener('show.bs.modal', function (event) {
    var trigger = event.relatedTarget;
    var mode = trigger ? trigger.getAttribute('data-mode') : 'tambah';
    form.reset();
    if (mode === 'edit' && trigger) {
      title.textContent = 'Ubah Reader RFID';
      submitButton.textContent = 'Perbarui';
      document.getElementById('pf-id').value = trigger.dataset.id || '';
      document.getElementById('pf-nama').value = trigger.dataset.nama || '';
      document.getElementById('pf-lokasi').value = trigger.dataset.lokasi || '';
      apiKeyInput.value = trigger.dataset.apiKey || '';
    } else {
      title.textContent = 'Tambah Reader RFID';
      submitButton.textContent = 'Simpan';
      document.getElementById('pf-id').value = '';
      apiKeyInput.value = generateHexKey();
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var id = document.getElementById('pf-id').value;
    var payload = {
      id: id,
      nama: document.getElementById('pf-nama').value.trim(),
      lokasi: document.getElementById('pf-lokasi').value.trim(),
      api_key: apiKeyInput.value.trim()
    };
    submitButton.disabled = true;
    fetch('/api/perangkat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.pesan || 'Gagal menyimpan reader');
        return refreshRows().then(function () {
          modal.hide();
          window.toast('success', id ? 'Reader RFID diperbarui.' : 'Reader RFID didaftarkan.');
        });
      })
      .catch(function (error) { window.toast('danger', error.message); })
      .finally(function () { submitButton.disabled = false; });
  });

  document.addEventListener('click', function (event) {
    var copyBtn = event.target.closest('.btn-copy-key');
    if (copyBtn) {
      copyText(copyBtn.dataset.apiKey || '')
        .then(function () { window.toast('success', 'API key disalin.'); })
        .catch(function () { window.toast('danger', 'Gagal menyalin API key.'); });
      return;
    }

    var button = event.target.closest('.btn-hapus-perangkat');
    if (!button) return;
    window.showConfirmModal({
      title: 'Hapus Reader RFID',
      message: button.dataset.label || 'Hapus reader RFID ini?',
      confirmText: 'Ya, Hapus',
      onConfirm: function () {
        fetch('/api/perangkat/hapus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id: button.dataset.id })
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (result) {
            if (!result.ok) throw new Error(result.data.pesan || 'Gagal menghapus reader');
            return refreshRows();
          })
          .then(function () { window.toast('success', 'Reader RFID dihapus.'); })
          .catch(function (error) { window.toast('danger', error.message); });
      }
    });
  });
});
</script>`;

export function renderDeviceRows(devices) {
  if (!devices.length) {
    return '<tr><td colspan="4" class="text-center text-secondary py-5">Belum ada reader RFID terdaftar. Klik <strong>Tambah Reader</strong> untuk mendaftarkan perangkat.</td></tr>';
  }
  return devices
    .map(
      (d) => `<tr>
        <td class="ps-3"><div class="fw-medium text-dark">${e(d.nama)}</div></td>
        <td>${d.lokasi ? `<span class="text-secondary">${e(d.lokasi)}</span>` : '<span class="text-muted">-</span>'}</td>
        <td>
          <div class="d-inline-flex align-items-center gap-2">
            <code class="code-uid" title="${e(d.apiKey)}">${e(maskApiKey(d.apiKey))}</code>
            <button type="button" class="btn btn-sm btn-outline-secondary btn-copy-key" data-api-key="${e(d.apiKey)}" title="Salin API Key">${icons.copy} <span>Salin</span></button>
          </div>
        </td>
        <td class="text-end pe-3"><div class="d-flex gap-1 justify-content-end">
          <button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="modal" data-bs-target="#perangkatModal" data-mode="edit" data-id="${e(d.id)}" data-nama="${e(d.nama)}" data-lokasi="${e(d.lokasi)}" data-api-key="${e(d.apiKey)}" title="Ubah">${icons.edit} <span>Ubah</span></button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-hapus-perangkat" data-id="${e(d.id)}" data-label="${e(`Hapus reader ${d.nama}?`)}" title="Hapus">${icons.trash}</button>
        </div></td>
      </tr>`,
    )
    .join('');
}

export function renderDevices(devices) {
  return page(
    'Reader RFID · Absensi RFID',
    `<div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
      <div>
        <h1 class="h3 mb-1">Reader RFID</h1>
        <p class="text-secondary mb-0">Kelola perangkat reader ESP32 dan API key untuk absensi serta pendaftaran kartu.</p>
      </div>
      <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#perangkatModal" data-mode="tambah">
        ${icons.plus} <span>Tambah Reader</span>
      </button>
    </div>
    <div class="alert alert-info d-flex align-items-center gap-2 mb-4" role="status">
      <span class="text-info-emphasis">${icons.reader}</span>
      <div class="small">Pastikan <strong>API Key</strong> pada reader sama dengan konstanta <code>DEVICE_API_KEY</code> pada firmware ESP32 (header <code>X-Device-Key</code>).</div>
    </div>
    <section class="card"><div class="card-body p-0">
      <div class="p-4 border-bottom border-light-subtle d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
        <h2 class="h6 fw-bold mb-0">Daftar Reader Terdaftar</h2>
        <span class="text-secondary small">Reader aktif akan otomatis muncul di halaman <a href="/mahasiswa">Mahasiswa &amp; Kartu</a>.</span>
      </div>
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th class="ps-3">Nama Reader</th><th>Lokasi</th><th>API Key</th><th class="text-end pe-3">Aksi</th></tr></thead>
        <tbody id="perangkat-rows">${renderDeviceRows(devices)}</tbody>
      </table></div>
    </div></section>
    ${deviceModal()}`,
    { script: deviceModalScript },
  );
}

export function renderScheduleRows(items) {
  const now = wibNow();
  const currentDay = now.hari; // 1 to 7

  // Group items by hari (1..7)
  const byDay = {};
  for (let i = 1; i <= 7; i++) {
    byDay[i] = [];
  }
  for (const item of items) {
    if (byDay[item.hari]) {
      byDay[item.hari].push(item);
    }
  }

  // Sort each day's courses by jamMulai
  for (let i = 1; i <= 7; i++) {
    byDay[i].sort((a, b) => a.jamMulai.localeCompare(b.jamMulai));
  }

  return DAYS.map((dayName, idx) => {
    const dayNumber = idx + 1;
    const courses = byDay[dayNumber] || [];
    const isToday = dayNumber === currentDay;
    const courseCount = courses.length;

    const courseListHtml = courseCount === 0
      ? `<div class="empty-day-box">
          <p class="small text-secondary mb-2">Belum ada jadwal matakuliah</p>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="modal" data-bs-target="#jadwalModal" data-mode="tambah" data-hari="${dayNumber}">
            ${icons.plus} <span>Jadwalkan</span>
          </button>
        </div>`
      : courses.map((c) => {
          const isOngoing = isToday && c.aktif === 1 && c.jamMulai <= now.time && c.jamSelesai >= now.time;
          return `<div class="day-course-item${isOngoing ? ' is-ongoing' : ''}">
            <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
              <div>
                <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
                  <code class="code-uid">${e(c.kode)}</code>
                  <span class="fw-semibold text-dark" style="font-size: 0.9rem;">${e(c.nama)}</span>
                </div>
                <div class="text-secondary small d-inline-flex align-items-center gap-1 font-monospace">
                  ${icons.clock} <span>${e(c.jamMulai)}–${e(c.jamSelesai)} WIB</span>
                </div>
              </div>
              <div class="text-nowrap">
                ${isOngoing
                  ? '<span class="badge text-bg-success"><span class="pulse-dot me-1"></span>Berlangsung</span>'
                  : c.aktif === 1
                    ? '<span class="badge text-bg-success">Aktif</span>'
                    : '<span class="badge text-bg-secondary">Nonaktif</span>'
                }
              </div>
            </div>
            <div class="d-flex align-items-center justify-content-end gap-1 pt-2 border-top border-light-subtle">
              <button type="button" class="btn btn-sm btn-outline-secondary btn-edit-jadwal" data-bs-toggle="modal" data-bs-target="#jadwalModal" data-mode="edit" data-id="${e(c.id)}" data-kode="${e(c.kode)}" data-nama="${e(c.nama)}" data-hari="${e(c.hari)}" data-mulai="${e(c.jamMulai)}" data-selesai="${e(c.jamSelesai)}" data-aktif="${e(c.aktif)}" title="Ubah">${icons.edit} <span>Ubah</span></button>
              <button type="button" class="btn btn-sm btn-outline-danger btn-hapus-jadwal" data-id="${e(c.id)}" data-label="${e(`Hapus matakuliah ${c.kode} — ${c.nama}?`)}" title="Hapus">${icons.trash}</button>
            </div>
          </div>`;
        }).join('');

    return `<div class="col">
      <div class="card h-100 day-schedule-card${isToday ? ' is-today' : ''}">
        <div class="day-card-header">
          <div class="d-flex align-items-center gap-2">
            <div class="day-icon-box ${isToday ? 'bg-dark text-white' : 'bg-light text-secondary'}">
              ${icons.schedule}
            </div>
            <div>
              <div class="d-flex align-items-center gap-2">
                <h3 class="h6 mb-0 fw-bold text-dark">${dayName}</h3>
                ${isToday ? '<span class="badge text-bg-primary" style="font-size: 0.6875rem;">Hari Ini</span>' : ''}
              </div>
              <span class="text-secondary" style="font-size: 0.725rem;">${courseCount} Matakuliah</span>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#jadwalModal" data-mode="tambah" data-hari="${dayNumber}" title="Tambah matakuliah hari ${dayName}">
            ${icons.plus} <span>Tambah</span>
          </button>
        </div>
        <div class="day-card-body">
          ${courseListHtml}
        </div>
      </div>
    </div>`;
  }).join('');
}

const jadwalModalScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var modalEl = document.getElementById('jadwalModal');
  if (!modalEl) return;
  var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  var form = document.getElementById('jadwal-form');
  var title = document.getElementById('jadwalModalLabel');
  var submitButton = document.getElementById('jf-submit');
  var tbody = document.getElementById('jadwal-rows');

  function refreshRows() {
    return fetch('/api/matakuliah/rows', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('Gagal memuat jadwal'); return r.json(); })
      .then(function (data) { tbody.innerHTML = data.html; });
  }

  modalEl.addEventListener('show.bs.modal', function (event) {
    var trigger = event.relatedTarget;
    var editing = trigger && trigger.getAttribute('data-mode') === 'edit';
    form.reset();
    document.getElementById('jf-id').value = '';
    if (editing) {
      title.textContent = 'Ubah Jadwal';
      submitButton.textContent = 'Perbarui';
      document.getElementById('jf-id').value = trigger.dataset.id;
      document.getElementById('jf-kode').value = trigger.dataset.kode;
      document.getElementById('jf-nama').value = trigger.dataset.nama;
      document.getElementById('jf-hari').value = trigger.dataset.hari;
      document.getElementById('jf-mulai').value = trigger.dataset.mulai;
      document.getElementById('jf-selesai').value = trigger.dataset.selesai;
      document.getElementById('jf-aktif').checked = trigger.dataset.aktif === '1';
    } else {
      var targetDay = (trigger && trigger.getAttribute('data-hari')) ? trigger.getAttribute('data-hari') : '1';
      var daySelect = document.getElementById('jf-hari');
      daySelect.value = targetDay;
      var selectedOption = daySelect.options[daySelect.selectedIndex];
      var dayName = selectedOption ? selectedOption.text : '';

      title.textContent = dayName ? 'Tambah Jadwal (' + dayName + ')' : 'Tambah Jadwal';
      submitButton.textContent = 'Simpan';
      document.getElementById('jf-mulai').value = '07:00';
      document.getElementById('jf-selesai').value = '08:40';
      document.getElementById('jf-aktif').checked = true;
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var id = document.getElementById('jf-id').value;
    var payload = {
      id: id,
      kode: document.getElementById('jf-kode').value.trim(),
      nama: document.getElementById('jf-nama').value.trim(),
      hari: document.getElementById('jf-hari').value,
      jam_mulai: document.getElementById('jf-mulai').value,
      jam_selesai: document.getElementById('jf-selesai').value,
      aktif: document.getElementById('jf-aktif').checked ? '1' : '0'
    };
    submitButton.disabled = true;
    fetch('/api/matakuliah', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.pesan || 'Gagal menyimpan jadwal');
        return refreshRows().then(function () {
          modal.hide();
          window.toast('success', id ? 'Jadwal diperbarui.' : 'Jadwal ditambahkan.');
        });
      })
      .catch(function (e) { window.toast('danger', e.message); })
      .finally(function () { submitButton.disabled = false; });
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('.btn-hapus-jadwal');
    if (!button) return;
    window.showConfirmModal({
      title: 'Hapus Jadwal Matakuliah',
      message: button.dataset.label || 'Hapus jadwal matakuliah ini?',
      confirmText: 'Ya, Hapus',
      onConfirm: function () {
        fetch('/api/matakuliah/hapus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id: button.dataset.id })
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (result) {
            if (!result.ok) throw new Error(result.data.pesan || 'Gagal menghapus jadwal');
            return refreshRows();
          })
          .then(function () { window.toast('success', 'Jadwal dihapus.'); })
          .catch(function (e) { window.toast('danger', e.message); });
      }
    });
  });
});
</script>`;

function jadwalModal() {
  var dayOptions = DAYS.map(function (name, index) {
    return '<option value="' + (index + 1) + '">' + name + '</option>';
  }).join('');
  return `<div class="modal fade" id="jadwalModal" tabindex="-1" aria-labelledby="jadwalModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5 fw-bold" id="jadwalModalLabel">Tambah Jadwal</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
      </div>
      <div class="modal-body">
        <form id="jadwal-form">
          <input type="hidden" name="id" id="jf-id">
          <div class="row g-3">
            <div class="col-md-4">
              <label class="form-label" for="jf-kode">Kode Matakuliah</label>
              <input class="form-control font-monospace" id="jf-kode" required placeholder="Contoh: IF101">
            </div>
            <div class="col-md-8">
              <label class="form-label" for="jf-nama">Nama Matakuliah</label>
              <input class="form-control" id="jf-nama" required placeholder="Contoh: Pemrograman Internet of Things">
            </div>
            <div class="col-md-3">
              <label class="form-label" for="jf-hari">Hari</label>
              <select class="form-select" id="jf-hari" required>${dayOptions}</select>
            </div>
            <div class="col-md-3">
              <label class="form-label" for="jf-mulai">Mulai (WIB)</label>
              <input class="form-control" id="jf-mulai" type="time" required>
            </div>
            <div class="col-md-3">
              <label class="form-label" for="jf-selesai">Selesai (WIB)</label>
              <input class="form-control" id="jf-selesai" type="time" required>
            </div>
            <div class="col-md-3 d-flex align-items-end">
              <div class="form-check pb-2">
                <input class="form-check-input" type="checkbox" id="jf-aktif">
                <label class="form-check-label fw-medium" for="jf-aktif">Jadwal Aktif</label>
              </div>
            </div>
          </div>
          <p class="text-secondary small mb-0 mt-3">Jika terdapat beberapa jadwal matakuliah aktif bersamaan, sistem secara otomatis memprioritaskan jadwal yang memiliki jam mulai paling awal.</p>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Batal</button>
        <button type="submit" form="jadwal-form" class="btn btn-primary" id="jf-submit">Simpan</button>
      </div>
    </div></div>
  </div>`;
}

export function renderSchedules(data) {
  return page(
    'Jadwal Matakuliah · Absensi RFID',
    `<div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
      <div>
        <h1 class="h3 mb-1">Jadwal Matakuliah</h1>
        <p class="text-secondary mb-0">Kelola jadwal perkuliahan per hari. Absensi RFID aktif otomatis mengikuti jadwal yang sedang berjalan.</p>
      </div>
      <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#jadwalModal" data-mode="tambah">
        ${icons.plus} <span>Tambah Jadwal</span>
      </button>
    </div>
    <div id="jadwal-rows" class="row g-4 row-cols-1 row-cols-md-2 row-cols-xl-3">
      ${renderScheduleRows(data.items)}
    </div>
    ${jadwalModal()}`,
    { script: jadwalModalScript },
  );
}

export function renderReportRows(records) {
  if (!records.length) {
    return '<tr><td colspan="6" class="text-center text-secondary py-5">Belum ada catatan riwayat absensi.</td></tr>';
  }
  return records
    .map(
      (r) => `<tr>
        <td class="ps-3 text-nowrap"><span class="small font-monospace text-secondary d-inline-flex align-items-center gap-1">${icons.clock} ${e(formatWIB(r.time))}</span></td>
        <td><span class="fw-semibold font-monospace">${e(r.nim)}</span></td>
        <td><div class="fw-medium text-dark">${e(r.name)}</div></td>
        <td><span class="badge text-bg-secondary">${e(r.session)}</span></td>
        <td><span class="small text-secondary font-monospace">${e(r.device)}</span></td>
        <td class="text-end pe-3"><div class="d-flex gap-1 justify-content-end">
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit-absen" data-bs-toggle="modal" data-bs-target="#absensiModal" data-id="${e(r.id)}" data-mahasiswa="${e(r.mahasiswaId)}" data-sesi="${e(r.sesiId)}" data-perangkat="${e(r.perangkatId)}" data-waktu="${e(r.time)}" title="Ubah">${icons.edit} <span>Ubah</span></button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-hapus-absen" data-id="${e(r.id)}" data-label="${e(`Hapus riwayat absen ${r.nim} — ${r.name} pada ${r.session}?`)}" title="Hapus">${icons.trash}</button>
        </div></td>
      </tr>`,
    )
    .join('');
}

const absensiModalScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var modalEl = document.getElementById('absensiModal');
  if (!modalEl) return;
  var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  var form = document.getElementById('absensi-form');
  var submitButton = document.getElementById('af-submit');
  var tbody = document.getElementById('absensi-rows');
  var filter = document.getElementById('matakuliah');
  var exportLink = document.getElementById('export-csv');
  var options = { mahasiswa: [], sesi: [], perangkat: [] };

  function fillSelect(id, items, selected) {
    var select = document.getElementById(id);
    select.innerHTML = items.map(function (item) {
      return '<option value="' + item.id + '"' + (String(item.id) === String(selected) ? ' selected' : '') + '>' + item.label.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</option>';
    }).join('');
  }

  function toLocalInput(rfc) {
    var d = new Date(new Date(rfc).getTime() + 7 * 3600000);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }

  function loadOptions() {
    return fetch('/api/absensi/options', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (data) { options = data; return data; });
  }

  function currentFilter() {
    var kind = document.getElementById('rekap-filter-by');
    var selected = document.getElementById('rekap-selected');
    var by = kind ? kind.value : 'matakuliah';
    var value = by === 'sesi' ? (selected ? selected.value : '') : (filter ? filter.value : '');
    return { by: value ? by : '', value: value };
  }

  function filterQuery() {
    var active = currentFilter();
    return active.value ? '?' + active.by + '=' + encodeURIComponent(active.value) : '';
  }

  function refreshRows() {
    return fetch('/api/absensi/rows' + filterQuery(), { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('Gagal memuat riwayat'); return r.json(); })
      .then(function (data) { tbody.innerHTML = data.html; });
  }

  if (filter) {
    filter.addEventListener('change', function () {
      var active = currentFilter();
      var query = filterQuery();
      history.replaceState(null, '', '/rekap' + query);
      if (exportLink) exportLink.href = '/rekap?csv=1' + (active.value ? '&' + active.by + '=' + encodeURIComponent(active.value) : '');
      refreshRows().catch(function (e) { window.toast('danger', e.message); });
    });
  }

  modalEl.addEventListener('show.bs.modal', function (event) {
    var trigger = event.relatedTarget;
    if (!trigger) return;
    var id = trigger.dataset.id;
    document.getElementById('af-id').value = id;
    loadOptions().then(function () {
      fillSelect('af-mahasiswa', options.mahasiswa, trigger.dataset.mahasiswa);
      fillSelect('af-sesi', options.sesi, trigger.dataset.sesi);
      fillSelect('af-perangkat', options.perangkat, trigger.dataset.perangkat);
      document.getElementById('af-waktu').value = toLocalInput(trigger.dataset.waktu);
    }).catch(function (e) { window.toast('danger', e.message); });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var payload = {
      id: document.getElementById('af-id').value,
      mahasiswa_id: document.getElementById('af-mahasiswa').value,
      sesi_id: document.getElementById('af-sesi').value,
      perangkat_id: document.getElementById('af-perangkat').value,
      waktu: new Date(document.getElementById('af-waktu').value + ':00+07:00').toISOString()
    };
    submitButton.disabled = true;
    fetch('/api/absensi/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.pesan || 'Gagal menyimpan');
        return refreshRows().then(function () { modal.hide(); window.toast('success', 'Riwayat absen diperbarui.'); });
      })
      .catch(function (e) { window.toast('danger', e.message); })
      .finally(function () { submitButton.disabled = false; });
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('.btn-hapus-absen');
    if (!button) return;
    window.showConfirmModal({
      title: 'Hapus Riwayat Absensi',
      message: button.dataset.label || 'Hapus riwayat presensi ini?',
      confirmText: 'Ya, Hapus',
      onConfirm: function () {
        fetch('/api/absensi/hapus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id: button.dataset.id })
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (result) {
            if (!result.ok) throw new Error(result.data.pesan || 'Gagal menghapus');
            return refreshRows();
          })
          .then(function () { window.toast('success', 'Riwayat absen dihapus.'); })
          .catch(function (e) { window.toast('danger', e.message); });
      }
    });
  });
});
</script>`;

function absensiModal() {
  return `<div class="modal fade" id="absensiModal" tabindex="-1" aria-labelledby="absensiModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5 fw-bold" id="absensiModalLabel">Ubah Riwayat Absen</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
      </div>
      <div class="modal-body">
        <form id="absensi-form">
          <input type="hidden" name="id" id="af-id">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label" for="af-mahasiswa">Mahasiswa</label>
              <select class="form-select" id="af-mahasiswa" required></select>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="af-sesi">Sesi / Matakuliah</label>
              <select class="form-select" id="af-sesi" required></select>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="af-perangkat">Reader RFID</label>
              <select class="form-select" id="af-perangkat" required></select>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="af-waktu">Waktu Presensi (WIB)</label>
              <input class="form-control" id="af-waktu" type="datetime-local" required>
            </div>
          </div>
          <p class="text-secondary small mb-0 mt-3">Satu mahasiswa hanya boleh tercatat satu kali absensi per sesi perkuliahan.</p>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Batal</button>
        <button type="submit" form="absensi-form" class="btn btn-primary" id="af-submit">Perbarui</button>
      </div>
    </div></div>
  </div>`;
}

export function renderReport(data) {
  const queryKey = data.filterBy === 'sesi' ? 'sesi' : 'matakuliah';
  const exportUrl = `/rekap?csv=1${data.selected ? `&amp;${queryKey}=${encodeURIComponent(data.selected)}` : ''}`;
  const options = data.matakuliah
    .map(
      (item) =>
        `<option value="${e(item.id)}"${
          String(data.selected) === String(item.id) ? ' selected' : ''
        }>${e(item.kode)} — ${e(item.nama)}</option>`,
    )
    .join('');

  return page(
    'Rekap Kehadiran · Absensi RFID',
    `<div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
      <div>
        <h1 class="h3 mb-1">Rekap Kehadiran</h1>
        <p class="text-secondary mb-0">Catatan riwayat presensi mahasiswa terintegrasi reader RFID.</p>
      </div>
      <a class="btn btn-outline-primary" id="export-csv" href="${exportUrl}">
        ${icons.download} <span>Ekspor CSV</span>
      </a>
    </div>
    <input type="hidden" id="rekap-filter-by" value="${e(data.filterBy)}"><input type="hidden" id="rekap-selected" value="${e(data.selected)}">
    <section class="card mb-4"><div class="card-body p-4">
      <div class="row g-3 align-items-end">
        <div class="col-md-6">
          <label class="form-label" for="matakuliah">Filter Berdasarkan Matakuliah</label>
          <select class="form-select" id="matakuliah" name="matakuliah">
            <option value="">Semua Matakuliah</option>
            ${options}
          </select>
        </div>
      </div>
    </div></section>
    <section class="card"><div class="card-body p-0">
      <div class="p-4 border-bottom border-light-subtle">
        <h2 class="h6 fw-bold mb-0">Log Presensi Mahasiswa</h2>
      </div>
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th class="ps-3">Waktu (WIB)</th><th>NIM</th><th>Nama Mahasiswa</th><th>Matakuliah</th><th>Reader</th><th class="text-end pe-3">Aksi</th></tr></thead>
        <tbody id="absensi-rows">${renderReportRows(data.records)}</tbody>
      </table></div>
    </div></section>
    ${absensiModal()}`,
    { script: absensiModalScript },
  );
}

const whatsappScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var badge = document.getElementById('wa-status');
  var qrImage = document.getElementById('wa-qr');
  var qrBox = document.getElementById('wa-qr-box');
  var detail = document.getElementById('wa-detail');
  var labels = {
    terhubung: 'Terhubung', 'menunggu-qr': 'Menunggu pemindaian QR',
    menyambung: 'Menyambung...', terputus: 'Terputus (mencoba lagi)',
    error: 'Error', nonaktif: 'Nonaktif'
  };
  var colors = {
    terhubung: 'text-bg-success', 'menunggu-qr': 'text-bg-warning',
    menyambung: 'text-bg-secondary', terputus: 'text-bg-danger',
    error: 'text-bg-danger', nonaktif: 'text-bg-secondary'
  };
  function render(s) {
    badge.textContent = labels[s.status] || s.status;
    badge.className = 'badge ' + (colors[s.status] || 'text-bg-secondary');
    if (s.qr) {
      qrImage.src = s.qr;
      qrBox.classList.remove('d-none');
    } else {
      qrBox.classList.add('d-none');
    }
    if (s.lastError) detail.textContent = 'Kendala terakhir: ' + s.lastError;
    if (s.connectedAt) detail.textContent = 'Terhubung sejak ' + new Date(s.connectedAt).toLocaleString('id-ID') + ' · terkirim: ' + s.sent + ' · gagal: ' + s.failed;
  }
  function poll() {
    fetch('/whatsapp/status', { headers: { 'Accept': 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () {});
  }
  poll();
  setInterval(poll, 5000);
});
</script>`;

export function renderWhatsApp(status) {
  const recipients = status.recipients.length
    ? status.recipients.map((n) => `<code class="code-uid">${e(n)}</code>`).join(' ')
    : '<span class="text-danger small">belum diatur (WA_NOTIFY_NUMBER)</span>';
  const events = status.events.length
    ? status.events.map((n) => `<code class="code-uid">${e(n)}</code>`).join(' ')
    : '-';

  return page(
    'Notifikasi WhatsApp · Absensi RFID',
    `<div class="mb-4">
      <h1 class="h3 mb-1">Notifikasi WhatsApp</h1>
      <p class="text-secondary mb-0">Kirim notifikasi kehadiran mahasiswa secara instan tanpa browser pihak ketiga via Baileys engine.</p>
    </div>
    <section class="card mb-4"><div class="card-body p-4">
      <div class="d-flex align-items-center gap-3 mb-2">
        <h2 class="h5 mb-0 fw-bold">Status Koneksi</h2>
        <span class="badge text-bg-secondary" id="wa-status">${e(status.status)}</span>
      </div>
      <p class="text-secondary small mb-3" id="wa-detail">${status.lastError ? `Kendala terakhir: ${e(status.lastError)}` : 'Memeriksa status gateway WhatsApp...'}</p>
      <div class="d-none p-4 rounded-3 bg-light border text-center" id="wa-qr-box">
        <p class="text-secondary small mb-3">Buka WhatsApp di ponsel &rarr; <strong>Perangkat tertaut</strong> &rarr; <strong>Tautkan perangkat</strong> lalu scan QR di bawah ini:</p>
        <img id="wa-qr" src="${e(status.qr)}" alt="QR WhatsApp" class="img-fluid border rounded-3 shadow-sm bg-white p-2" style="max-width: 280px">
      </div>
      <p class="text-secondary small mb-0 mt-3">Status koneksi diperbarui secara real-time tiap 5 detik.</p>
    </div></section>
    <section class="card"><div class="card-body p-4">
      <h2 class="h6 fw-bold mb-3">Parameter &amp; Konfigurasi Gateway</h2>
      <div class="row g-3">
        <div class="col-sm-6 col-lg-3">
          <div class="p-3 rounded-3 bg-light border border-light-subtle h-100">
            <span class="text-secondary small d-block mb-1">Pesan Dalam Antrean</span>
            <div class="h4 fw-bold text-dark mb-0 font-monospace">${e(status.queued)}</div>
          </div>
        </div>
        <div class="col-sm-6 col-lg-3">
          <div class="p-3 rounded-3 bg-light border border-light-subtle h-100">
            <span class="text-secondary small d-block mb-1">Terkirim / Gagal</span>
            <div class="h4 fw-bold text-dark mb-0 font-monospace">${e(status.sent)} / ${e(status.failed)}</div>
          </div>
        </div>
        <div class="col-sm-12 col-lg-6">
          <div class="p-3 rounded-3 bg-light border border-light-subtle h-100">
            <span class="text-secondary small d-block mb-1">Event Notifikasi Aktif</span>
            <div>${events}</div>
          </div>
        </div>
      </div>
      <div class="mt-4 pt-3 border-top border-light-subtle">
        <dl class="row mb-0 small">
          <dt class="col-sm-3 text-secondary">Target Presensi</dt>
          <dd class="col-sm-9 text-dark">Nomor WhatsApp milik mahasiswa yang bersangkutan (diambil dari database data mahasiswa).</dd>
          <dt class="col-sm-3 text-secondary">Penerima Event Tambahan</dt>
          <dd class="col-sm-9">${recipients}</dd>
        </dl>
      </div>
    </div></section>`,
    { script: whatsappScript },
  );
}

const enrollmentScript = `
<script>
document.addEventListener('DOMContentLoaded', function () {
  var panel = document.getElementById('enroll-progress');
  if (!panel) return;
  var perangkat = panel.getAttribute('data-perangkat');
  var expires = parseInt(panel.getAttribute('data-expires'), 10);
  var countdown = document.getElementById('enroll-countdown');
  var statusBox = document.getElementById('enroll-status');
  var statusText = document.getElementById('enroll-status-text');
  var successBox = document.getElementById('enroll-success');
  var expiredBox = document.getElementById('enroll-expired');
  var cancelButton = document.getElementById('enroll-cancel');
  var stopped = false;
  var polling = null;

  function tick() {
    var remaining = expires - Math.floor(Date.now() / 1000);
    if (remaining <= 0) { countdown.textContent = '00:00'; return; }
    countdown.textContent = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0');
  }
  function finish() {
    stopped = true;
    if (polling) clearInterval(polling);
    statusBox.classList.add('d-none');
    cancelButton.classList.add('d-none');
  }
  function poll() {
    if (stopped) return;
    fetch('/pendaftaran/status?perangkat_id=' + encodeURIComponent(perangkat), { headers: { 'Accept': 'application/json' } })
      .then(function (response) { if (!response.ok) throw new Error('network'); return response.json(); })
      .then(function (data) {
        if (data.status === 'success') {
          successBox.textContent = 'Kartu berhasil didaftarkan' + (data.nama ? ' untuk ' + data.nama : '') + (data.uid ? ' — UID: ' + data.uid : '');
          successBox.classList.remove('d-none');
          finish();
        } else if (data.status === 'expired' || data.status === 'idle') {
          expiredBox.classList.remove('d-none');
          finish();
        } else {
          statusText.textContent = 'Menunggu tap kartu pada reader… (sisa ' + data.sisa + ' dtk)';
        }
      })
      .catch(function () { statusText.textContent = 'Status belum dapat dihubungi. Mencoba lagi…'; });
  }
  tick();
  setInterval(tick, 1000);
  poll();
  polling = setInterval(poll, 1000);
});
</script>`;
