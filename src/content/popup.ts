import { sendMessage, MessageType } from '../shared/messages';
import type { TranslationDetails } from '../shared/types';
import { MAX_TEXT_LENGTH } from '../shared/constants';
import { getSelectionContext } from './selection';

let popupContainer: HTMLElement | null = null;
let shadowRoot: ShadowRoot | null = null;
let currentText = '';
let currentTranslation = '';
let currentDetails: TranslationDetails | undefined;

const STYLES = `
  :host { all: initial; }
  .ws-popup {
    position: fixed;
    z-index: 2147483647;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    padding: 12px 16px;
    max-width: 360px;
    min-width: 200px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    color: #333;
    line-height: 1.5;
  }
  .ws-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .ws-word { font-weight: 600; font-size: 16px; color: #1a1a1a; }
  .ws-speak {
    cursor: pointer; background: none; border: none;
    font-size: 16px; padding: 2px; color: #4A90D9;
  }
  .ws-speak:hover { opacity: 0.7; }
  .ws-translation { color: #333; margin-bottom: 8px; }
  .ws-actions { display: flex; gap: 8px; margin-top: 8px; }
  .ws-btn {
    padding: 4px 12px; border: 1px solid #ddd; border-radius: 4px;
    background: #f8f8f8; cursor: pointer; font-size: 12px;
    color: #555; font-family: inherit;
  }
  .ws-btn:hover { background: #eee; }
  .ws-btn.ws-added { background: #e8f5e9; border-color: #4caf50; color: #2e7d32; }
  .ws-details { margin-top: 8px; padding-top: 8px; border-top: 1px solid #eee; }
  .ws-phonetic { color: #888; font-size: 13px; }
  .ws-pos { color: #4A90D9; font-size: 12px; margin-left: 8px; }
  .ws-section { margin-top: 6px; }
  .ws-section-title { font-size: 12px; color: #999; margin-bottom: 2px; }
  .ws-section ul { margin: 0; padding-left: 16px; }
  .ws-section li { font-size: 13px; color: #555; }
  .ws-loading { color: #999; font-style: italic; }
  .ws-error { color: #e53935; font-size: 13px; }
`;

export function showPopup(text: string, x: number, y: number): void {
  removePopup();

  if (text.length > MAX_TEXT_LENGTH) {
    createContainer(x, y);
    setContent('<div class="ws-error">文本过长，请选择不超过 500 字符</div>');
    return;
  }

  createContainer(x, y);
  setContent('<div class="ws-loading">翻译中...</div>');

  const context = getSelectionContext();

  sendMessage(MessageType.TRANSLATE, { text, context })
    .then((result) => {
      renderTranslation(text, result.translation, result.details);
    })
    .catch((error) => {
      if (error.message === 'API not configured') {
        renderConfigError();
      } else {
        setContent(`<div class="ws-error">${escapeHtml(error.message)}</div>`);
      }
    });
}

function createContainer(x: number, y: number): void {
  popupContainer = document.createElement('div');
  popupContainer.id = 'wordsnap-popup-container';
  shadowRoot = popupContainer.attachShadow({ mode: 'closed' });

  const adjustedX = Math.min(x, window.innerWidth - 380);
  const adjustedY = Math.min(y + 10, window.innerHeight - 200);

  shadowRoot.innerHTML = `
    <style>${STYLES}</style>
    <div class="ws-popup" style="left:${adjustedX}px;top:${adjustedY}px;">
      <div id="ws-content"></div>
    </div>
  `;

  document.body.appendChild(popupContainer);
}

function setContent(html: string): void {
  const el = shadowRoot?.querySelector('#ws-content');
  if (el) el.innerHTML = html;
}

function renderConfigError(): void {
  setContent(`
    <div class="ws-error">请先配置 API</div>
    <div class="ws-actions">
      <button class="ws-btn" id="ws-open-settings">打开设置</button>
    </div>
  `);

  shadowRoot?.querySelector('#ws-open-settings')?.addEventListener('click', () => {
    window.open(chrome.runtime.getURL('options.html'));
    removePopup();
  });
}

function renderTranslation(text: string, translation: string, details?: TranslationDetails): void {
  currentText = text;
  currentTranslation = translation;
  currentDetails = details;

  setContent(`
    <div class="ws-header">
      <span class="ws-word">${escapeHtml(text)}</span>
      <button class="ws-speak" id="ws-speak" title="发音">🔊</button>
    </div>
    <div class="ws-translation">${escapeHtml(translation)}</div>
    <div class="ws-actions">
      <button class="ws-btn" id="ws-add-word">+ 单词本</button>
      <button class="ws-btn" id="ws-toggle-details">▼ 详情</button>
    </div>
    <div id="ws-details-container"></div>
  `);

  shadowRoot?.querySelector('#ws-speak')?.addEventListener('click', () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    speechSynthesis.speak(utterance);
  });

  shadowRoot?.querySelector('#ws-add-word')?.addEventListener('click', async (e) => {
    const btn = e.target as HTMLButtonElement;
    try {
      const result = await sendMessage(MessageType.ADD_WORD, {
        word: text,
        translation,
        phonetic: currentDetails?.phonetic,
        context: getSelectionContext(),
        sourceUrl: window.location.href,
      });
      btn.textContent = result.duplicate ? '已在单词本中' : '✓ 已添加';
      btn.classList.add('ws-added');
    } catch {
      btn.textContent = '添加失败';
    }
    btn.disabled = true;
  });

  let detailsShown = false;
  shadowRoot?.querySelector('#ws-toggle-details')?.addEventListener('click', async () => {
    const container = shadowRoot?.querySelector('#ws-details-container');
    const btn = shadowRoot?.querySelector('#ws-toggle-details') as HTMLButtonElement;
    if (!container || !btn) return;

    if (detailsShown) {
      container.innerHTML = '';
      btn.textContent = '▼ 详情';
      detailsShown = false;
      return;
    }

    if (currentDetails) {
      renderDetails(container, currentDetails);
    } else {
      container.innerHTML = '<div class="ws-loading">加载详情...</div>';
      try {
        const result = await sendMessage(MessageType.TRANSLATE, {
          text: currentText,
          context: getSelectionContext(),
          detailed: true,
        });
        currentDetails = result.details;
        if (result.details) {
          renderDetails(container, result.details);
        }
      } catch {
        container.innerHTML = '<div class="ws-error">加载详情失败</div>';
      }
    }
    btn.textContent = '▲ 收起';
    detailsShown = true;
  });
}

function renderDetails(container: Element, details: TranslationDetails): void {
  let html = '<div class="ws-details">';

  if (details.phonetic || details.partOfSpeech) {
    html += '<div>';
    if (details.phonetic) html += `<span class="ws-phonetic">${escapeHtml(details.phonetic)}</span>`;
    if (details.partOfSpeech) html += `<span class="ws-pos">${escapeHtml(details.partOfSpeech)}</span>`;
    html += '</div>';
  }

  if (details.definitions?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">释义</div><ul>';
    details.definitions.forEach((d) => { html += `<li>${escapeHtml(d)}</li>`; });
    html += '</ul></div>';
  }

  if (details.examples?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">例句</div><ul>';
    details.examples.forEach((e) => { html += `<li>${escapeHtml(e)}</li>`; });
    html += '</ul></div>';
  }

  if (details.synonyms?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">近义词</div><ul>';
    details.synonyms.forEach((s) => { html += `<li>${escapeHtml(s)}</li>`; });
    html += '</ul></div>';
  }

  html += '</div>';
  container.innerHTML = html;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

export function removePopup(): void {
  if (popupContainer) {
    popupContainer.remove();
    popupContainer = null;
    shadowRoot = null;
  }
}
