const files = import.meta.glob([
  '../../web_presentation_white_figures/assets/**/*.{avif,gif,jpeg,jpg,png,svg,webp}',
  '../../materials/images/**/*.{avif,gif,jpeg,jpg,png,svg,webp}',
], { query: '?url&no-inline', eager: true, import: 'default' });

export function media(path) {
  const file = path.startsWith('assets/')
    ? `../../web_presentation_white_figures/${path}`
    : `../${path}`;
  const url = files[file];
  if (!url) throw new Error(`Slide asset not found: ${path}`);
  return url;
}
