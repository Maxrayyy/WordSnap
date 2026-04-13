export function getSelectedText(): string {
  return window.getSelection()?.toString().trim() || '';
}

export function getSelectionRect(): DOMRect | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return range.getBoundingClientRect();
}

export function getSelectionContext(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return '';

  const range = selection.getRangeAt(0);
  const container = range.commonAncestorContainer;
  const el =
    container.nodeType === Node.TEXT_NODE ? container.parentElement : (container as HTMLElement);

  return el?.textContent?.trim() || '';
}
