import { STAGE_WIDTH, STAGE_HEIGHT } from './stage.js';

export function auditLayout({ slides, shell, qaReport }) {
  const issues = [];
  const scale = Number(shell.dataset.scale) || 1;
  slides.forEach((slide, slideIndex) => {
    const previousStyle = slide.getAttribute('style');
    slide.style.visibility = 'visible';
    slide.style.opacity = '0';
    slide.style.transform = 'none';
    slide.style.pointerEvents = 'none';
    const slideRect = slide.getBoundingClientRect();
    slide.querySelectorAll('[data-audit-bound]').forEach((element, elementIndex) => {
      const rect = element.getBoundingClientRect();
      const tolerance = 4 * scale;
      if (rect.left < slideRect.left - tolerance || rect.top < slideRect.top - tolerance || rect.right > slideRect.right + tolerance || rect.bottom > slideRect.bottom + tolerance) {
        issues.push({
          slide: slideIndex + 1,
          element: element.className || elementIndex,
          bounds: [rect.left, rect.top, rect.right, rect.bottom].map(value => Math.round(value)),
          stage: [slideRect.left, slideRect.top, slideRect.right, slideRect.bottom].map(value => Math.round(value))
        });
      }
    });
    if (previousStyle === null) slide.removeAttribute('style'); else slide.setAttribute('style', previousStyle);
  });
  const report = { status: issues.length ? 'fail' : 'pass', slideCount: slides.length, viewport: [innerWidth, innerHeight], stage: [STAGE_WIDTH, STAGE_HEIGHT], issues };
  document.documentElement.dataset.auditStatus = report.status;
  qaReport.textContent = JSON.stringify(report);
  return report;
}
