let triggerIcon: HTMLElement | null = null;

export function createTriggerIcon(x: number, y: number, onTrigger: () => void): void {
  removeTriggerIcon();

  triggerIcon = document.createElement('div');
  triggerIcon.id = 'wordsnap-trigger';
  triggerIcon.textContent = 'W';
  triggerIcon.style.cssText = `
    position: fixed;
    left: ${x + 5}px;
    top: ${y - 5}px;
    width: 24px;
    height: 24px;
    background: #4A90D9;
    color: white;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: bold;
    cursor: pointer;
    z-index: 2147483647;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    font-family: Arial, sans-serif;
    line-height: 1;
  `;

  triggerIcon.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    onTrigger();
    removeTriggerIcon();
  });

  document.body.appendChild(triggerIcon);
}

export function removeTriggerIcon(): void {
  if (triggerIcon) {
    triggerIcon.remove();
    triggerIcon = null;
  }
}
