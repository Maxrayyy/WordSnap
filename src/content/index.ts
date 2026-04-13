import { getSelectedText, getSelectionRect } from './selection';
import { createTriggerIcon, removeTriggerIcon } from './trigger';
import { showPopup, removePopup } from './popup';
import { sendMessage, MessageType } from '../shared/messages';
import type { Settings } from '../shared/types';
import { MAX_TEXT_LENGTH } from '../shared/constants';

let settings: Settings;

async function init() {
  try {
    const result = await sendMessage(MessageType.GET_SETTINGS, {} as Record<string, never>);
    settings = result.settings;
  } catch {
    settings = {
      provider: '',
      apiEndpoint: '',
      apiKey: '',
      model: '',
      triggerModes: ['icon'],
      shortcutKey: 'Alt+T',
    };
  }

  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('mousedown', handleClickOutside);
  document.addEventListener('keydown', handleKeyDown);
  chrome.runtime.onMessage.addListener(handleBackgroundMessage);
}

function handleMouseUp(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.id === 'wordsnap-trigger' || target.id === 'wordsnap-popup-container') return;

  const text = getSelectedText();
  if (!text || text.length > MAX_TEXT_LENGTH) {
    removeTriggerIcon();
    return;
  }

  if (settings.triggerModes.includes('icon')) {
    const rect = getSelectionRect();
    if (rect) {
      createTriggerIcon(rect.right, rect.top, () => {
        showPopup(text, rect.left, rect.bottom);
      });
    }
  }
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.id === 'wordsnap-trigger' || target.id === 'wordsnap-popup-container') return;
  removePopup();
  removeTriggerIcon();
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    removePopup();
    removeTriggerIcon();
  }
}

function handleBackgroundMessage(message: { type: string; text?: string }) {
  if (message.type === 'CONTEXT_MENU_TRANSLATE' || message.type === 'SHORTCUT_TRANSLATE') {
    const text = message.text || getSelectedText();
    if (!text) return;

    const rect = getSelectionRect();
    if (rect) {
      showPopup(text, rect.left, rect.bottom);
    }
  }
}

init();
