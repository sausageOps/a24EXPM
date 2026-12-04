/** Read-only, synchronous checks. No observers, state writes, or renderer ownership. */
export function inspectRuntimeContract(root: ParentNode): string[] {
  const issues: string[] = [];
  const requireIn = (scope: ParentNode, selector: string) => {
    if (!scope.querySelector(selector)) issues.push(`Missing ${selector}`);
  };
  requireIn(root, '[data-barba="container"][data-barba-namespace]');
  for (const gallery of root.querySelectorAll('[data-disc-gallery]')) {
    requireIn(gallery, '[data-disc-canvas]');
    requireIn(gallery, '[data-film-item]');
    for (const item of gallery.querySelectorAll('[data-film-item]')) {
      for (const field of ['title', 'disc-art-url', 'detail-url']) {
        const element = item.querySelector(`[data-film-field="${field}"]`);
        const value = field === 'detail-url' ? element?.getAttribute('href') : element?.textContent;
        if (!value?.trim()) issues.push(`Empty gallery field ${field}`);
      }
    }
  }
  for (const trigger of root.querySelectorAll('[data-trailer-src]')) {
    if (!trigger.getAttribute('data-trailer-src')?.trim()) issues.push('Empty trailer source');
  }
  for (const lightbox of root.querySelectorAll('[data-trailer-lightbox]')) {
    requireIn(lightbox, '[data-trailer-canvas]');
    requireIn(lightbox, '[data-trailer-frame]');
  }
  return issues;
}
