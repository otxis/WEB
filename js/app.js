const CAT_FALLBACK_URI = "data:image/svg+xml;utf8," + encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#0B0D0A"/>
    <path d="M 35 135 L 35 72 Q 35 65 42 72 L 54 84 L 74 84 L 86 72 Q 93 65 93 72 L 93 95 L 105 95 Q 130 95 148 118 Q 165 138 175 130 Q 186 120 180 96 Q 173 75 153 82 Q 136 88 142 106 Q 145 114 137 116 Q 128 116 126 102 Q 123 72 154 66 Q 186 62 192 98 Q 196 135 168 145 Q 140 152 115 145 L 48 145 Q 35 145 35 135 Z" fill="#78825D"/>
    <path d="M 46 98 Q 52 106 58 98" stroke="#0B0D0A" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M 70 98 Q 76 106 82 98" stroke="#0B0D0A" stroke-width="4.5" fill="none" stroke-linecap="round"/>
  </svg>
`);

// Ecosistema Oficial y Credenciales Globales
const OFFICIAL_REPO_URL = "https://github.com/otxis/WEB";
const OFFICIAL_PROD_URL = "https://otxis.github.io/WEB/";

const ADMIN_CC_EMAILS = ["proyectos.ginabustillo@gmail.com", "Dynatic.solution@gmail.com"];
const LEGACY_PERSIST_KEY = "diego_persistent_auth_v3";
const SESSION_STORAGE_KEY = "diego_session_v1";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const THEME_STORAGE_KEY = "diego_theme";

// Festivos Oficiales de Colombia (2026-2027) para cálculo exacto de días hábiles en obra civil
const COLOMBIA_HOLIDAYS = new Set([
  "2026-01-01","2026-01-12","2026-03-23","2026-04-02","2026-04-03","2026-05-01","2026-05-18",
  "2026-06-08","2026-06-15","2026-06-29","2026-07-20","2026-08-07","2026-08-17","2026-10-12",
  "2026-11-02","2026-11-16","2026-12-08","2026-12-25","2027-01-01","2027-01-11"
]);

let activeUser = null;
let activeProjectId = null;
let currentModule = 'feed';

let allProjects = [];
let rawProjectsList = [];
let currentProject = null;
let currentReports = [];
let currentDocs = [];
let currentScheduleMilestones = [];

let existingReportImages = [];
let removedImageIds = [];
let uploadedImagesBase64 = [];

let selectedPdfDataUrl = null;
let currentPdfBlobUrl = null;

let lightboxGalleryList = [];
let lightboxCurrentIndex = 0;
let currentZoom = 1;
let panX = 0;
let panY = 0;
let isDraggingImg = false;
let startDragX = 0;
let startDragY = 0;
let initialPinchDist = 0;
let initialPinchZoom = 1;
let lastTouchTapTime = 0;
let rafPending = false;
let lockoutTimerInterval = null;

// =========================================================================
// 1. ANIMACIÓN DE PATITAS DE GATO CAMINANDO (SIN SALTO ESTÁTICO)
// =========================================================================
function playPawLoader(onComplete) {
  const preloader = document.getElementById('preloader');
  if (!preloader) {
    if (onComplete) onComplete();
    return;
  }

  document.body.classList.add('preloader-lock');
  preloader.setAttribute('aria-hidden', 'false');
  preloader.classList.remove('loaded', 'run-paws');

  const paws = preloader.querySelectorAll('.paw');
  paws.forEach(p => {
    p.style.animation = 'none';
    p.style.opacity = '0';
    p.style.transform = 'scale(0.5) translateY(6px)';
  });

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      paws.forEach(p => { p.style.animation = ''; });
      preloader.classList.add('run-paws');
    });
  });

  let finished = false;
  const completeLoader = () => {
    if (finished) return;
    finished = true;
    preloader.classList.add('loaded');
    preloader.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('preloader-lock');
    if (onComplete) onComplete();
  };

  const sixthPaw = preloader.querySelector('.paw:nth-child(6)');
  if (sixthPaw) {
    sixthPaw.addEventListener('animationend', () => {
      setTimeout(completeLoader, 180);
    }, { once: true });
  }
  setTimeout(completeLoader, 1650);
}

// =========================================================================
// 3 & 4. MOTOR DE FONDOS DINÁMICOS ATMOSFÉRICOS (60 FPS) Y SWITCH iOS
// =========================================================================
let canvasParticles = [];
let canvasOrbs = [];

function initThemePreference() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
  applyThemeMode(savedTheme);
}

function applyThemeMode(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');

  const switchBtn = document.getElementById('ios-theme-switch-btn');
  const statusLabel = document.getElementById('theme-status-label');
  if (switchBtn) {
    switchBtn.setAttribute('aria-checked', isDark ? 'true' : 'false');
  }
  if (statusLabel) {
    statusLabel.textContent = isDark
      ? 'Modo Oscuro "Cielo Nocturno Estrellado" activo'
      : 'Modo Claro Institucional activo';
  }
}

function toggleThemeMode() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  applyThemeMode(current === 'dark' ? 'light' : 'dark');
}

function initAtmosphericCanvas() {
  const canvas = document.getElementById('atmospheric-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const resizeCanvas = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas, { passive: true });

  // Micropartículas estelares para Modo Oscuro
  canvasParticles = Array.from({ length: 75 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: Math.random() * 1.6 + 0.4,
    vx: (Math.random() - 0.2) * 0.18,
    vy: (Math.random() - 0.5) * 0.08,
    alpha: Math.random() * 0.75 + 0.2,
    phase: Math.random() * Math.PI * 2
  }));

  // Esferas orgánicas suaves para Modo Claro y Nebulosas en Modo Oscuro
  canvasOrbs = [
    { x: 0.2, y: 0.25, r: 280, vx: 0.00018, vy: 0.00012 },
    { x: 0.78, y: 0.65, r: 340, vx: -0.00015, vy: 0.00016 },
    { x: 0.5, y: 0.82, r: 260, vx: 0.00012, vy: -0.00014 }
  ];

  const renderFrame = () => {
    const w = canvas.width;
    const h = canvas.height;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    ctx.clearRect(0, 0, w, h);

    canvasOrbs.forEach((orb, idx) => {
      orb.x += orb.vx;
      orb.y += orb.vy;
      if (orb.x < 0.05 || orb.x > 0.95) orb.vx *= -1;
      if (orb.y < 0.05 || orb.y > 0.95) orb.vy *= -1;

      const gx = orb.x * w;
      const gy = orb.y * h;
      const grad = ctx.createRadialGradient(gx, gy, 10, gx, gy, orb.r);

      if (isDark) {
        grad.addColorStop(0, idx % 2 === 0 ? 'rgba(56, 98, 148, 0.11)' : 'rgba(59, 110, 76, 0.08)');
        grad.addColorStop(1, 'rgba(11, 15, 20, 0)');
      } else {
        grad.addColorStop(0, idx % 2 === 0 ? 'rgba(82, 148, 104, 0.08)' : 'rgba(200, 138, 107, 0.05)');
        grad.addColorStop(1, 'rgba(230, 238, 230, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, orb.r, 0, Math.PI * 2);
      ctx.fill();
    });

    if (isDark) {
      canvasParticles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.025;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;

        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(p.phase));
        ctx.fillStyle = `rgba(214, 228, 240, ${(p.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    requestAnimationFrame(renderFrame);
  };

  requestAnimationFrame(renderFrame);
}

// =========================================================================
// 6. SCROLL FLUIDO CON INERCIA INTELIGENTE
// =========================================================================
function initSmartScrollInertia() {
  const viewport = document.getElementById('main-viewport');
  if (!viewport) return;

  let lastScrollTop = 0;
  let lastScrollTime = performance.now();
  let inertiaTimeout = null;

  viewport.addEventListener('scroll', () => {
    const now = performance.now();
    const dt = Math.max(1, now - lastScrollTime);
    const dy = Math.abs(viewport.scrollTop - lastScrollTop);
    const velocity = dy / dt; // px/ms

    lastScrollTop = viewport.scrollTop;
    lastScrollTime = now;

    // Si el usuario ejecuta un desplazamiento rápido, desactivar amortiguación intermedia
    if (velocity > 2.2) {
      viewport.classList.add('fast-scroll');
    } else {
      viewport.classList.remove('fast-scroll');
    }

    clearTimeout(inertiaTimeout);
    inertiaTimeout = setTimeout(() => {
      viewport.classList.remove('fast-scroll');
    }, 180);
  }, { passive: true });
}

// =========================================================================
// SEGURIDAD NATIVA, SANITIZACIÓN Y CONTROL DE ENTRADAS
// =========================================================================
function escapeHtml(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
    .replace(/\//g, '&#x2F;');
}

function sanitizeSafeUrl(rawUrl, allowDataImage = true) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:application\/pdf;base64,/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function isHoneypotTriggered(id) {
  const el = document.getElementById(id);
  return Boolean(el && el.value.trim() !== '');
}

function isValidEmailFormat(email) {
  if (!email || email.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setFieldValidationState(inputId, errorId, errorMsg) {
  const input = document.getElementById(inputId);
  const errorEl = document.getElementById(errorId);
  if (!input || !errorEl) return;

  if (errorMsg) {
    input.setAttribute('aria-invalid', 'true');
    errorEl.textContent = errorMsg;
  } else {
    input.setAttribute('aria-invalid', 'false');
    errorEl.textContent = '';
  }
}

function togglePasswordVisibility(inputId, svgId) {
  const input = document.getElementById(inputId);
  const svg = document.getElementById(svgId);
  if (!input || !svg) return;

  if (input.type === 'password') {
    input.type = 'text';
    svg.innerHTML = `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`;
  } else {
    input.type = 'password';
    svg.innerHTML = `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
  }
}

function handleUserRoleInput(val) {
  const emailGroup = document.getElementById('login-email-group');
  const emailInput = document.getElementById('login-email');
  if (!emailGroup || !emailInput) return;

  const isAdmin = val.trim().toLowerCase() === 'admin';
  if (isAdmin) {
    emailGroup.classList.add('hidden');
    emailInput.disabled = true;
    emailInput.required = false;
    setFieldValidationState('login-email', 'login-email-error', '');
  } else {
    emailGroup.classList.remove('hidden');
    emailInput.disabled = false;
    emailInput.required = true;
  }
}

function showToast(message) {
  const toast = document.getElementById('toast-banner');
  if (!toast) return;
  toast.textContent = message;
  toast.style.display = 'block';
  setTimeout(() => {
    toast.style.display = 'none';
  }, 4200);
}

function checkBruteForceLockout() {
  const btn = document.getElementById('btn-login-submit');
  const lockoutUntil = parseInt(sessionStorage.getItem('diego_lockout_until') || '0', 10);
  const now = Date.now();

  if (lockoutUntil > now) {
    const remainingSecs = Math.ceil((lockoutUntil - now) / 1000);
    if (btn) {
      btn.disabled = true;
      btn.textContent = `Bloqueado (${remainingSecs}s)`;
    }
    setFieldValidationState('login-pass', 'login-pass-error', `Demasiados intentos. Espera ${remainingSecs} segundos.`);
    if (!lockoutTimerInterval) {
      lockoutTimerInterval = setInterval(checkBruteForceLockout, 1000);
    }
    return true;
  }

  if (lockoutTimerInterval) {
    clearInterval(lockoutTimerInterval);
    lockoutTimerInterval = null;
    sessionStorage.removeItem('diego_lockout_until');
    sessionStorage.setItem('diego_login_attempts', '0');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Iniciar Sesión';
    }
    setFieldValidationState('login-pass', 'login-pass-error', '');
  }
  return false;
}

function recordFailedLoginAttempt() {
  let attempts = parseInt(sessionStorage.getItem('diego_login_attempts') || '0', 10) + 1;
  sessionStorage.setItem('diego_login_attempts', String(attempts));

  if (attempts >= 5) {
    sessionStorage.setItem('diego_lockout_until', String(Date.now() + 30000));
    checkBruteForceLockout();
  } else {
    const restantes = 5 - attempts;
    setFieldValidationState('login-pass', 'login-pass-error', `Credenciales incorrectas. Intentos restantes: ${restantes}.`);
  }
}

function resetLoginAttempts() {
  sessionStorage.removeItem('diego_login_attempts');
  sessionStorage.removeItem('diego_lockout_until');
}

function cleanOrthographyRaw(text) {
  if (!text) return '';
  let clean = String(text).trim();
  const replacements = {
    '\\bimpermeabilizacion\\b': 'Impermeabilización',
    '\\bemchape\\b': 'Enchape',
    '\\bcimentacion\\b': 'Cimentación',
    '\\bmamposteria\\b': 'Mampostería',
    '\\binstalacion\\b': 'Instalación',
    '\\bremodelacion\\b': 'Remodelación',
    '\\bconstruccion\\b': 'Construcción',
    '\\bhidraulica\\b': 'Hidráulica',
    '\\belectrica\\b': 'Eléctrica',
    '\\bdia\\b': 'Día'
  };
  for (const [pattern, replacement] of Object.entries(replacements)) {
    clean = clean.replace(new RegExp(pattern, 'gi'), replacement);
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function formatOrthography(text) {
  return escapeHtml(cleanOrthographyRaw(text));
}

// =========================================================================
// SEGURIDAD DE SESIÓN (SIN ALMACENAMIENTO DE CREDENCIALES EN STORAGE)
// =========================================================================
function purgeLegacyStoredCredentials() {
  try {
    localStorage.removeItem(LEGACY_PERSIST_KEY);
    sessionStorage.removeItem(LEGACY_PERSIST_KEY);
  } catch (e) {}
}

function saveSessionState({ projectId, role, email }) {
  try {
    const safeSession = {
      projectId: projectId || null,
      role: String(role || '').trim(),
      email: String(email || '').trim(),
      timestamp: Date.now()
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeSession));
  } catch (e) {}
}

function getValidStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    const role = typeof parsed.role === 'string' ? parsed.role.trim() : '';
    const ts = Number(parsed.timestamp);
    const age = Date.now() - ts;
    if (!role || !Number.isFinite(ts) || age < 0 || age >= SESSION_TTL_MS) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    if (role.toLowerCase() !== 'admin' && !parsed.projectId) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return {
      projectId: parsed.projectId || null,
      role,
      email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
      timestamp: ts
    };
  } catch (e) {
    try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch (_) {}
    return null;
  }
}

function clearSessionState() {
  purgeLegacyStoredCredentials();
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (e) {}
}

function handleUnifiedProfileClick() {
  if (activeUser === 'Admin') {
    switchModule('users');
  } else {
    openSelfAccountModal();
  }
}

function openSelfAccountModal() {
  populateSelfProfileForm(rawProjectsList);
  const cb = document.getElementById('prof-habeas-consent');
  if (cb) cb.checked = false;
  const err = document.getElementById('prof-habeas-error');
  if (err) err.textContent = '';
  document.getElementById('modal-self-profile').classList.add('open');
}

// =========================================================================
// 10. AUTOMATIZACIÓN DE NOTIFICACIONES POR CORREO (CON URL OFICIAL)
// =========================================================================
function getLocalGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

async function sendWorkNotificationEmail({ actionLabel, summaryText, detailText }) {
  try {
    if (!currentProject) return;

    const greeting = getLocalGreeting();
    const clientEmail = (currentProject.client_email || '').trim();
    const recipientList = [clientEmail, ...ADMIN_CC_EMAILS].filter(Boolean).join(', ');

    const fullMessage = `${greeting}, ${currentProject.client_name || currentProject.code}:\n\n` +
      `Se ha registrado una nueva actualización en el proyecto "${currentProject.name}" (${actionLabel}):\n\n` +
      `• Resumen: ${summaryText}\n` +
      `• Extracto de bitácora: ${detailText}\n` +
      `• Fase actual: ${currentProject.current_phase || 'En ejecución'} (${Number(currentProject.actual_progress || 0).toFixed(1)}% de avance)\n\n` +
      `Enlace directo a la plataforma para validación:\n${OFFICIAL_PROD_URL}\n\n` +
      `Atentamente,\nB+ Arquitectura Estudio (proyectos.ginabustillo@gmail.com) & Dynatic Solutions SAS (Dynatic.solution@gmail.com)`;

    const serviceId = localStorage.getItem('diego_ejs_service') || '';
    const templateId = localStorage.getItem('diego_ejs_template') || '';
    const publicKey = localStorage.getItem('diego_ejs_key') || '';

    if (serviceId && templateId && publicKey) {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: {
            to_email: clientEmail || ADMIN_CC_EMAILS[0],
            cc_emails: ADMIN_CC_EMAILS.join(', '),
            greeting: greeting,
            client_name: currentProject.client_name || currentProject.code,
            project_name: currentProject.name,
            action_type: actionLabel,
            summary: summaryText,
            details: detailText,
            portal_url: OFFICIAL_PROD_URL,
            repo_url: OFFICIAL_REPO_URL,
            message: fullMessage
          }
        })
      });
      showToast(`✉️ Notificación enviada a ${recipientList}`);
    } else {
      showToast(`✔ Publicado. Notificación lista para: ${recipientList}`);
    }
  } catch (err) {}
}

function openEmailConfigModal() {
  document.getElementById('cfg-ejs-service').value = localStorage.getItem('diego_ejs_service') || '';
  document.getElementById('cfg-ejs-template').value = localStorage.getItem('diego_ejs_template') || '';
  document.getElementById('cfg-ejs-key').value = localStorage.getItem('diego_ejs_key') || '';
  document.getElementById('modal-email-config').classList.add('open');
}

function saveEmailConfig() {
  localStorage.setItem('diego_ejs_service', document.getElementById('cfg-ejs-service').value.trim());
  localStorage.setItem('diego_ejs_template', document.getElementById('cfg-ejs-template').value.trim());
  localStorage.setItem('diego_ejs_key', document.getElementById('cfg-ejs-key').value.trim());
  closeModal('modal-email-config');
  showToast('Configuración de correo guardada.');
}

// =========================================================================
// ARRANQUE Y RESTAURACIÓN AUTOMÁTICA DE SESIÓN
// =========================================================================
window.addEventListener('DOMContentLoaded', () => {
  initThemePreference();
  initAtmosphericCanvas();
  initGsapMotionSystem();
  playPawLoader();
  initSmartScrollInertia();
  checkBruteForceLockout();
  initLightboxEvents();
  initDragAndDropZones();
  restorePersistentSessionOnBoot();
  setupRealtimeSubscriptions();
});

// =========================================================================
// MOTOR DE ANIMACIONES GSAP + SCROLLTRIGGER (60 FPS, TRANSFORM & OPACITY)
// =========================================================================
let gsapMotionInitialized = false;
let activeCardTriggers = [];

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function initGsapMotionSystem() {
  if (gsapMotionInitialized || typeof gsap === 'undefined') return;
  if (typeof ScrollTrigger !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
  }
  gsapMotionInitialized = true;
}

function getActiveScrollContainer() {
  const viewport = document.getElementById('main-viewport');
  if (viewport && window.innerWidth > 820) {
    return viewport;
  }
  return window;
}

function animateProgressBar(barEl, targetPct) {
  if (!barEl) return;
  const clamped = Math.min(100, Math.max(0, Number(targetPct) || 0));
  barEl.style.width = `${clamped}%`;

  if (typeof gsap === 'undefined' || prefersReducedMotion() || clamped <= 0) {
    if (typeof gsap !== 'undefined') gsap.set(barEl, { clearProps: 'transform' });
    return;
  }

  gsap.killTweensOf(barEl);
  gsap.fromTo(
    barEl,
    { scaleX: 0 },
    {
      scaleX: 1,
      duration: 0.72,
      ease: 'power3.out',
      transformOrigin: 'left center',
      clearProps: 'transform'
    }
  );
}

function animateStaggeredCards(selector) {
  const cards = Array.from(document.querySelectorAll(selector));
  if (cards.length === 0) return;

  activeCardTriggers.forEach(t => t && typeof t.kill === 'function' && t.kill());
  activeCardTriggers = [];

  if (typeof gsap === 'undefined' || prefersReducedMotion()) {
    cards.forEach(c => {
      c.style.opacity = '';
      c.style.transform = '';
    });
    return;
  }

  if (typeof ScrollTrigger !== 'undefined') {
    gsap.set(cards, { opacity: 0, y: 18 });
    activeCardTriggers = ScrollTrigger.batch(cards, {
      scroller: getActiveScrollContainer(),
      start: 'top 94%',
      once: true,
      onEnter: (batch) => {
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power3.out',
          overwrite: true,
          clearProps: 'transform,opacity'
        });
      }
    });
    ScrollTrigger.refresh();
  } else {
    gsap.fromTo(
      cards,
      { opacity: 0, y: 16 },
      {
        opacity: 1,
        y: 0,
        duration: 0.45,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      }
    );
  }
}

async function restorePersistentSessionOnBoot() {
  purgeLegacyStoredCredentials();
  const savedSession = getValidStoredSession();
  if (!savedSession) {
    showLoginView();
    return;
  }
  activeUser = savedSession.role.toLowerCase() === 'admin' ? 'Admin' : savedSession.role;
  activeProjectId = savedSession.projectId || null;
  await enterAuthenticatedView();
}

function showLoginView() {
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('app-screen').style.display = 'none';
  handleUserRoleInput(document.getElementById('login-user').value);
}

async function enterAuthenticatedView() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = 'flex';
  document.getElementById('user-display-tag').textContent = activeUser.toUpperCase();
  document.getElementById('sidebar-user-name').textContent = activeUser.toUpperCase();
  document.getElementById('sidebar-user-role-hint').textContent = activeUser === 'Admin'
    ? 'Gestión de Usuarios y Obras'
    : 'Configuración y Accesibilidad';

  await loadProjects();
  switchModule(currentModule || 'feed');
}

async function handleLogin() {
  if (isHoneypotTriggered('hp-login')) return;
  if (checkBruteForceLockout()) return;

  const userRaw = document.getElementById('login-user').value.trim();
  const emailRaw = document.getElementById('login-email').value.trim();
  const passRaw = document.getElementById('login-pass').value.trim();
  const isAdminLogin = userRaw.toLowerCase() === 'admin';

  setFieldValidationState('login-user', 'login-user-error', '');
  setFieldValidationState('login-email', 'login-email-error', '');
  setFieldValidationState('login-pass', 'login-pass-error', '');
  const loginConsentEl = document.getElementById('login-habeas-consent');
  const loginConsentErr = document.getElementById('login-habeas-error');
  if (loginConsentErr) loginConsentErr.textContent = '';

  let hasValidationError = false;
  if (!userRaw || userRaw.length > 50 || /\s/.test(userRaw)) {
    setFieldValidationState('login-user', 'login-user-error', 'Ingresa un usuario válido sin espacios.');
    hasValidationError = true;
  }
  if (!isAdminLogin && !isValidEmailFormat(emailRaw)) {
    setFieldValidationState('login-email', 'login-email-error', 'Ingresa un correo electrónico válido.');
    hasValidationError = true;
  }
  if (!passRaw || passRaw.length > 64) {
    setFieldValidationState('login-pass', 'login-pass-error', 'Ingresa tu contraseña.');
    hasValidationError = true;
  }
  if (loginConsentEl && !loginConsentEl.checked) {
    if (loginConsentErr) loginConsentErr.textContent = 'Debes autorizar el tratamiento de datos personales (Ley 1581 de 2012) para continuar.';
    hasValidationError = true;
  }
  if (hasValidationError) return;

  const btn = document.getElementById('btn-login-submit');
  btn.disabled = true;
  btn.textContent = 'Verificando...';

  const { data: projects, error } = await dbFetchProjects();
  btn.disabled = false;
  btn.textContent = 'Iniciar Sesión';

  if (error) {
    setFieldValidationState('login-pass', 'login-pass-error', 'Error de conexión con el servidor.');
    return;
  }

  const list = projects || [];

  if (isAdminLogin) {
    const adminRow = list.find(p => p.code.toLowerCase() === 'admin');
    const expectedAdminPass = adminRow ? (adminRow.password || '1234') : '1234';
    if (passRaw !== expectedAdminPass) {
      recordFailedLoginAttempt();
      return;
    }
    resetLoginAttempts();
    activeUser = 'Admin';
    activeProjectId = adminRow ? adminRow.id : null;
    saveSessionState({ projectId: activeProjectId, role: 'Admin', email: '' });
    document.getElementById('login-pass').value = '';
    playPawLoader(() => {
      enterAuthenticatedView();
    });
    return;
  }

  const matchedAccount = list.find(p => p.code.toLowerCase() === userRaw.toLowerCase());
  const expectedPass = matchedAccount ? (matchedAccount.password || '1234') : null;

  if (!matchedAccount || passRaw !== expectedPass) {
    recordFailedLoginAttempt();
    return;
  }

  resetLoginAttempts();

  if (emailRaw && emailRaw !== matchedAccount.client_email) {
    await dbUpdateProject(matchedAccount.id, { client_email: emailRaw });
    matchedAccount.client_email = emailRaw;
  }

  activeUser = matchedAccount.code;
  activeProjectId = matchedAccount.id;
  saveSessionState({
    projectId: activeProjectId,
    role: activeUser,
    email: matchedAccount.client_email || emailRaw || ''
  });
  document.getElementById('login-pass').value = '';

  playPawLoader(() => {
    enterAuthenticatedView();
  });
}

function forceSessionInvalidation(reasonMsg) {
  activeUser = null;
  activeProjectId = null;
  clearSessionState();
  showLoginView();
  if (reasonMsg) {
    setFieldValidationState('login-pass', 'login-pass-error', reasonMsg);
  }
}

function handleLogout() {
  if (confirm('¿Deseas cerrar tu sesión actual?')) {
    forceSessionInvalidation('');
  }
}

// =========================================================================
// CARGA MULTITENANT DE PROYECTOS Y PERFIL
// =========================================================================
async function loadProjects() {
  const { data, error } = await dbFetchProjects(true);
  if (error) return;

  rawProjectsList = data || [];
  allProjects = rawProjectsList.filter(p => p.code.toLowerCase() !== 'admin');
  const prevSelectedId = currentProject ? currentProject.id : null;

  if (activeUser === 'Admin') {
    document.getElementById('admin-project-selector').style.display = 'flex';
    document.getElementById('btn-create-report').style.display = 'inline-flex';
    document.getElementById('btn-add-doc').style.display = 'inline-flex';
    document.getElementById('btn-edit-project').style.display = 'inline-flex';
    document.getElementById('nav-item-schedule').style.display = 'flex';

    const dropdown = document.getElementById('active-project-dropdown');
    dropdown.innerHTML = allProjects.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.code)} — ${escapeHtml(p.client_name)})</option>`).join('');

    currentProject = allProjects.find(p => p.id === prevSelectedId) || allProjects[0] || null;
    if (currentProject) dropdown.value = currentProject.id;
    renderUsersTable(rawProjectsList);
  } else {
    document.getElementById('admin-project-selector').style.display = 'none';
    document.getElementById('btn-create-report').style.display = 'none';
    document.getElementById('btn-add-doc').style.display = 'none';
    document.getElementById('btn-edit-project').style.display = 'none';
    document.getElementById('nav-item-schedule').style.display = 'none';

    const found = allProjects.find(p => p.id === activeProjectId || p.code.toLowerCase() === activeUser.toLowerCase());
    if (!found) {
      forceSessionInvalidation('Tu cuenta fue modificada por el administrador. Inicia sesión nuevamente.');
      return;
    }
    currentProject = found;
    activeUser = found.code;
    activeProjectId = found.id;
    document.getElementById('user-display-tag').textContent = activeUser.toUpperCase();
    document.getElementById('sidebar-user-name').textContent = activeUser.toUpperCase();
  }

  populateSelfProfileForm(rawProjectsList);
  renderHeaderDashboard();
  await loadActiveProjectData();
}

function changeActiveProject(projectId) {
  if (activeUser !== 'Admin') return;
  currentProject = allProjects.find(p => p.id === projectId) || null;
  renderHeaderDashboard();
  loadActiveProjectData();
}

function populateSelfProfileForm(rawList) {
  const codeInput = document.getElementById('prof-code');
  const emailInput = document.getElementById('prof-email');
  const passInput = document.getElementById('prof-pass');
  if (!codeInput || !emailInput || !passInput) return;

  if (activeUser === 'Admin') {
    const adminRow = (rawList || []).find(p => p.code.toLowerCase() === 'admin');
    codeInput.value = 'Admin';
    codeInput.disabled = true;
    emailInput.value = adminRow ? (adminRow.client_email || ADMIN_CC_EMAILS[0]) : ADMIN_CC_EMAILS[0];
    passInput.value = adminRow ? (adminRow.password || '1234') : '1234';
  } else if (currentProject) {
    codeInput.disabled = false;
    codeInput.value = currentProject.code || '';
    emailInput.value = currentProject.client_email || '';
    passInput.value = currentProject.password || '1234';
  }
}

async function saveSelfProfile() {
  if (isHoneypotTriggered('hp-profile')) return;

  const newCode = document.getElementById('prof-code').value.trim().replace(/\s+/g, '');
  const newEmail = document.getElementById('prof-email').value.trim();
  const newPass = document.getElementById('prof-pass').value.trim();

  setFieldValidationState('prof-code', 'prof-code-error', '');
  setFieldValidationState('prof-email', 'prof-email-error', '');
  setFieldValidationState('prof-pass', 'prof-pass-error', '');
  const profConsentEl = document.getElementById('prof-habeas-consent');
  const profConsentErr = document.getElementById('prof-habeas-error');
  if (profConsentErr) profConsentErr.textContent = '';

  let invalid = false;
  if (!newCode || newCode.length > 50) {
    setFieldValidationState('prof-code', 'prof-code-error', 'Usuario inválido.');
    invalid = true;
  }
  if (!isValidEmailFormat(newEmail)) {
    setFieldValidationState('prof-email', 'prof-email-error', 'Correo inválido.');
    invalid = true;
  }
  if (!newPass || newPass.length < 4 || newPass.length > 64) {
    setFieldValidationState('prof-pass', 'prof-pass-error', 'Mínimo 4 caracteres.');
    invalid = true;
  }
  if (profConsentEl && !profConsentEl.checked) {
    if (profConsentErr) profConsentErr.textContent = 'Autoriza el tratamiento de tus datos personales (Ley 1581 de 2012) antes de guardar.';
    invalid = true;
  }
  if (invalid) return;

  const btn = document.getElementById('btn-save-self-profile');
  btn.disabled = true;
  btn.textContent = 'Sincronizando...';

  if (activeUser === 'Admin') {
    const { data: existingAdmin } = await dbFindAdminProject();
    if (existingAdmin) {
      await dbUpdateProject(existingAdmin.id, {
        client_email: newEmail,
        password: newPass
      });
    } else {
      await dbCreateProject({
        code: 'Admin',
        name: 'Administración General DIEGO',
        client_name: 'Administrador',
        client_email: newEmail,
        password: newPass,
        actual_progress: 100,
        status: 'en_tiempo',
        current_phase: 'Dirección'
      });
    }
    btn.disabled = false;
    btn.textContent = 'Guardar Cambios';
    closeModal('modal-self-profile');
    showToast('✔ Credenciales de Administrador actualizadas.');
    await loadProjects();
    return;
  }

  if (!currentProject) {
    btn.disabled = false;
    btn.textContent = 'Guardar Cambios';
    return;
  }

  const { error } = await dbUpdateProject(currentProject.id, {
    code: newCode,
    client_email: newEmail,
    password: newPass
  });

  btn.disabled = false;
  btn.textContent = 'Guardar Cambios';

  if (error) {
    setFieldValidationState('prof-code', 'prof-code-error', 'Error: ' + error.message);
    return;
  }

  activeUser = newCode;
  document.getElementById('user-display-tag').textContent = newCode.toUpperCase();
  document.getElementById('sidebar-user-name').textContent = newCode.toUpperCase();
  closeModal('modal-self-profile');
  showToast('✔ Tus credenciales se sincronizaron en todos tus dispositivos.');
  await loadProjects();
}

function renderHeaderDashboard() {
  if (!currentProject) return;

  document.getElementById('dash-project-name').textContent = cleanOrthographyRaw(currentProject.name);
  document.getElementById('dash-project-desc').textContent = `Cliente: ${cleanOrthographyRaw(currentProject.client_name)} (${currentProject.client_email || 'Sin correo'}) — ${cleanOrthographyRaw(currentProject.address || 'Ubicación registrada')}`;

  const badge = document.getElementById('dash-health-badge');
  badge.className = `health-badge ${currentProject.status}`;
  badge.textContent = currentProject.status === 'en_tiempo' ? 'En Tiempo' : (currentProject.status === 'atencion' ? 'Atención Requerida' : 'Retraso');

  const actual = Number(currentProject.actual_progress || 0);
  document.getElementById('label-actual').textContent = `${actual.toFixed(1)}%`;
  animateProgressBar(document.getElementById('bar-actual'), actual);

  document.getElementById('dash-phase').textContent = cleanOrthographyRaw(currentProject.current_phase || 'En ejecución');
  document.getElementById('dash-milestone-date').textContent = currentProject.next_milestone_date
    ? new Date(currentProject.next_milestone_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Por definir';
}

async function loadActiveProjectData() {
  if (!currentProject) return;

  const { reportsRes, auditsRes, docsRes } = await dbFetchActiveProjectData(currentProject.id);

  currentReports = reportsRes.data || [];
  currentDocs = docsRes.data || [];

  filterReports();
  renderGalleryVaultByDate(currentReports);
  renderAudit(auditsRes.data || []);
  renderDocuments(currentDocs);
  await loadProjectScheduleMilestones();
}

// =========================================================================
// 7. MÓDULO CRONOGRAMA E HITOS AUTOMATIZADO (CELOXIS TIMELINE + COLOMBIA)
// =========================================================================
function getScheduleStorageKey() {
  return currentProject ? `diego_celoxis_schedule_${currentProject.id}` : 'diego_celoxis_default';
}

// Cálculo de días hábiles en Colombia excluyendo domingos y festivos nacionales
function calculateColombianWorkingDays(fromDateStr, toDateStr) {
  const start = new Date(fromDateStr + 'T00:00:00');
  const end = new Date(toDateStr + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;

  const invert = end < start;
  const cur = new Date(invert ? end : start);
  const target = new Date(invert ? start : end);
  let workingDays = 0;

  while (cur < target) {
    cur.setDate(cur.getDate() + 1);
    const dayOfWeek = cur.getDay(); // 0 = Domingo
    const iso = cur.toISOString().split('T')[0];
    if (dayOfWeek !== 0 && !COLOMBIA_HOLIDAYS.has(iso)) {
      workingDays++;
    }
  }
  return invert ? -workingDays : workingDays;
}

async function loadProjectScheduleMilestones() {
  if (!currentProject) return;
  currentScheduleMilestones = [];

  try {
    const cached = localStorage.getItem(getScheduleStorageKey());
    if (cached) {
      currentScheduleMilestones = JSON.parse(cached) || [];
    }
  } catch (e) {
    currentScheduleMilestones = [];
  }

  renderScheduleModule();
}

async function persistScheduleMilestones(milestones) {
  currentScheduleMilestones = milestones;
  try {
    localStorage.setItem(getScheduleStorageKey(), JSON.stringify(milestones));
  } catch (e) {}
}

function normalizeDateString(rawVal) {
  if (!rawVal) return new Date().toISOString().split('T')[0];
  if (typeof rawVal === 'number') {
    const utcDays = Math.floor(rawVal - 25569);
    const dateObj = new Date(utcDays * 86400 * 1000);
    if (!isNaN(dateObj.getTime())) return dateObj.toISOString().split('T')[0];
  }
  const str = String(rawVal).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
  return new Date().toISOString().split('T')[0];
}

function parseRawScheduleRows(rowsArray) {
  if (!Array.isArray(rowsArray) || rowsArray.length === 0) return [];
  const result = [];

  rowsArray.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return;
    const keys = Object.keys(row);
    const findCol = (patterns) => {
      const foundKey = keys.find(k => patterns.some(p => k.toLowerCase().includes(p)));
      return foundKey ? row[foundKey] : undefined;
    };

    const rawId = findCol(['id', 'cod', 'item', 'nro']) ?? (idx + 1);
    const rawTask = findCol(['actividad', 'hito', 'tarea', 'nombre', 'task', 'fase']) ?? row[keys[1]] ?? row[keys[0]];
    const rawDur = findCol(['duracion', 'duración', 'dias', 'días', 'dur']) ?? '';
    const rawStart = findCol(['inicio', 'start', 'desde', 'comienzo']) ?? '';
    const rawEnd = findCol(['fin', 'end', 'entrega', 'limite', 'hasta']) ?? '';
    const rawPred = findCol(['predecesora', 'pred', 'dep']) ?? '-';
    const rawCrit = findCol(['critica', 'crítica', 'ruta', 'holgura']) ?? '';
    const rawPct = findCol(['porcentaje', 'esperado', 'avance', 'progreso', '%', 'pct', 'real']) ?? 0;

    const taskName = cleanOrthographyRaw(String(rawTask || '').trim());
    if (!taskName || taskName.toLowerCase() === 'actividad' || taskName.toLowerCase() === 'hito / tarea') return;

    const startDate = normalizeDateString(rawStart || rawEnd);
    const endDate = normalizeDateString(rawEnd || rawStart);

    let durNum = parseInt(String(rawDur).replace(/[^0-9]/g, ''), 10);
    if (isNaN(durNum)) {
      durNum = Math.max(0, Math.round((new Date(endDate) - new Date(startDate)) / 86400000));
    }

    let pctNum = parseFloat(String(rawPct ?? '0').replace('%', '').replace(',', '.').trim());
    if (isNaN(pctNum)) pctNum = 0;
    if (pctNum > 0 && pctNum <= 1 && String(rawPct).indexOf('%') === -1) pctNum *= 100;
    pctNum = Math.min(100, Math.max(0, Number(pctNum.toFixed(1))));

    const critStr = String(rawCrit).toLowerCase().trim();
    const isCritical = critStr === 'si' || critStr === 'sí' || critStr === 'true' || critStr === '1' || critStr === '0' || critStr.includes('crit');
    const isMilestone = durNum === 0 || String(rawId).toUpperCase().startsWith('M') || taskName.toLowerCase().includes('acta') || taskName.toLowerCase().includes('entrega');

    result.push({
      uid: `act_${Date.now()}_${idx}`,
      codeId: String(rawId || idx + 1).trim(),
      task: taskName.slice(0, 140),
      duration: durNum,
      startDate,
      endDate,
      predecessor: String(rawPred || '-').trim(),
      isCritical,
      isMilestone,
      expectedPct: pctNum
    });
  });

  return result;
}

function parseCsvFallback(csvText) {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, ''));
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map(c => c.trim().replace(/^"|"$/g, ''));
    const obj = {};
    headers.forEach((h, idx) => { obj[h || `col_${idx}`] = cols[idx] || ''; });
    rows.push(obj);
  }
  return parseRawScheduleRows(rows);
}

function handleScheduleFileSelect(files) {
  if (!files || files.length === 0) return;
  const file = files[0];
  const label = document.getElementById('schedule-drop-label');
  label.textContent = `⏳ Analizando cronograma de obra: ${file.name}...`;

  const isCsv = file.name.toLowerCase().endsWith('.csv');
  const reader = new FileReader();

  reader.onload = async (e) => {
    try {
      let parsedMilestones = [];
      if (!isCsv && window.XLSX) {
        const data = new Uint8Array(e.target.result);
        const workbook = window.XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.SheetNames[0];
        const jsonRows = window.XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
        parsedMilestones = parseRawScheduleRows(jsonRows);
      } else {
        const textContent = typeof e.target.result === 'string'
          ? e.target.result
          : new TextDecoder('utf-8').decode(e.target.result);
        parsedMilestones = parseCsvFallback(textContent);
      }

      if (parsedMilestones.length === 0) {
        label.textContent = '⚠️ No se detectaron filas válidas. Verifica las columnas del archivo.';
        return;
      }

      await persistScheduleMilestones(parsedMilestones);
      label.textContent = `✔ Cronograma activo: ${file.name} (${parsedMilestones.length} actividades/hitos)`;
      renderScheduleModule();
      showToast(`✔ ${parsedMilestones.length} actividades y ruta crítica procesadas.`);
    } catch (err) {
      label.textContent = '⚠️ Error al procesar el archivo. Asegúrate de usar un formato .xlsx o .csv válido.';
    }
  };

  if (isCsv) {
    reader.readAsText(file, 'UTF-8');
  } else {
    reader.readAsArrayBuffer(file);
  }
}

function evaluateMilestoneStatus(ms) {
  const todayIso = new Date().toISOString().split('T')[0];
  const today = new Date(todayIso + 'T00:00:00');
  const end = new Date((ms.endDate || todayIso) + 'T00:00:00');
  const start = new Date((ms.startDate || ms.endDate || todayIso) + 'T00:00:00');

  const diffCalendarDays = Math.ceil((end.getTime() - today.getTime()) / 86400000);
  const workingDaysLeft = calculateColombianWorkingDays(todayIso, ms.endDate || todayIso);
  const pct = Number(ms.expectedPct || 0);

  let timeElapsedRatio = 0;
  const totalSpan = end.getTime() - start.getTime();
  if (totalSpan > 0) {
    timeElapsedRatio = Math.min(100, Math.max(0, ((today.getTime() - start.getTime()) / totalSpan) * 100));
  }

  // Reglas estrictas Celoxis:
  // 1. Atrasado: Fecha fin rebasada sin alcanzar el 100%
  if (diffCalendarDays < 0 && pct < 100) {
    return { code: 'atrasado', label: 'Atrasado', diffCalendarDays, workingDaysLeft };
  }
  // 2. En riesgo: Faltan 5 días o menos y progreso < 75%
  if (diffCalendarDays >= 0 && diffCalendarDays <= 5 && pct < 75) {
    return { code: 'en_riesgo', label: 'En riesgo', diffCalendarDays, workingDaysLeft };
  }
  // 3. A tiempo: Avance real cubre la fecha actual
  if (pct >= timeElapsedRatio || pct >= 75 || diffCalendarDays > 5) {
    return { code: 'a_tiempo', label: 'A tiempo', diffCalendarDays, workingDaysLeft };
  }
  return { code: 'en_riesgo', label: 'En riesgo', diffCalendarDays, workingDaysLeft };
}

function renderScheduleModule() {
  const tbody = document.getElementById('schedule-table-body');
  const track = document.getElementById('celoxis-timeline-track');
  const nextTitle = document.getElementById('sched-next-title');
  const nextDays = document.getElementById('sched-next-days');
  const nextPct = document.getElementById('sched-next-pct');
  const nextBar = document.getElementById('sched-next-bar');
  const totalHeadline = document.getElementById('sched-total-headline');
  const totalSummary = document.getElementById('sched-total-summary');
  const totalPct = document.getElementById('sched-total-pct');
  const totalBar = document.getElementById('sched-total-bar');

  if (!tbody || !track) return;

  if (!currentScheduleMilestones || currentScheduleMilestones.length === 0) {
    nextTitle.textContent = 'Sin hitos registrados';
    nextDays.textContent = 'Importa un Excel o carga el ejemplo Piscina Barú';
    nextPct.textContent = '0%';
    nextBar.style.width = '0%';
    totalHeadline.textContent = '0.0% Completado';
    totalSummary.textContent = '0 actividades activas';
    totalPct.textContent = '0%';
    totalBar.style.width = '0%';
    track.innerHTML = `<div style="text-align:center; color:var(--text-muted); font-size:13px; padding:18px;">Importa un cronograma o pulsa "Cargar Ejemplo Piscina Barú" para visualizar la línea de tiempo con el marcador HOY.</div>`;
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:var(--text-muted); padding:26px;">No se ha importado ningún cronograma para esta obra todavía.</td></tr>`;
    return;
  }

  const sorted = [...currentScheduleMilestones].sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  // Tarjeta 1: Hito Próximo en Calendario (con días hábiles de Colombia)
  const byEnd = [...currentScheduleMilestones].sort((a, b) => (a.endDate || '').localeCompare(b.endDate || ''));
  const upcoming = byEnd.find(m => Number(m.expectedPct) < 100) || byEnd[byEnd.length - 1];
  const upEval = evaluateMilestoneStatus(upcoming);

  nextTitle.textContent = `${upcoming.codeId}: ${upcoming.task}`;
  nextDays.textContent = upEval.workingDaysLeft < 0
    ? `Venció hace ${Math.abs(upEval.workingDaysLeft)} día(s) hábiles en Colombia (${upcoming.endDate}) • ${upEval.label}`
    : `${upEval.workingDaysLeft} día(s) hábiles restantes en Colombia (Entrega: ${upcoming.endDate}) • ${upEval.label}`;
  nextPct.textContent = `${upcoming.expectedPct.toFixed(1)}%`;
  animateProgressBar(nextBar, upcoming.expectedPct);

  // Tarjeta 2: Avance Total Ponderado por duración
  let weightedSum = 0;
  let totalWeight = 0;
  sorted.forEach(item => {
    const w = Math.max(1, Number(item.duration || 1));
    weightedSum += Number(item.expectedPct || 0) * w;
    totalWeight += w;
  });
  const weightedAvg = totalWeight > 0 ? (weightedSum / totalWeight) : 0;
  const critCount = sorted.filter(m => m.isCritical).length;

  totalHeadline.textContent = `${weightedAvg.toFixed(1)}% Avance Global`;
  totalSummary.textContent = `${sorted.length} actividades (${critCount} en Ruta Crítica)`;
  totalPct.textContent = `${weightedAvg.toFixed(1)}%`;
  animateProgressBar(totalBar, weightedAvg);

  // Renderizado del Diagrama Celoxis Timeline con Línea Vertical "HOY"
  const minTime = Math.min(...sorted.map(m => new Date(m.startDate + 'T00:00:00').getTime()));
  const maxTime = Math.max(...sorted.map(m => new Date(m.endDate + 'T23:59:59').getTime()));
  const totalSpanMs = Math.max(86400000 * 5, maxTime - minTime);
  const nowMs = Date.now();
  const todayPct = Math.min(98, Math.max(2, ((nowMs - minTime) / totalSpanMs) * 100));
  const todayLabelStr = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });

  const rowsTimelineHtml = sorted.map(ms => {
    const st = evaluateMilestoneStatus(ms);
    const sMs = new Date(ms.startDate + 'T00:00:00').getTime();
    const eMs = new Date(ms.endDate + 'T23:59:59').getTime();
    const leftPct = Math.min(96, Math.max(0, ((sMs - minTime) / totalSpanMs) * 100));
    const widthPct = Math.min(100 - leftPct, Math.max(4, ((eMs - sMs) / totalSpanMs) * 100));

    if (ms.isMilestone) {
      return `
        <div class="celoxis-row">
          <div class="celoxis-row-label" title="${escapeHtml(ms.task)}"><strong>◆ ${escapeHtml(ms.codeId)}:</strong> ${escapeHtml(ms.task)}</div>
          <div class="celoxis-bar-lane">
            <div class="celoxis-milestone-diamond" style="left:${leftPct}%;">
              <span class="diamond-glyph">◆</span>
              <span>${escapeHtml(ms.codeId)}: ${escapeHtml(ms.task)} — ${escapeHtml(ms.endDate)}</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="celoxis-row">
        <div class="celoxis-row-label" title="${escapeHtml(ms.task)}">${escapeHtml(ms.codeId)}. ${escapeHtml(ms.task)}</div>
        <div class="celoxis-bar-lane">
          <div class="celoxis-task-bar ${ms.isCritical ? 'critical-path' : ''}" style="left:${leftPct}%; width:${widthPct}%;" title="Ruta Crítica: ${ms.isCritical ? 'SÍ (Holgura 0d)' : 'No'}">
            <div class="celoxis-bar-fill ${st.code}" style="width:${Math.max(12, ms.expectedPct)}%;"></div>
            <span>${ms.expectedPct.toFixed(0)}%</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  track.innerHTML = `
    <div class="celoxis-today-line" style="left: calc(220px + (100% - 220px) * ${Number(todayPct) / 100});">
      <span class="celoxis-today-tag">HOY • ${escapeHtml(todayLabelStr)}</span>
    </div>
    ${rowsTimelineHtml}
  `;

  // Tabla detallada
  tbody.innerHTML = sorted.map(ms => {
    const st = evaluateMilestoneStatus(ms);
    return `
      <tr>
        <td><strong>${escapeHtml(ms.codeId)}</strong></td>
        <td>${ms.isMilestone ? '◆ ' : ''}<strong>${escapeHtml(ms.task)}</strong></td>
        <td>${escapeHtml(String(Number(ms.duration || 0)))}d</td>
        <td>${escapeHtml(ms.startDate)} → ${escapeHtml(ms.endDate)}</td>
        <td><code>${escapeHtml(ms.predecessor)}</code></td>
        <td>${ms.isCritical ? '<span class="schedule-status-pill atrasado">Crítica (0d)</span>' : '<span style="font-size:11.5px; color:var(--text-muted);">Holgura libre</span>'}</td>
        <td><strong>${escapeHtml(Number(ms.expectedPct || 0).toFixed(1))}%</strong></td>
        <td><span class="schedule-status-pill ${escapeHtml(st.code)}">${escapeHtml(st.label)}</span></td>
        <td>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value="${escapeHtml(String(Number(ms.expectedPct || 0)))}"
            style="width:95px; accent-color:var(--brand-emerald); cursor:pointer;"
            aria-label="Ajustar avance de ${escapeHtml(ms.task)}"
            onchange="updateSingleMilestonePct('${escapeHtml(ms.uid)}', this.value)"
          >
        </td>
      </tr>
    `;
  }).join('');
}

async function updateSingleMilestonePct(uid, newVal) {
  const target = currentScheduleMilestones.find(m => m.uid === uid);
  if (!target) return;
  target.expectedPct = Math.min(100, Math.max(0, parseFloat(newVal || 0)));
  await persistScheduleMilestones(currentScheduleMilestones);
  renderScheduleModule();
}

// Cargar ejemplo real de Dynatic Solutions SAS ("Adecuación Piscina Barú - Cambio de Enchape")
async function loadBaruPoolSampleSchedule() {
  const sampleBaru = [
    { uid: 'b1', codeId: 'A1', task: 'Demolición y retiro de enchape antiguo en Piscina Barú', duration: 6, startDate: '2026-10-18', endDate: '2026-10-25', predecessor: '-', isCritical: true, isMilestone: false, expectedPct: 100 },
    { uid: 'b2', codeId: 'A2', task: 'Repello estructural e impermeabilización bicomponente Sika', duration: 8, startDate: '2026-10-26', endDate: '2026-11-04', predecessor: 'A1', isCritical: true, isMilestone: false, expectedPct: 68 },
    { uid: 'b3', codeId: 'A3', task: 'Pruebas hidrostáticas de estanqueidad y redes hidráulicas', duration: 4, startDate: '2026-11-05', endDate: '2026-11-10', predecessor: 'A2', isCritical: false, isMilestone: false, expectedPct: 25 },
    { uid: 'b4', codeId: 'A4', task: 'Instalación de nuevo enchape vítreo y boquilla epóxica', duration: 15, startDate: '2026-11-11', endDate: '2026-11-30', predecessor: 'A3', isCritical: true, isMilestone: false, expectedPct: 0 },
    { uid: 'b5', codeId: 'A5', task: 'Adecuación de borde atérmico e iluminación subacuática LED', duration: 5, startDate: '2026-12-01', endDate: '2026-12-06', predecessor: 'A4', isCritical: true, isMilestone: false, expectedPct: 0 },
    { uid: 'b6', codeId: 'M1', task: 'Acta de entrega de obra — Adecuación Piscina Barú', duration: 0, startDate: '2026-12-07', endDate: '2026-12-07', predecessor: 'A5', isCritical: true, isMilestone: true, expectedPct: 0 }
  ];
  await persistScheduleMilestones(sampleBaru);
  renderScheduleModule();
  showToast('✔ Cronograma "Adecuación Piscina Barú - Cambio de Enchape" cargado.');
}

async function syncScheduleToHeader() {
  if (!currentProject || !currentScheduleMilestones || currentScheduleMilestones.length === 0) {
    showToast('Importa primero un cronograma o carga el ejemplo Piscina Barú.');
    return;
  }

  const sorted = [...currentScheduleMilestones].sort((a, b) => (a.endDate || '').localeCompare(b.endDate || ''));
  const upcoming = sorted.find(m => Number(m.expectedPct) < 100) || sorted[sorted.length - 1];
  const finalMilestone = sorted[sorted.length - 1];

  let weightedSum = 0;
  let totalWeight = 0;
  sorted.forEach(item => {
    const w = Math.max(1, Number(item.duration || 1));
    weightedSum += Number(item.expectedPct || 0) * w;
    totalWeight += w;
  });
  const weightedAvg = Number((totalWeight > 0 ? (weightedSum / totalWeight) : 0).toFixed(1));

  const hasDelayed = sorted.some(m => evaluateMilestoneStatus(m).code === 'atrasado');
  const hasRisk = sorted.some(m => evaluateMilestoneStatus(m).code === 'en_riesgo');
  const newStatus = hasDelayed ? 'retraso' : (hasRisk ? 'atencion' : 'en_tiempo');

  await dbUpdateProject(currentProject.id, {
    actual_progress: weightedAvg,
    current_phase: upcoming.task,
    next_milestone_date: finalMilestone.endDate || null,
    status: newStatus
  });

  showToast(`✔ Cabecera sincronizada: ${weightedAvg}% de avance global.`);
  await loadProjects();
}

function downloadSampleScheduleCsv() {
  const sampleContent = [
    'ID,Actividad,Duración,Fecha Inicio,Fecha Fin,Predecesora,Ruta Crítica,Porcentaje Esperado',
    'A1,Demolición y retiro de enchape antiguo Piscina Barú,6,2026-10-18,2026-10-25,-,SI,100',
    'A2,Repello e impermeabilización bicomponente,8,2026-10-26,2026-11-04,A1,SI,68',
    'A3,Pruebas hidrostáticas y tuberías de retorno,4,2026-11-05,2026-11-10,A2,NO,25',
    'A4,Instalación de nuevo enchape y boquilla epóxica,15,2026-11-11,2026-11-30,A3,SI,0',
    'M1,Acta de entrega de obra — 07-dic-2026,0,2026-12-07,2026-12-07,A4,SI,0'
  ].join('\n');

  const blob = new Blob([sampleContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cronograma_piscina_baru_dynatic.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// =========================================================================
// 9. INFORMES DE OBRA CON ÁLBUM APILADO TIPO iPHONE
// =========================================================================
function renderReports(items) {
  const feed = document.getElementById('feed-timeline');
  if (!items || items.length === 0) {
    feed.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text-muted);">No se encontraron informes para los criterios seleccionados.</div>`;
    return;
  }

  feed.innerHTML = items.map(rep => {
    const dateObj = rep.report_date
      ? new Date(rep.report_date + 'T12:00:00')
      : new Date(rep.created_at);
    const fechaFormateada = dateObj.toLocaleDateString('es-ES', {
      day: '2-digit', month: 'short', year: 'numeric'
    });

    const tieneHora = rep.day_label && (rep.day_label.includes(':') || rep.day_label.includes('m'));
    const horaCreacion = tieneHora
      ? escapeHtml(rep.day_label)
      : new Date(rep.created_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    const fechaUnicaLabel = `📅 ${escapeHtml(fechaFormateada)} • ${escapeHtml(horaCreacion)}`;
    const categoriaLimpia = formatOrthography(rep.category || 'General');
    const tituloLimpio = formatOrthography(rep.title || '');
    const descLimpia = formatOrthography(rep.description || '');

    const yaVisto = Boolean(rep.client_seen_at);
    const vistoTexto = yaVisto
      ? `✔ Visto confirmado el ${escapeHtml(new Date(rep.client_seen_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }))}`
      : 'Pendiente de confirmación de lectura';

    const disableSeenBtn = (activeUser !== 'Admin' && yaVisto) ? 'disabled' : '';

    const adminActions = activeUser === 'Admin'
      ? `<div style="display:flex; gap:8px;">
          <button class="btn-neu" style="padding:6px 12px; min-height:40px; font-size:12px;" onclick="openEditReportModal('${escapeHtml(rep.id)}')">✎ Editar</button>
          <button class="btn-neu btn-neu-danger" style="padding:6px 12px; min-height:40px; font-size:12px;" onclick="deleteReport('${escapeHtml(rep.id)}')">🗑️ Eliminar</button>
         </div>`
      : '';

    const imgs = Array.isArray(rep.report_images) ? rep.report_images : [];
    let albumStackHtml = '';
    if (imgs.length > 0) {
      const total = imgs.length;
      const badgeLabel = total === 1 ? '1 foto' : `+${total} fotos`;
      const safeImg2 = imgs[2] ? sanitizeSafeUrl(imgs[2].image_url) : '';
      const safeImg1 = imgs[1] ? sanitizeSafeUrl(imgs[1].image_url) : '';
      const safeImg0 = imgs[0] ? sanitizeSafeUrl(imgs[0].image_url) : '';
      const layer3 = safeImg2 ? `<div class="ios-stack-layer layer-3"><img src="${escapeHtml(safeImg2)}" loading="lazy" decoding="async" alt=""></div>` : '';
      const layer2 = safeImg1 ? `<div class="ios-stack-layer layer-2"><img src="${escapeHtml(safeImg1)}" loading="lazy" decoding="async" alt=""></div>` : '';
      const layer1 = `<div class="ios-stack-layer layer-1"><img src="${escapeHtml(safeImg0)}" loading="lazy" decoding="async" alt="Portada del álbum: ${tituloLimpio}"></div>`;

      albumStackHtml = `
        <div class="ios-album-stack-wrapper">
          <button type="button" class="ios-album-stack" onclick="openReportAlbumLightbox('${escapeHtml(rep.id)}', 0)" aria-label="Abrir álbum de ${total} fotografías del informe ${tituloLimpio}">
            ${layer3}
            ${layer2}
            ${layer1}
            <span class="ios-stack-badge">📷 ${badgeLabel}</span>
          </button>
        </div>
      `;
    }

    const comments = Array.isArray(rep.comments) ? rep.comments : [];
    const commentsHtml = comments.map(c => `
      <div class="comment-pill">
        <strong>${escapeHtml(c.author)}:</strong> ${formatOrthography(c.text)}
        <span style="float:right; font-size:11px; color:var(--text-muted);">${escapeHtml(c.date || '')}</span>
      </div>
    `).join('');

    return `
      <article class="report-card breeze-card">
        <div class="card-top">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="card-date">${fechaUnicaLabel}</span>
            <span class="tag-category">${categoriaLimpia}</span>
          </div>
          ${adminActions}
        </div>

        <div class="report-title">${tituloLimpio}</div>
        <div class="report-desc">${descLimpia}</div>
        ${albumStackHtml}

        <div class="interaction-bar">
          <button class="btn-neu ${yaVisto ? 'active' : ''}" ${disableSeenBtn} onclick="toggleSeenStatus('${escapeHtml(rep.id)}')">
            ${yaVisto ? '✔ VISTO CONFIRMADO' : '👁️ MARCAR COMO VISTO'}
          </button>
          <span style="font-size:12px; color:var(--text-body); font-weight:600;">${vistoTexto}</span>
        </div>

        <div class="comments-box-neu">
          <div style="font-size:12.5px; font-weight:800; color:var(--text-title);">💬 Comentarios (${comments.length})</div>
          ${commentsHtml || '<div style="font-size:12px; color:var(--text-muted); margin-top:4px;">Sin comentarios todavía.</div>'}
          <div style="display:flex; gap:10px; margin-top:12px; flex-wrap:wrap;">
            <input type="text" id="comm-input-${escapeHtml(rep.id)}" class="neu-input" style="flex:1; min-width:180px;" maxlength="500" aria-label="Escribir un comentario">
            <button class="btn-neu btn-neu-primary" onclick="addComment('${escapeHtml(rep.id)}')">Enviar</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  animateStaggeredCards('#feed-timeline .report-card');
}

function openReportAlbumLightbox(reportId, startIndex = 0) {
  const rep = currentReports.find(r => r.id === reportId);
  if (!rep || !Array.isArray(rep.report_images) || rep.report_images.length === 0) return;

  const dateObj = rep.report_date ? new Date(rep.report_date + 'T12:00:00') : new Date(rep.created_at);
  const fechaFormateada = dateObj.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  const titleClean = cleanOrthographyRaw(rep.title || 'Informe');

  const list = rep.report_images.map((img, idx) => ({
    url: img.image_url,
    caption: `${titleClean} (${fechaFormateada}) — Foto ${idx + 1}`
  }));

  openLightboxGallery(list, startIndex);
}

function filterReports() {
  const q = (document.getElementById('feed-search')?.value || '').toLowerCase().trim();
  const filterDate = document.getElementById('feed-search-date')?.value || '';

  const filtered = currentReports.filter(r => {
    const repDateIso = r.report_date || (r.created_at ? r.created_at.split('T')[0] : '');
    const repDateFormatted = repDateIso
      ? new Date(repDateIso + 'T12:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).toLowerCase()
      : '';

    const matchesDatePicker = !filterDate || repDateIso === filterDate;
    const matchesText = !q ||
      (r.title || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.category || '').toLowerCase().includes(q) ||
      repDateIso.includes(q) ||
      repDateFormatted.includes(q);

    return matchesDatePicker && matchesText;
  });

  renderReports(filtered);
}

function clearDateSearch() {
  document.getElementById('feed-search-date').value = '';
  document.getElementById('feed-search').value = '';
  filterReports();
}

async function toggleSeenStatus(reportId) {
  const report = currentReports.find(r => r.id === reportId);
  if (!report) return;
  if (report.client_seen_at && activeUser !== 'Admin') return;

  const nuevoEstado = report.client_seen_at ? null : new Date().toISOString();
  await dbUpdateDailyReport(reportId, { client_seen_at: nuevoEstado });
  loadActiveProjectData();
}

async function addComment(reportId) {
  const input = document.getElementById(`comm-input-${reportId}`);
  if (!input) return;
  const val = input.value.trim();
  if (!val || val.length > 500) return;

  const report = currentReports.find(r => r.id === reportId);
  const comments = Array.isArray(report.comments) ? [...report.comments] : [];
  comments.push({
    author: activeUser,
    text: cleanOrthographyRaw(val),
    date: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  });

  await dbUpdateDailyReport(reportId, { comments });
  input.value = '';
  loadActiveProjectData();
}

function openCreateReportModal() {
  document.getElementById('modal-report-heading').textContent = 'Publicar Informe de Obra';
  document.getElementById('form-rep-editing-id').value = '';
  document.getElementById('form-rep-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('form-rep-cat').value = '';
  document.getElementById('form-rep-title').value = '';
  document.getElementById('form-rep-desc').value = '';
  existingReportImages = [];
  removedImageIds = [];
  uploadedImagesBase64 = [];
  renderPreviews();
  document.getElementById('modal-report').classList.add('open');
}

function openEditReportModal(reportId) {
  if (activeUser !== 'Admin') return;
  const rep = currentReports.find(r => r.id === reportId);
  if (!rep) return;

  document.getElementById('modal-report-heading').textContent = 'Editar Informe de Obra';
  document.getElementById('form-rep-editing-id').value = rep.id;
  document.getElementById('form-rep-date').value = rep.report_date || new Date(rep.created_at).toISOString().split('T')[0];
  document.getElementById('form-rep-cat').value = cleanOrthographyRaw(rep.category || '');
  document.getElementById('form-rep-title').value = cleanOrthographyRaw(rep.title || '');
  document.getElementById('form-rep-desc').value = cleanOrthographyRaw(rep.description || '');

  existingReportImages = (rep.report_images || []).map(img => ({ id: img.id, url: img.image_url }));
  removedImageIds = [];
  uploadedImagesBase64 = [];
  renderPreviews();
  document.getElementById('modal-report').classList.add('open');
}

function renderPreviews() {
  const wrap = document.getElementById('rep-img-previews');
  const existingHtml = existingReportImages.map(img => `
    <div class="preview-wrap" title="Imagen guardada">
      <img src="${escapeHtml(sanitizeSafeUrl(img.url))}" alt="Previsualización existente">
      <button type="button" style="position:absolute;top:-6px;right:-6px;background:var(--status-danger);color:#fff;border:none;border-radius:50%;width:22px;height:22px;cursor:pointer;font-weight:bold;" onclick="removeExistingImg('${escapeHtml(img.id)}')" aria-label="Eliminar foto existente">✕</button>
    </div>
  `).join('');

  const newHtml = uploadedImagesBase64.map((src, i) => `
    <div class="preview-wrap" title="Nueva imagen">
      <img src="${escapeHtml(sanitizeSafeUrl(src))}" alt="Previsualización nueva">
      <button type="button" style="position:absolute;top:-6px;right:-6px;background:var(--status-danger);color:#fff;border:none;border-radius:50%;width:22px;height:22px;cursor:pointer;font-weight:bold;" onclick="removeImgPreview(${Number(i)})" aria-label="Descartar foto nueva">✕</button>
    </div>
  `).join('');

  wrap.innerHTML = existingHtml + newHtml;
}

function removeExistingImg(imgId) {
  removedImageIds.push(imgId);
  existingReportImages = existingReportImages.filter(img => img.id !== imgId);
  renderPreviews();
}

function removeImgPreview(i) {
  uploadedImagesBase64.splice(i, 1);
  renderPreviews();
}

async function submitDailyReport() {
  if (!currentProject || activeUser !== 'Admin') return;
  if (isHoneypotTriggered('hp-report')) return;

  const editingId = document.getElementById('form-rep-editing-id').value;
  const report_date = document.getElementById('form-rep-date').value || new Date().toISOString().split('T')[0];
  const category = cleanOrthographyRaw(document.getElementById('form-rep-cat').value.trim().slice(0, 80) || 'General');
  const title = cleanOrthographyRaw(document.getElementById('form-rep-title').value.trim().slice(0, 160));
  const description = cleanOrthographyRaw(document.getElementById('form-rep-desc').value.trim().slice(0, 3000));
  const currentTimeStr = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  if (!title || !description) {
    alert('Completa el título y la descripción del informe.');
    return;
  }

  const btn = document.getElementById('btn-submit-rep');
  btn.textContent = 'Guardando...';
  btn.disabled = true;

  if (editingId) {
    const { error } = await dbUpdateDailyReport(editingId, { report_date, category, title, description });

    if (!error) {
      if (removedImageIds.length > 0) {
        await dbDeleteReportImages(removedImageIds);
      }
      if (uploadedImagesBase64.length > 0) {
        const newImgs = uploadedImagesBase64.map(uri => ({
          report_id: editingId,
          image_url: uri,
          zone: category
        }));
        await dbInsertReportImages(newImgs);
      }
    }
  } else {
    const { data: rep, error } = await dbCreateDailyReport({
      project_id: currentProject.id,
      day_label: currentTimeStr,
      category,
      title,
      description,
      report_date
    });

    if (!error && rep) {
      if (uploadedImagesBase64.length > 0) {
        const imgs = uploadedImagesBase64.map(uri => ({
          report_id: rep.id,
          image_url: uri,
          zone: category
        }));
        await dbInsertReportImages(imgs);
      }

      const auditSummary = `Se publicó el informe "${title}" (${category} — ${report_date}).`;
      await dbInsertAuditLog({
        project_id: currentProject.id,
        author_name: activeUser,
        action_type: 'nuevo_informe',
        description: auditSummary
      });

      sendWorkNotificationEmail({
        actionLabel: `Nuevo Informe de Obra (${category})`,
        summaryText: `${title} — Fecha: ${report_date}`,
        detailText: description
      });
    }
  }

  btn.textContent = 'Guardar Informe';
  btn.disabled = false;
  closeModal('modal-report');
  existingReportImages = [];
  removedImageIds = [];
  uploadedImagesBase64 = [];
  renderPreviews();
  loadActiveProjectData();
}

async function deleteReport(reportId) {
  if (activeUser !== 'Admin') return;
  if (!confirm('¿Deseas eliminar este informe y sus fotografías asociadas?')) return;
  await dbDeleteDailyReport(reportId);
  loadActiveProjectData();
}

// =========================================================================
// 9. BAÚL DE GALERÍA GENERAL (CUADRÍCULA EXPANDIDA POR FECHAS)
// =========================================================================
let vaultFlatGallery = [];

function renderGalleryVaultByDate(reports) {
  const container = document.getElementById('gallery-vault-container');
  const groupsByDate = {};
  vaultFlatGallery = [];

  reports.forEach(rep => {
    if (!rep.report_images || rep.report_images.length === 0) return;

    const dateKey = rep.report_date || new Date(rep.created_at).toISOString().split('T')[0];
    const dateObj = new Date(dateKey + 'T12:00:00');
    const formattedDate = dateObj.toLocaleDateString('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    if (!groupsByDate[dateKey]) {
      groupsByDate[dateKey] = {
        label: formatOrthography(formattedDate),
        rawLabel: cleanOrthographyRaw(formattedDate),
        images: []
      };
    }

    rep.report_images.forEach(img => {
      groupsByDate[dateKey].images.push({
        url: img.image_url,
        title: cleanOrthographyRaw(rep.title),
        category: cleanOrthographyRaw(rep.category || 'General'),
        dateLabel: cleanOrthographyRaw(formattedDate)
      });
    });
  });

  const sortedKeys = Object.keys(groupsByDate).sort((a, b) => b.localeCompare(a));

  if (sortedKeys.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:36px; color:var(--text-muted);">No hay fotografías registradas en el Baúl de Galería todavía.</div>`;
    return;
  }

  sortedKeys.forEach(key => {
    groupsByDate[key].images.forEach(item => {
      item.globalIndex = vaultFlatGallery.length;
      vaultFlatGallery.push({
        url: item.url,
        caption: `${item.category} — ${item.dateLabel}`
      });
    });
  });

  container.innerHTML = sortedKeys.map(key => {
    const group = groupsByDate[key];
    return `
      <div class="vault-date-group breeze-card">
        <div class="vault-date-header">
          <div class="vault-date-title">📅 ${escapeHtml(group.label)}</div>
          <span class="vault-date-count">${Number(group.images.length)} ${group.images.length === 1 ? 'fotografía' : 'fotografías'}</span>
        </div>
        <div class="photo-grid" style="margin-bottom:0;">
          ${group.images.map(item => `
            <button type="button" class="photo-thumb-btn" onclick="openVaultLightbox(${Number(item.globalIndex)})" aria-label="Ampliar fotografía de ${escapeHtml(item.category)}">
              <img src="${escapeHtml(sanitizeSafeUrl(item.url))}" loading="lazy" decoding="async" alt="${escapeHtml(item.category)}">
              <span style="position:absolute; bottom:10px; left:10px; background:rgba(30,38,29,0.84); color:#fff; font-size:10.5px; font-weight:700; padding:4px 9px; border-radius:8px; pointer-events:none;">${escapeHtml(item.category)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function openVaultLightbox(index) {
  if (!vaultFlatGallery || vaultFlatGallery.length === 0) return;
  openLightboxGallery(vaultFlatGallery, index);
}

// BITÁCORA
function renderAudit(entries) {
  const list = document.getElementById('audit-list');
  if (!entries || entries.length === 0) {
    list.innerHTML = `<div style="font-size:13px; color:var(--text-muted); padding:24px; text-align:center;">La bitácora registrará automáticamente cada vez que se publique un informe o documento PDF.</div>`;
    return;
  }

  list.innerHTML = entries.map(ent => {
    const badgeText = ent.action_type === 'nuevo_informe' ? '📋 INFORME PUBLICADO' : '📄 DOCUMENTO PUBLICADO';
    const logDateText = new Date(ent.log_date).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
    return `
      <div class="audit-entry breeze-card">
        <div class="audit-meta">
          <span><strong>${escapeHtml(badgeText)}</strong> • Por ${escapeHtml(ent.author_name)}</span>
          <span>${escapeHtml(logDateText)}</span>
        </div>
        <div class="audit-title">${formatOrthography(ent.description)}</div>
      </div>
    `;
  }).join('');
}

// CENTRO DOCUMENTAL CON BLOB URL
function pdfDataUrlToBlobUrl(fileUrl) {
  const safe = sanitizeSafeUrl(fileUrl, false);
  if (!safe) return '';
  if (!safe.startsWith('data:')) return safe;
  const parts = safe.split(',');
  const byteString = atob(parts[1]);
  const ab = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    ab[i] = byteString.charCodeAt(i);
  }
  const blob = new Blob([ab], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

function previewPdfDocument(docId) {
  const doc = currentDocs.find(d => d.id === docId);
  if (!doc || !doc.file_url) return;

  if (currentPdfBlobUrl) {
    URL.revokeObjectURL(currentPdfBlobUrl);
    currentPdfBlobUrl = null;
  }
  currentPdfBlobUrl = pdfDataUrlToBlobUrl(doc.file_url);

  const isMobile = window.innerWidth <= 820 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  if (isMobile) {
    window.open(currentPdfBlobUrl, '_blank', 'noopener');
    return;
  }

  document.getElementById('pdf-preview-title').textContent = `Vista Previa — ${cleanOrthographyRaw(doc.title)}`;
  document.getElementById('pdf-native-open-btn').href = currentPdfBlobUrl;
  document.getElementById('pdf-preview-frame').setAttribute('data', currentPdfBlobUrl);
  document.getElementById('modal-pdf-preview').classList.add('open');
}

function closePdfPreview() {
  document.getElementById('modal-pdf-preview').classList.remove('open');
  document.getElementById('pdf-preview-frame').removeAttribute('data');
  if (currentPdfBlobUrl) {
    URL.revokeObjectURL(currentPdfBlobUrl);
    currentPdfBlobUrl = null;
  }
}

function downloadPdfDocument(docId, idx) {
  const doc = currentDocs.find(d => d.id === docId);
  if (!doc || !doc.file_url) return;

  const blobUrl = pdfDataUrlToBlobUrl(doc.file_url);
  const cleanFileName = (doc.title || `documento_${idx + 1}`).replace(/[^a-zA-Z0-9_\-\.]/g, '_') + '.pdf';

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = cleanFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(blobUrl), 6000);
}

function renderDocuments(docs) {
  const tbody = document.getElementById('docs-table-body');
  if (!docs || docs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">No hay archivos PDF cargados en este proyecto.</td></tr>`;
    return;
  }

  tbody.innerHTML = docs.map((d, idx) => {
    const adminBtns = activeUser === 'Admin'
      ? `<button class="btn-neu" style="padding:6px 10px; min-height:38px; font-size:11.5px; margin-left:6px;" onclick="openEditDocModal('${escapeHtml(d.id)}')">✎ Editar</button>
         <button class="btn-neu btn-neu-danger" style="padding:6px 10px; min-height:38px; font-size:11.5px; margin-left:6px;" onclick="deleteDocument('${escapeHtml(d.id)}')">🗑️</button>`
      : '';

    return `
      <tr>
        <td><strong>📄 ${formatOrthography(d.title)}</strong></td>
        <td><span class="tag-category">${escapeHtml((d.category || 'Plano').toUpperCase())}</span></td>
        <td>${escapeHtml(d.version)}</td>
        <td>${escapeHtml(new Date(d.uploaded_at).toLocaleDateString('es-ES'))}</td>
        <td style="white-space:nowrap;">
          <button class="btn-neu btn-neu-primary" style="padding:6px 12px; min-height:38px; font-size:11.5px; margin-right:6px;" onclick="previewPdfDocument('${escapeHtml(d.id)}')">👁️ Vista Previa</button>
          <button class="btn-neu" style="padding:6px 12px; min-height:38px; font-size:11.5px;" onclick="downloadPdfDocument('${escapeHtml(d.id)}', ${Number(idx)})">⬇ Descargar</button>
          ${adminBtns}
        </td>
      </tr>
    `;
  }).join('');
}

function openCreateDocModal() {
  document.getElementById('modal-doc-heading').textContent = 'Subir Archivo PDF Oficial';
  document.getElementById('form-doc-editing-id').value = '';
  document.getElementById('form-doc-title').value = '';
  document.getElementById('form-doc-cat').value = 'Plano';
  document.getElementById('form-doc-ver').value = 'v1.0';
  selectedPdfDataUrl = null;
  document.getElementById('pdf-dropzone-label').textContent = '📄 Seleccionar o arrastrar archivo .PDF';
  document.getElementById('modal-doc').classList.add('open');
}

function openEditDocModal(docId) {
  if (activeUser !== 'Admin') return;
  const doc = currentDocs.find(d => d.id === docId);
  if (!doc) return;

  document.getElementById('modal-doc-heading').textContent = 'Editar Documento PDF';
  document.getElementById('form-doc-editing-id').value = doc.id;
  document.getElementById('form-doc-title').value = cleanOrthographyRaw(doc.title || '');
  document.getElementById('form-doc-cat').value = doc.category || 'Plano';
  document.getElementById('form-doc-ver').value = doc.version || 'v1.0';
  selectedPdfDataUrl = doc.file_url;
  document.getElementById('pdf-dropzone-label').textContent = '✔ Archivo PDF actual conservado';
  document.getElementById('modal-doc').classList.add('open');
}

async function submitDocument() {
  if (!currentProject || activeUser !== 'Admin') return;
  if (isHoneypotTriggered('hp-doc')) return;

  const editingId = document.getElementById('form-doc-editing-id').value;
  const title = cleanOrthographyRaw(document.getElementById('form-doc-title').value.trim().slice(0, 150));
  const category = document.getElementById('form-doc-cat').value;
  const version = document.getElementById('form-doc-ver').value.trim().slice(0, 20) || 'v1.0';

  if (!title || !selectedPdfDataUrl) {
    alert('Escribe el título y selecciona un archivo PDF.');
    return;
  }

  const btn = document.getElementById('btn-submit-doc');
  btn.textContent = 'Guardando...';
  btn.disabled = true;

  if (editingId) {
    await dbUpdateProjectDocument(editingId, { title, category, version, file_url: selectedPdfDataUrl });
  } else {
    const { error } = await dbCreateProjectDocument({
      project_id: currentProject.id,
      title,
      category,
      version,
      file_url: selectedPdfDataUrl
    });

    if (!error) {
      const auditDocDesc = `Se publicó el documento PDF "${title}" (${category.toUpperCase()} — ${version}).`;
      await dbInsertAuditLog({
        project_id: currentProject.id,
        author_name: activeUser,
        action_type: 'nuevo_documento',
        description: auditDocDesc
      });

      sendWorkNotificationEmail({
        actionLabel: `Nuevo Documento Oficial (${category})`,
        summaryText: `${title} — Versión ${version}`,
        detailText: auditDocDesc
      });
    }
  }

  btn.textContent = 'Guardar Documento';
  btn.disabled = false;
  closeModal('modal-doc');
  loadActiveProjectData();
}

async function deleteDocument(docId) {
  if (activeUser !== 'Admin') return;
  if (!confirm('¿Deseas eliminar este documento PDF?')) return;
  await dbDeleteProjectDocument(docId);
  loadActiveProjectData();
}

// GESTIÓN TOTAL DE USUARIOS (ADMIN)
function renderUsersTable(rawList) {
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;

  const adminRowData = (rawList || []).find(p => p.code.toLowerCase() === 'admin');
  const adminPass = adminRowData ? (adminRowData.password || '1234') : '1234';
  const adminEmail = adminRowData ? (adminRowData.client_email || ADMIN_CC_EMAILS[0]) : ADMIN_CC_EMAILS[0];

  const adminRow = `
    <tr>
      <td><strong>🔑 Admin</strong></td>
      <td><code>${escapeHtml(adminPass)}</code></td>
      <td>${escapeHtml(adminEmail)}</td>
      <td>Dirección General</td>
      <td>Todos los proyectos</td>
      <td>
        <button class="btn-neu" style="padding:6px 10px; min-height:38px; font-size:11.5px;" onclick="openSelfAccountModal()">✎ Editar Clave / Tema</button>
      </td>
    </tr>
  `;

  const clientRows = allProjects.map(p => `
    <tr>
      <td><strong>👤 ${escapeHtml(p.code)}</strong></td>
      <td><code>${escapeHtml(p.password || '1234')}</code></td>
      <td>${escapeHtml(p.client_email || 'Sin correo')}</td>
      <td>${escapeHtml(p.client_name)}</td>
      <td>${escapeHtml(p.name)}</td>
      <td style="white-space:nowrap;">
        <button class="btn-neu" style="padding:6px 10px; min-height:38px; font-size:11.5px;" onclick="openUserModal('${escapeHtml(p.id)}')">✎ Editar</button>
        <button class="btn-neu btn-neu-danger" style="padding:6px 10px; min-height:38px; font-size:11.5px; margin-left:6px;" onclick="deleteUserAccount('${escapeHtml(p.id)}', '${escapeHtml(p.code)}')">🗑️ Eliminar</button>
      </td>
    </tr>
  `).join('');

  tbody.innerHTML = adminRow + clientRows;
}

function openUserModal(projectId = null) {
  if (activeUser !== 'Admin') return;
  if (projectId) {
    const proj = allProjects.find(p => p.id === projectId);
    if (!proj) return;
    document.getElementById('modal-user-heading').textContent = 'Modificar Usuario y Proyecto';
    document.getElementById('form-user-editing-id').value = proj.id;
    document.getElementById('form-user-code').value = proj.code || '';
    document.getElementById('form-user-pass').value = proj.password || '1234';
    document.getElementById('form-user-email').value = proj.client_email || '';
    document.getElementById('form-user-client').value = cleanOrthographyRaw(proj.client_name || '');
    document.getElementById('form-user-project').value = cleanOrthographyRaw(proj.name || '');
    document.getElementById('form-user-address').value = cleanOrthographyRaw(proj.address || '');
  } else {
    document.getElementById('modal-user-heading').textContent = 'Añadir Usuario';
    document.getElementById('form-user-editing-id').value = '';
    document.getElementById('form-user-code').value = `Cliente${allProjects.length + 1}`;
    document.getElementById('form-user-pass').value = '1234';
    document.getElementById('form-user-email').value = '';
    document.getElementById('form-user-client').value = '';
    document.getElementById('form-user-project').value = '';
    document.getElementById('form-user-address').value = '';
  }
  const userCb = document.getElementById('user-habeas-consent');
  if (userCb) userCb.checked = false;
  document.getElementById('modal-user').classList.add('open');
}

async function saveUserAccount() {
  if (activeUser !== 'Admin') return;
  if (isHoneypotTriggered('hp-user')) return;

  const editingId = document.getElementById('form-user-editing-id').value;
  const code = document.getElementById('form-user-code').value.trim().replace(/\s+/g, '').slice(0, 50);
  const password = document.getElementById('form-user-pass').value.trim().slice(0, 64) || '1234';
  const client_email = document.getElementById('form-user-email').value.trim().slice(0, 120);
  const client_name = cleanOrthographyRaw(document.getElementById('form-user-client').value.trim().slice(0, 120));
  const name = cleanOrthographyRaw(document.getElementById('form-user-project').value.trim().slice(0, 140));
  const address = cleanOrthographyRaw(document.getElementById('form-user-address').value.trim().slice(0, 180));

  const userConsentEl = document.getElementById('user-habeas-consent');
  if (userConsentEl && !userConsentEl.checked) {
    alert('Confirma la autorización de tratamiento de datos personales (Ley 1581 de 2012) antes de guardar.');
    return;
  }

  if (!code || !client_name || !name || !isValidEmailFormat(client_email)) {
    alert('Completa todos los campos requeridos con un correo válido.');
    return;
  }

  const btn = document.getElementById('btn-submit-user');
  btn.textContent = 'Guardando...';
  btn.disabled = true;

  const payload = { code, password, client_email, client_name, name, address };

  let errorObj = null;
  if (editingId) {
    const { error } = await dbUpdateProject(editingId, payload);
    errorObj = error;
  } else {
    const { error } = await dbCreateProject({
      ...payload,
      actual_progress: 0,
      status: 'en_tiempo',
      current_phase: 'Inicio de Obra'
    });
    errorObj = error;
  }

  btn.textContent = 'Guardar Usuario';
  btn.disabled = false;

  if (errorObj) {
    alert('Aviso al guardar usuario: ' + errorObj.message);
    return;
  }

  closeModal('modal-user');
  showToast('✔ Usuario sincronizado en Supabase.');
  await loadProjects();
}

async function deleteUserAccount(projectId, code) {
  if (activeUser !== 'Admin') return;
  if (!confirm(`¿Deseas eliminar al usuario "${code}" y todos los informes de su proyecto?`)) return;
  await dbDeleteProject(projectId);
  if (currentProject && currentProject.id === projectId) currentProject = null;
  await loadProjects();
}

function openEditProjectModal() {
  if (!currentProject || activeUser !== 'Admin') return;

  document.getElementById('edit-proj-name').value = cleanOrthographyRaw(currentProject.name || '');
  document.getElementById('edit-proj-client').value = cleanOrthographyRaw(currentProject.client_name || '');
  document.getElementById('edit-proj-address').value = cleanOrthographyRaw(currentProject.address || '');

  const prog = Number(currentProject.actual_progress || 0);
  document.getElementById('edit-proj-progress').value = prog;
  document.getElementById('edit-proj-progress-val').textContent = prog + '%';

  document.getElementById('edit-proj-phase').value = cleanOrthographyRaw(currentProject.current_phase || '');
  document.getElementById('edit-proj-status').value = currentProject.status || 'en_tiempo';
  document.getElementById('edit-proj-date').value = currentProject.next_milestone_date || '';

  document.getElementById('modal-edit-project').classList.add('open');
}

async function saveProjectChanges() {
  if (!currentProject || activeUser !== 'Admin') return;
  if (isHoneypotTriggered('hp-project')) return;

  const name = cleanOrthographyRaw(document.getElementById('edit-proj-name').value.trim().slice(0, 140));
  const client_name = cleanOrthographyRaw(document.getElementById('edit-proj-client').value.trim().slice(0, 120));
  const address = cleanOrthographyRaw(document.getElementById('edit-proj-address').value.trim().slice(0, 180));
  const actual_progress = parseFloat(document.getElementById('edit-proj-progress').value || 0);
  const current_phase = cleanOrthographyRaw(document.getElementById('edit-proj-phase').value.trim().slice(0, 100));
  const status = document.getElementById('edit-proj-status').value;
  const next_milestone_date = document.getElementById('edit-proj-date').value || null;

  if (!name || !client_name) {
    alert('El nombre del proyecto y el nombre del cliente son obligatorios.');
    return;
  }

  const btn = document.getElementById('btn-save-project');
  btn.textContent = 'Guardando...';
  btn.disabled = true;

  await dbUpdateProject(currentProject.id, {
    name,
    client_name,
    address,
    actual_progress,
    current_phase,
    status,
    next_milestone_date
  });

  btn.textContent = 'Guardar Cambios';
  btn.disabled = false;
  closeModal('modal-edit-project');
  await loadProjects();
}

// =========================================================================
// 9. VISOR LIGHTBOX UNIVERSAL (MINIATURAS NUMERADAS + PINCH-ZOOM)
// =========================================================================
function openLightboxGallery(itemsList, startIndex = 0) {
  if (!Array.isArray(itemsList) || itemsList.length === 0) return;
  lightboxGalleryList = itemsList;
  lightboxCurrentIndex = Math.max(0, Math.min(startIndex, itemsList.length - 1));

  renderLightboxThumbStrip();
  updateLightboxSlide();

  const modal = document.getElementById('lightbox-modal');
  modal.classList.add('open');
}

function updateLightboxSlide() {
  const item = lightboxGalleryList[lightboxCurrentIndex];
  if (!item) return;

  const img = document.getElementById('lightbox-img');
  img.src = sanitizeSafeUrl(item.url) || CAT_FALLBACK_URI;
  document.getElementById('lightbox-caption').textContent = item.caption || 'Evidencia Fotográfica';
  document.getElementById('lightbox-counter').textContent = `${lightboxCurrentIndex + 1} / ${lightboxGalleryList.length}`;

  const showArrows = lightboxGalleryList.length > 1;
  document.getElementById('lightbox-prev-btn').style.display = showArrows ? 'inline-flex' : 'none';
  document.getElementById('lightbox-next-btn').style.display = showArrows ? 'inline-flex' : 'none';

  document.querySelectorAll('.lightbox-thumb-item').forEach((btn, idx) => {
    if (idx === lightboxCurrentIndex) {
      btn.classList.add('active-thumb');
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    } else {
      btn.classList.remove('active-thumb');
    }
  });

  resetZoom();
}

function renderLightboxThumbStrip() {
  const strip = document.getElementById('lightbox-thumbs');
  if (!strip) return;

  if (lightboxGalleryList.length <= 1) {
    strip.style.display = 'none';
    strip.innerHTML = '';
    return;
  }

  strip.style.display = 'flex';
  strip.innerHTML = lightboxGalleryList.map((item, idx) => `
    <button type="button" class="lightbox-thumb-item ${idx === lightboxCurrentIndex ? 'active-thumb' : ''}" onclick="selectLightboxSlide(${Number(idx)})" aria-label="Ir a foto ${Number(idx) + 1}">
      <img src="${escapeHtml(sanitizeSafeUrl(item.url))}" loading="lazy" decoding="async" alt="">
      <span class="thumb-num-badge">${Number(idx) + 1}</span>
    </button>
  `).join('');
}

function navigateLightbox(step) {
  if (lightboxGalleryList.length <= 1) return;
  lightboxCurrentIndex = (lightboxCurrentIndex + step + lightboxGalleryList.length) % lightboxGalleryList.length;
  updateLightboxSlide();
}

function selectLightboxSlide(index) {
  if (index < 0 || index >= lightboxGalleryList.length) return;
  lightboxCurrentIndex = index;
  updateLightboxSlide();
}

function closeLightbox() {
  document.getElementById('lightbox-modal').classList.remove('open');
  document.getElementById('lightbox-img').src = '';
  lightboxGalleryList = [];
}

function adjustZoom(delta) {
  currentZoom = Math.min(Math.max(1, currentZoom + delta), 5);
  if (currentZoom === 1) { panX = 0; panY = 0; }
  scheduleLightboxTransform();
}

function resetZoom() {
  currentZoom = 1;
  panX = 0;
  panY = 0;
  scheduleLightboxTransform();
}

function scheduleLightboxTransform() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    const img = document.getElementById('lightbox-img');
    if (img) {
      img.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${currentZoom})`;
    }
    const ind = document.getElementById('zoom-level-indicator');
    if (ind) {
      ind.textContent = `${Math.round(currentZoom * 100)}%`;
    }
    rafPending = false;
  });
}

function getEuclideanTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function initLightboxEvents() {
  const stage = document.getElementById('lightbox-stage');
  if (!stage) return;

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.35 : -0.35);
  }, { passive: false });

  stage.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    isDraggingImg = true;
    startDragX = e.clientX - panX;
    startDragY = e.clientY - panY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingImg) return;
    panX = e.clientX - startDragX;
    panY = e.clientY - startDragY;
    scheduleLightboxTransform();
  });

  window.addEventListener('mouseup', () => { isDraggingImg = false; });

  stage.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;

    if (e.touches.length === 2) {
      isDraggingImg = false;
      initialPinchDist = getEuclideanTouchDistance(e.touches);
      initialPinchZoom = currentZoom;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTouchTapTime < 280) {
        currentZoom = currentZoom > 1.2 ? 1 : 2.5;
        panX = 0;
        panY = 0;
        scheduleLightboxTransform();
        lastTouchTapTime = 0;
        return;
      }
      lastTouchTapTime = now;

      isDraggingImg = true;
      startDragX = e.touches[0].clientX - panX;
      startDragY = e.touches[0].clientY - panY;
    }
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && initialPinchDist > 0) {
      e.preventDefault();
      const newDist = getEuclideanTouchDistance(e.touches);
      const scaleFactor = newDist / initialPinchDist;
      currentZoom = Math.min(Math.max(1, initialPinchZoom * scaleFactor), 5);
      if (currentZoom === 1) { panX = 0; panY = 0; }
      scheduleLightboxTransform();
    } else if (e.touches.length === 1 && isDraggingImg && currentZoom > 1) {
      e.preventDefault();
      panX = e.touches[0].clientX - startDragX;
      panY = e.touches[0].clientY - startDragY;
      scheduleLightboxTransform();
    }
  }, { passive: false });

  stage.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      initialPinchDist = 0;
    }
    if (e.touches.length === 0) {
      isDraggingImg = false;
    }
  });
}

// CARGA DE IMÁGENES, PDFs Y EXCEL/CSV POR DRAG & DROP
function initDragAndDropZones() {
  const imgZone = document.getElementById('img-dropzone');
  if (imgZone) {
    imgZone.addEventListener('dragover', (e) => e.preventDefault());
    imgZone.addEventListener('drop', (e) => {
      e.preventDefault();
      handleImageUpload(e.dataTransfer.files);
    });
  }

  const pdfZone = document.getElementById('pdf-dropzone');
  if (pdfZone) {
    pdfZone.addEventListener('dragover', (e) => e.preventDefault());
    pdfZone.addEventListener('drop', (e) => {
      e.preventDefault();
      handlePdfFileSelect(e.dataTransfer.files);
    });
  }

  const schedZone = document.getElementById('schedule-dropzone');
  if (schedZone) {
    schedZone.addEventListener('dragover', (e) => e.preventDefault());
    schedZone.addEventListener('drop', (e) => {
      e.preventDefault();
      handleScheduleFileSelect(e.dataTransfer.files);
    });
  }
}

function handleImageUpload(files) {
  Array.from(files).forEach(file => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1600;
        let w = img.width;
        let h = img.height;
        if (w > MAX_WIDTH) {
          h = Math.round(h * (MAX_WIDTH / w));
          w = MAX_WIDTH;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        uploadedImagesBase64.push(canvas.toDataURL('image/webp', 0.80));
        renderPreviews();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function handlePdfFileSelect(files) {
  if (!files || files.length === 0) return;
  const file = files[0];
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    alert('Selecciona un archivo en formato PDF.');
    return;
  }

  const label = document.getElementById('pdf-dropzone-label');
  label.textContent = `⏳ Procesando: ${file.name}...`;

  const reader = new FileReader();
  reader.onload = (e) => {
    selectedPdfDataUrl = e.target.result;
    label.textContent = `✔ PDF listo: ${file.name}`;
    const titleInput = document.getElementById('form-doc-title');
    if (!titleInput.value.trim()) {
      titleInput.value = cleanOrthographyRaw(file.name.replace(/\.pdf$/i, '')).slice(0, 150);
    }
  };
  reader.readAsDataURL(file);
}

function printExecutiveReport() {
  if (!currentProject) return;

  document.getElementById('print-date').textContent = `Fecha de emisión: ${new Date().toLocaleDateString('es-ES')}`;
  document.getElementById('print-project-code').textContent = `CUENTA: ${currentProject.code}`;
  document.getElementById('print-project-name').textContent = cleanOrthographyRaw(currentProject.name);
  document.getElementById('print-project-client').textContent = `Cliente: ${cleanOrthographyRaw(currentProject.client_name)} | ${cleanOrthographyRaw(currentProject.address || '')}`;
  document.getElementById('print-actual').textContent = `Avance de la Obra: ${currentProject.actual_progress}%`;
  document.getElementById('print-phase').textContent = `Fase Actual: ${cleanOrthographyRaw(currentProject.current_phase)}`;
  document.getElementById('print-milestone').textContent = `Final de Obra: ${currentProject.next_milestone_date || 'Por definir'}`;

  const printBody = document.getElementById('print-reports-body');
  printBody.innerHTML = currentReports.slice(0, 8).map(r => `
    <div style="margin-bottom:14px; border-bottom:1px solid #eee; padding-bottom:8px;">
      <div style="font-weight:bold; font-size:13px;">${escapeHtml(r.report_date)} — ${formatOrthography(r.title)} (${formatOrthography(r.category)})</div>
      <div style="font-size:12px; color:#444; margin-top:3px;">${formatOrthography(r.description)}</div>
    </div>
  `).join('');

  window.print();
}

function setupRealtimeSubscriptions() {
  dbSubscribeRealtime({
    onProjectsChange: () => {
      if (activeUser) loadProjects();
    },
    onProjectDataChange: () => {
      if (activeUser) loadActiveProjectData();
    }
  });
}

// 8. VISIBILIDAD CONDICIONAL ESTRICTA DEL CUADRO "AVANCE DE LA OBRA"
function switchModule(mod) {
  if (mod === 'schedule' && activeUser !== 'Admin') {
    mod = 'feed';
  }
  currentModule = mod;
  document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
  document.querySelectorAll('.mobile-bottom-nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mod === mod);
  });
  document.querySelectorAll('.module-section').forEach(sec => sec.classList.remove('active-module'));

  document.getElementById(`nav-item-${mod}`)?.classList.add('active');
  document.getElementById(`sec-${mod}`)?.classList.add('active-module');

  const avanceCard = document.getElementById('dashboard-avance-card');
  if (avanceCard) {
    if (mod === 'feed' || mod === 'audit') {
      avanceCard.classList.remove('hidden');
    } else {
      avanceCard.classList.add('hidden');
    }
  }

  closeSidebar();
  if (typeof ScrollTrigger !== 'undefined') {
    ScrollTrigger.refresh();
  }
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('drawer-backdrop').classList.toggle('open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('drawer-backdrop').classList.remove('open');
}

function openModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.classList.add('open');

  if (typeof gsap === 'undefined' || prefersReducedMotion()) return;
  const box = overlay.querySelector('.modal-box');
  gsap.killTweensOf(box ? [overlay, box] : overlay);
  gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power2.out', clearProps: 'opacity' });
  if (box) {
    gsap.fromTo(
      box,
      { opacity: 0, y: 16, scale: 0.97 },
      { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

function closeModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;

  if (typeof gsap === 'undefined' || prefersReducedMotion() || !overlay.classList.contains('open')) {
    overlay.classList.remove('open');
    return;
  }

  const box = overlay.querySelector('.modal-box');
  gsap.killTweensOf(box ? [overlay, box] : overlay);
  if (box) {
    gsap.to(box, { opacity: 0, y: 10, scale: 0.98, duration: 0.18, ease: 'power2.in' });
  }
  gsap.to(overlay, {
    opacity: 0,
    duration: 0.18,
    ease: 'power2.in',
    onComplete: () => {
      overlay.classList.remove('open');
      gsap.set(box ? [overlay, box] : overlay, { clearProps: 'transform,opacity' });
    }
  });
}

window.addEventListener('keydown', (e) => {
  const lbOpen = document.getElementById('lightbox-modal')?.classList.contains('open');
  if (lbOpen) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); navigateLightbox(-1); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); navigateLightbox(1); return; }
  }
  if (e.key === 'Escape') {
    closeLightbox();
    closePdfPreview();
    document.querySelectorAll('.modal-overlay.open').forEach(m => closeModal(m.id));
  }
});
