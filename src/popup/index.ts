import { sendMessage, MessageType } from '../shared/messages';

async function init() {
  await loadRecentWords();
  setupSearch();
  setupFooter();
}

async function loadRecentWords() {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { limit: 5 });
    const list = document.getElementById('recent-list')!;
    const count = document.getElementById('word-count')!;

    count.textContent = String(result.total);

    if (result.words.length === 0) {
      list.innerHTML = '<li style="color:#999">暂无单词</li>';
      return;
    }

    list.innerHTML = result.words
      .map(
        (w) => `
      <li>
        <span class="word">${escapeHtml(w.word)}</span>
        <span class="translation">${escapeHtml(w.translation)}</span>
      </li>`,
      )
      .join('');
  } catch {
    document.getElementById('recent-list')!.innerHTML = '<li style="color:#999">暂无单词</li>';
  }
}

function setupSearch() {
  const input = document.getElementById('search-input') as HTMLInputElement;
  const resultDiv = document.getElementById('search-result')!;

  let debounceTimer: ReturnType<typeof setTimeout>;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const text = input.value.trim();

    if (!text) {
      resultDiv.style.display = 'none';
      return;
    }

    debounceTimer = setTimeout(async () => {
      try {
        const result = await sendMessage(MessageType.TRANSLATE, { text });
        resultDiv.style.display = 'block';
        resultDiv.innerHTML = `<div><strong>${escapeHtml(text)}</strong>: ${escapeHtml(result.translation)}</div>`;
      } catch (err) {
        resultDiv.style.display = 'block';
        resultDiv.innerHTML = `<div style="color:#e53935;font-size:12px">${escapeHtml((err as Error).message)}</div>`;
      }
    }, 500);
  });
}

function setupFooter() {
  document.getElementById('open-wordbook')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html#wordbook') });
  });

  document.getElementById('open-settings')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html#settings') });
  });
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

init();
