import { clampNumber } from './stage.js';

export function createDiagrams(shell, syncUrl) {
  const cameraState = new WeakMap();
  const scrollState = new WeakMap();

  function initZoomSurfaces() {
    document.querySelectorAll('[data-zoomable]').forEach(surface => {
      const world = surface.querySelector('.diagram-world');
      let cameras = [];
      try { cameras = JSON.parse(surface.dataset.cameras || '[]'); } catch (_) { cameras = []; }
      if (!cameras.length) cameras = [{ x: 0, y: 0, scale: 1, label: '全局' }];
      cameraState.set(surface, {
        cameras,
        cameraIndex: 0,
        x: cameras[0].x || 0,
        y: cameras[0].y || 0,
        scale: cameras[0].scale || 1,
        manual: false,
        pointerId: null,
        dragStart: null,
        world
      });
      applyCamera(surface, 0, false);
      world?.querySelectorAll('img').forEach(img => { img.draggable = false; });
      surface.addEventListener('dragstart', event => event.preventDefault());

      surface.addEventListener('wheel', event => {
        if (!surface.closest('.slide.active')) return;
        event.preventDefault();
        const state = cameraState.get(surface);
        const minScale = Number(surface.dataset.minScale) || .72;
        const maxScale = Number(surface.dataset.maxScale) || 2.75;
        const nextScale = clampNumber(state.scale * (event.deltaY > 0 ? .9 : 1.1), minScale, maxScale);
        const rect = surface.getBoundingClientRect();
        const deckScale = Number(shell.dataset.scale) || 1;
        const pointerX = (event.clientX - rect.left - rect.width / 2) / deckScale;
        const pointerY = (event.clientY - rect.top - rect.height / 2) / deckScale;
        const ratio = nextScale / state.scale;
        state.x = pointerX - (pointerX - state.x) * ratio;
        state.y = pointerY - (pointerY - state.y) * ratio;
        state.scale = nextScale;
        state.manual = true;
        renderCamera(surface);
      }, { passive: false });

      surface.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const state = cameraState.get(surface);
        state.pointerId = event.pointerId;
        state.dragStart = { clientX: event.clientX, clientY: event.clientY, x: state.x, y: state.y };
        surface.setPointerCapture(event.pointerId);
        surface.classList.add('dragging');
      });
      surface.addEventListener('pointermove', event => {
        const state = cameraState.get(surface);
        if (state.pointerId !== event.pointerId || !state.dragStart) return;
        const deckScale = Number(shell.dataset.scale) || 1;
        state.x = state.dragStart.x + (event.clientX - state.dragStart.clientX) / deckScale;
        state.y = state.dragStart.y + (event.clientY - state.dragStart.clientY) / deckScale;
        state.manual = true;
        renderCamera(surface);
      });
      const releasePointer = event => {
        const state = cameraState.get(surface);
        if (state.pointerId !== event.pointerId) return;
        state.pointerId = null;
        state.dragStart = null;
        surface.classList.remove('dragging');
      };
      surface.addEventListener('pointerup', releasePointer);
      surface.addEventListener('pointercancel', releasePointer);

      surface.addEventListener('dblclick', event => {
        const state = cameraState.get(surface);
        const node = event.target.closest('.diagram-node, .action, .innovation-card, .arch-column, .match, .formula-node');
        if (!node) return;
        const focus = (node.dataset.focus || '').split(',').map(Number);
        if (focus.length === 3 && focus.every(Number.isFinite)) {
          state.x = focus[0]; state.y = focus[1]; state.scale = focus[2];
        } else {
          const surfaceRect = surface.getBoundingClientRect();
          const nodeRect = node.getBoundingClientRect();
          const deckScale = Number(shell.dataset.scale) || 1;
          state.x += ((surfaceRect.left + surfaceRect.width / 2) - (nodeRect.left + nodeRect.width / 2)) / deckScale;
          state.y += ((surfaceRect.top + surfaceRect.height / 2) - (nodeRect.top + nodeRect.height / 2)) / deckScale;
          state.scale = Math.max(1.65, Math.min(2.25, state.scale * 1.25));
        }
        state.manual = true;
        renderCamera(surface);
      });
    });
  }

  function initScrollSurfaces() {
    document.querySelectorAll('[data-scrollable]').forEach(surface => {
      let stops = [];
      try { stops = JSON.parse(surface.dataset.scrollStops || '[]'); } catch (_) { stops = []; }
      if (!stops.length) stops = [...surface.querySelectorAll('[data-scroll-stop]')].map((stop, index) => ({
        top: stop.offsetTop,
        label: stop.dataset.label || `段落 ${index + 1}`
      }));
      if (!stops.length) stops = [{ top: 0, label: '全局' }];
      scrollState.set(surface, { stops, index: 0, userScrollTimer: 0 });
      surface.addEventListener('scroll', () => {
        const state = scrollState.get(surface);
        if (!state) return;
        clearTimeout(state.userScrollTimer);
        state.userScrollTimer = window.setTimeout(() => {
          const nearest = state.stops.reduce((best, stop, index) => {
            const distance = Math.abs(surface.scrollTop - stop.top);
            return distance < best.distance ? { index, distance } : best;
          }, { index: state.index, distance: Infinity });
          state.index = nearest.index;
          renderScrollBadge(surface);
          syncUrl();
        }, 90);
      }, { passive: true });
      applyScrollStop(surface, 0, false);
    });
  }

  function applyScrollStop(surface, index, updateUrl = true) {
    const state = scrollState.get(surface);
    if (!state) return;
    state.index = clampNumber(index, 0, state.stops.length - 1);
    const stop = state.stops[state.index];
    surface.scrollTo({ top: stop.top || 0, behavior: document.documentElement.dataset.reducedMotion === 'true' ? 'auto' : 'smooth' });
    renderScrollBadge(surface);
    if (updateUrl) syncUrl();
  }

  function renderScrollBadge(surface) {
    const state = scrollState.get(surface);
    if (!state) return;
    const badge = surface.querySelector('.camera-badge');
    if (badge) {
      const stop = state.stops[state.index];
      badge.textContent = `段落 ${state.index + 1}/${state.stops.length} · ${stop.label || ''}`;
    }
  }

  function applyCamera(surface, index, updateUrl = true) {
    const state = cameraState.get(surface);
    if (!state) return;
    state.cameraIndex = clampNumber(index, 0, state.cameras.length - 1);
    const camera = state.cameras[state.cameraIndex];
    state.x = camera.x || 0;
    state.y = camera.y || 0;
    state.scale = camera.scale || 1;
    state.manual = false;
    renderCamera(surface);
    if (updateUrl) syncUrl();
  }

  function renderCamera(surface) {
    const state = cameraState.get(surface);
    if (!state) return;
    state.world.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) scale(${state.scale})`;
    surface.classList.toggle('camera-focused', state.cameraIndex > 0);
    const badge = surface.querySelector('.camera-badge');
    if (badge) {
      const camera = state.cameras[state.cameraIndex];
      badge.textContent = state.manual
        ? `自由镜头 · ${state.scale.toFixed(2)}×`
        : `镜头 ${state.cameraIndex + 1}/${state.cameras.length} · ${camera.label || ''}`;
    }
  }

  function replayForeAgent(surface) {
    if (!surface?.hasAttribute('data-foreagent')) return;
    surface.classList.remove('foreagent-ready');
    void surface.offsetWidth;
    if (document.documentElement.dataset.reducedMotion === 'true' || document.documentElement.dataset.export === 'true') {
      surface.classList.add('foreagent-ready');
      return;
    }
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => surface.classList.add('foreagent-ready')));
  }

  return {
    cameraState, scrollState, initZoomSurfaces, initScrollSurfaces,
    applyCamera, applyScrollStop, replayForeAgent,
  };
}
