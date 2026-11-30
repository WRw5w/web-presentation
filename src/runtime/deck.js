import { auditLayout } from './audit.js';
import { createDiagrams } from './diagrams.js';
import { createReviewMode } from './review.js';
import { clampNumber, STAGE_WIDTH, STAGE_HEIGHT } from './stage.js';

const shell = document.getElementById('deck-shell');
const deck = document.getElementById('deck');
const slides = [...document.querySelectorAll('.slide')];
const ui = document.getElementById('deck-ui');
const overview = document.getElementById('overview');
const overviewGrid = document.getElementById('overview-grid');
const qaReport = document.getElementById('qa-report');
const params = new URLSearchParams(location.search);
const revealState = new WeakMap();
let currentSlide = clampNumber(Math.trunc(Number(params.get('slide') || 1)) - 1, 0, slides.length - 1);
let uiTimer = 0;
let touchStartX = 0;
let touchStartY = 0;

const review = createReviewMode({ slides, ui, currentIndex: () => currentSlide, announceUi });
const {
  cameraState, scrollState, initZoomSurfaces, initScrollSurfaces,
  applyCamera, applyScrollStop, replayForeAgent,
} = createDiagrams(shell, syncUrl);

document.documentElement.dataset.reducedMotion = String(params.get('reducedMotion') === '1' || params.get('motion') === '0');
document.documentElement.dataset.export = String(params.get('export') === '1');

function fitDeck() {
  const scale = Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT);
  document.documentElement.style.setProperty('--deck-scale', scale.toFixed(6));
  shell.dataset.scale = String(scale);
}

function buildChrome() {
  slides.forEach((slide, index) => {
    const chrome = document.createElement('div');
    chrome.className = 'slide-chrome';
    chrome.innerHTML = `
      <span class="chrome-section">${slide.dataset.section || ''}</span>
      <span class="chrome-title">${slide.dataset.title || ''}</span>
      <div class="chrome-footer">
        <span class="footer-brand">AUTO RESEARCH × FOREAGENT</span>
        <span class="footer-line"><i style="--progress:${((index + 1) / slides.length) * 100}%"></i></span>
        <span class="footer-page">${String(index + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}</span>
      </div>`;
    slide.appendChild(chrome);
  });
}

function buildOverview() {
  const fragment = document.createDocumentFragment();
  slides.forEach((slide, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'overview-item';
    button.dataset.slide = String(index);
    button.innerHTML = `<span>${String(index + 1).padStart(2, '0')} · ${slide.dataset.section || ''}</span><strong>${slide.dataset.title || ''}</strong>`;
    button.addEventListener('click', () => {
      showSlide(index, { resetCamera: true });
      toggleOverview(false);
    });
    fragment.appendChild(button);
  });
  overviewGrid.appendChild(fragment);
}

function currentZoomSurface() {
  return slides[currentSlide]?.querySelector('[data-zoomable]') ?? null;
}

function currentScrollSurface() {
  return slides[currentSlide]?.querySelector('[data-scrollable]') ?? null;
}

function auditCurrentDeck() {
  const report = auditLayout({ slides, shell, qaReport });
  showSlide(currentSlide, { resetCamera: false });
  return report;
}

function advance() {
  const revealSlide = slides[currentSlide];
  if (revealSlide.hasAttribute('data-reveal') && !revealState.get(revealSlide)) {
    revealState.set(revealSlide, true);
    revealSlide.classList.add('is-revealed');
    return;
  }
  const scrollSurface = currentScrollSurface();
  if (scrollSurface) {
    const state = scrollState.get(scrollSurface);
    if (state.index < state.stops.length - 1) {
      applyScrollStop(scrollSurface, state.index + 1);
      return;
    }
  }
  const surface = currentZoomSurface();
  if (surface) {
    const state = cameraState.get(surface);
    if (state.cameraIndex < state.cameras.length - 1) {
      applyCamera(surface, state.cameraIndex + 1);
      return;
    }
  }
  showSlide(currentSlide + 1, { resetCamera: true });
}

function retreat() {
  const revealSlide = slides[currentSlide];
  if (revealSlide.hasAttribute('data-reveal') && revealState.get(revealSlide)) {
    revealState.set(revealSlide, false);
    revealSlide.classList.remove('is-revealed');
    return;
  }
  const scrollSurface = currentScrollSurface();
  if (scrollSurface) {
    const state = scrollState.get(scrollSurface);
    if (state.index > 0) {
      applyScrollStop(scrollSurface, state.index - 1);
      return;
    }
  }
  const surface = currentZoomSurface();
  if (surface) {
    const state = cameraState.get(surface);
    if (state.cameraIndex > 0) {
      applyCamera(surface, state.cameraIndex - 1);
      return;
    }
  }
  showSlide(currentSlide - 1, { resetCamera: true });
}

function showSlide(index, options = {}) {
  const next = clampNumber(index, 0, slides.length - 1);
  const old = currentSlide;
  currentSlide = next;
  slides.forEach((slide, slideIndex) => {
    slide.classList.toggle('active', slideIndex === currentSlide);
    slide.classList.toggle('previous', slideIndex < currentSlide);
    slide.setAttribute('aria-hidden', String(slideIndex !== currentSlide));
  });
  if (slides[currentSlide].hasAttribute('data-reveal')) {
    const previewReveal = params.get('reveal') === '1';
    if (old !== currentSlide || previewReveal) {
      revealState.set(slides[currentSlide], previewReveal);
      slides[currentSlide].classList.toggle('is-revealed', previewReveal);
    }
  }
  if (slides[currentSlide].hasAttribute('data-whiteboard') && !review.isActive()) review.toggleReviewMode(true);
  if (options.resetCamera) {
    const surface = currentZoomSurface();
    if (surface) applyCamera(surface, 0, false);
    const scrollSurface = currentScrollSurface();
    if (scrollSurface) applyScrollStop(scrollSurface, 0, false);
  }
  replayForeAgent(currentZoomSurface());
  document.title = `${String(currentSlide + 1).padStart(2, '0')} · ${slides[currentSlide].dataset.title}｜Auto Research`;
  deck.dataset.currentSlide = String(currentSlide + 1);
  updateOverviewSelection();
  syncUrl();
  if (old !== currentSlide) announceUi();
}

function resetCurrentCamera(global = false) {
  const scrollSurface = currentScrollSurface();
  if (scrollSurface) {
    const state = scrollState.get(scrollSurface);
    applyScrollStop(scrollSurface, global ? 0 : state.index);
    return;
  }
  const surface = currentZoomSurface();
  if (!surface) return;
  const state = cameraState.get(surface);
  applyCamera(surface, global ? 0 : state.cameraIndex);
}

function syncUrl() {
  if (params.get('noHistory') === '1') return;
  const next = new URLSearchParams(location.search);
  next.set('slide', String(currentSlide + 1));
  const surface = currentZoomSurface();
  if (surface) next.set('camera', String(cameraState.get(surface).cameraIndex + 1));
  else if (currentScrollSurface()) next.set('camera', String(scrollState.get(currentScrollSurface()).index + 1));
  else next.delete('camera');
  history.replaceState(null, '', `${location.pathname}?${next.toString()}${location.hash}`);
}

function toggleOverview(force) {
  const open = typeof force === 'boolean' ? force : overview.hidden;
  overview.hidden = !open;
  if (open) updateOverviewSelection();
}

function updateOverviewSelection() {
  overviewGrid.querySelectorAll('.overview-item').forEach((item, index) => item.classList.toggle('current', index === currentSlide));
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (_) { /* Browser may disallow fullscreen from file URLs. */ }
}

function announceUi() {
  if (document.documentElement.dataset.export === 'true') return;
  document.body.classList.add('ui-visible');
  clearTimeout(uiTimer);
  uiTimer = window.setTimeout(() => document.body.classList.remove('ui-visible'), 1400);
}

function handleKey(event) {
  if (!overview.hidden) {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'o') {
      event.preventDefault();
      toggleOverview(false);
    }
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && review.isActive()) {
    event.preventDefault(); review.undo();
  } else if (event.key.toLowerCase() === 'd') {
    event.preventDefault(); review.toggleReviewMode();
  } else if (event.key === ' ' || event.key === 'ArrowRight' || event.key === 'PageDown') {
    event.preventDefault();
    if (event.shiftKey) retreat(); else advance();
  } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault();
    retreat();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    resetCurrentCamera(true);
  } else if (event.key.toLowerCase() === 'r') {
    event.preventDefault();
    resetCurrentCamera();
  } else if (event.key.toLowerCase() === 'f') {
    event.preventDefault();
    toggleFullscreen();
  } else if (event.key.toLowerCase() === 'o') {
    event.preventDefault();
    toggleOverview();
  } else if (event.key === 'Home') {
    event.preventDefault();
    showSlide(0, { resetCamera: true });
  } else if (event.key === 'End') {
    event.preventDefault();
    showSlide(slides.length - 1, { resetCamera: true });
  }
}

function bindUi() {
  ui.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'prev') retreat();
    if (action === 'next') advance();
    if (action === 'overview') toggleOverview();
    if (action === 'fullscreen') toggleFullscreen();
    if (action === 'review') review.toggleReviewMode();
  });
  overview.addEventListener('click', event => {
    if (event.target === overview || event.target.closest('[data-action="overview-close"]')) toggleOverview(false);
  });
  document.addEventListener('keydown', handleKey);
  document.addEventListener('mousemove', announceUi, { passive: true });
  document.addEventListener('touchstart', event => {
    touchStartX = event.changedTouches[0].clientX;
    touchStartY = event.changedTouches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', event => {
    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? advance() : retreat();
  }, { passive: true });
  window.addEventListener('resize', fitDeck, { passive: true });
  document.addEventListener('fullscreenchange', fitDeck);
}

async function boot() {
  fitDeck();
  buildChrome();
  buildOverview();
  review.initReviewMode();
  initZoomSurfaces();
  initScrollSurfaces();
  bindUi();
  const requestedCamera = clampNumber(Math.trunc(Number(params.get('camera') || 1)) - 1, 0, 99);
  showSlide(currentSlide, { resetCamera: true });
  const surface = currentZoomSurface();
  if (surface) applyCamera(surface, Math.min(requestedCamera, cameraState.get(surface).cameras.length - 1), false);
  const scrollSurface = currentScrollSurface();
  if (scrollSurface) applyScrollStop(scrollSurface, Math.min(requestedCamera, scrollState.get(scrollSurface).stops.length - 1), false);
  syncUrl();
  document.body.classList.add('show-help');
  window.setTimeout(() => document.body.classList.remove('show-help'), 3600);
  if (document.fonts?.ready) await document.fonts.ready;
  if (params.get('audit') === '1') auditCurrentDeck();
  document.documentElement.dataset.ready = 'true';
}

window.deckAudit = auditCurrentDeck;
window.deckController = { showSlide, advance, retreat, applyCamera, currentSlide: () => currentSlide };
boot();
