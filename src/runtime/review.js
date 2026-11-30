import { STAGE_WIDTH, STAGE_HEIGHT } from './stage.js';

export function createReviewMode({ slides, ui, currentIndex, announceUi }) {
  const toolbar = document.getElementById('review-tools');
  const toggle = ui.querySelector('[data-action="review"]');
  const color = document.getElementById('review-color');
  const width = document.getElementById('review-width');
  let active = false;
  let reviewTool = 'pen';
  const reviewStrokes = slides.map(() => []);
  const reviewCanvases = [];

  function initReviewMode() {
    slides.forEach((slide, slideIndex) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'review-canvas';
      canvas.width = STAGE_WIDTH;
      canvas.height = STAGE_HEIGHT;
      canvas.setAttribute('aria-label', `第 ${slideIndex + 1} 页批改画布`);
      slide.appendChild(canvas);
      reviewCanvases.push(canvas);

      let activeStroke = null;
      function point(event) {
        const rect = canvas.getBoundingClientRect();
        return {
          x: (event.clientX - rect.left) * STAGE_WIDTH / rect.width,
          y: (event.clientY - rect.top) * STAGE_HEIGHT / rect.height,
        };
      }

      canvas.addEventListener('pointerdown', event => {
        if (!active || event.button !== 0) return;
        event.preventDefault();
        activeStroke = {
          tool: reviewTool, color: color.value, width: Number(width.value), points: [point(event)],
        };
        reviewStrokes[slideIndex].push(activeStroke);
        canvas.setPointerCapture(event.pointerId);
      });
      canvas.addEventListener('pointermove', event => {
        if (!activeStroke || !canvas.hasPointerCapture(event.pointerId)) return;
        activeStroke.points.push(point(event));
        renderReviewPage(slideIndex);
      });
      canvas.addEventListener('pointerup', event => {
        if (!activeStroke) return;
        activeStroke.points.push(point(event));
        activeStroke = null;
        renderReviewPage(slideIndex);
      });
      canvas.addEventListener('pointercancel', () => { activeStroke = null; });
    });
    toolbar.addEventListener('click', event => {
      const action = event.target.closest('button')?.dataset.reviewAction;
      if (action === 'pen' || action === 'eraser') {
        reviewTool = action;
        for (const button of toolbar.querySelectorAll('[data-review-action="pen"], [data-review-action="eraser"]')) {
          button.classList.toggle('active', button.dataset.reviewAction === action);
        }
      } else if (action === 'undo') {
        undo();
      } else if (action === 'clear') {
        const index = currentIndex();
        reviewStrokes[index] = [];
        renderReviewPage(index);
      }
    });
  }

  function renderReviewPage(slideIndex) {
    const context = reviewCanvases[slideIndex]?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    for (const stroke of reviewStrokes[slideIndex]) {
      if (stroke.points.length < 2) continue;
      const [first, ...rest] = stroke.points;
      const erase = stroke.tool === 'eraser';
      context.save();
      context.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      context.strokeStyle = stroke.color;
      context.lineWidth = erase ? stroke.width * 4 : stroke.width;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (const point of rest) context.lineTo(point.x, point.y);
      context.stroke();
      context.restore();
    }
  }

  function toggleReviewMode(force) {
    active = typeof force === 'boolean' ? force : !active;
    document.body.classList.toggle('review-mode', active);
    toolbar.hidden = !active;
    toggle.setAttribute('aria-pressed', String(active));
    toggle.setAttribute('aria-label', active ? '关闭批改者模式' : '开启批改者模式');
    announceUi();
  }

  function undo() {
    const index = currentIndex();
    reviewStrokes[index].pop();
    renderReviewPage(index);
  }

  return { initReviewMode, toggleReviewMode, undo, isActive: () => active };
}
