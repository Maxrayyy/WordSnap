import { sendMessage, MessageType } from '../shared/messages';
import type { WordEntry } from '../shared/types';

let currentWords: WordEntry[] = [];
let selectedIds = new Set<string>();

export function initWordBook(container: HTMLElement): void {
  render(container);
  loadWords(container);
}

function render(container: HTMLElement): void {
  container.innerHTML = `
    <div class="search-bar">
      <input type="text" id="wb-search" placeholder="搜索单词或翻译...">
    </div>
    <div class="actions-bar">
      <button class="btn btn-secondary" id="wb-export">导出 JSON</button>
      <button class="btn btn-secondary" id="wb-import-btn">导入 JSON</button>
      <input type="file" id="wb-import" accept=".json" style="display:none">
      <button class="btn btn-danger" id="wb-delete-selected" style="display:none">删除选中</button>
    </div>
    <div id="wb-list"></div>
    <div id="wb-status"></div>
  `;

  container.querySelector('#wb-search')?.addEventListener('input', (e) => {
    loadWords(container, (e.target as HTMLInputElement).value);
  });

  container.querySelector('#wb-export')?.addEventListener('click', async () => {
    try {
      const result = await sendMessage(MessageType.EXPORT_WORDS, {} as Record<string, never>);
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wordsnap-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showStatus(container, `导出失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#wb-import-btn')?.addEventListener('click', () => {
    (container.querySelector('#wb-import') as HTMLInputElement).click();
  });

  container.querySelector('#wb-import')?.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text) as WordEntry[];
      const result = await sendMessage(MessageType.IMPORT_WORDS, { data });
      showStatus(container, `导入完成：${result.imported} 个新词，${result.skipped} 个跳过`, 'success');
      loadWords(container);
    } catch (err) {
      showStatus(container, `导入失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#wb-delete-selected')?.addEventListener('click', async () => {
    for (const id of selectedIds) {
      await sendMessage(MessageType.REMOVE_WORD, { id });
    }
    selectedIds.clear();
    loadWords(container);
    updateDeleteButton(container);
  });
}

async function loadWords(container: HTMLElement, query?: string): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { query, limit: 200 });
    currentWords = result.words;
    selectedIds.clear();
    renderList(container);
    updateDeleteButton(container);
  } catch {
    const list = container.querySelector('#wb-list');
    if (list) list.innerHTML = '<p style="color:#999;text-align:center;padding:20px">加载失败</p>';
  }
}

function renderList(container: HTMLElement): void {
  const listDiv = container.querySelector('#wb-list')!;

  if (currentWords.length === 0) {
    listDiv.innerHTML = '<p style="color:#999;text-align:center;padding:20px">暂无单词</p>';
    return;
  }

  listDiv.innerHTML = `<ul class="word-list">${currentWords
    .map(
      (w) => `
    <li class="word-item" data-id="${w.id}">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1">
        <input type="checkbox" class="wb-checkbox" data-id="${w.id}">
        <div class="word-info">
          <div class="word-text">${escapeHtml(w.word)}</div>
          <div class="word-translation">${escapeHtml(w.translation)}</div>
          <div class="word-meta">${w.sourceUrl ? safeHostname(w.sourceUrl) : ''} · ${new Date(w.createdAt).toLocaleDateString()}</div>
        </div>
      </label>
      <div class="word-actions">
        <button class="btn btn-danger wb-delete" data-id="${w.id}" style="padding:4px 8px;font-size:12px">删除</button>
      </div>
    </li>`,
    )
    .join('')}</ul>`;

  listDiv.querySelectorAll('.wb-checkbox').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.checked) {
        selectedIds.add(input.dataset.id!);
      } else {
        selectedIds.delete(input.dataset.id!);
      }
      updateDeleteButton(container);
    });
  });

  listDiv.querySelectorAll('.wb-delete').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      const id = (e.target as HTMLElement).dataset.id!;
      await sendMessage(MessageType.REMOVE_WORD, { id });
      loadWords(container);
    });
  });
}

function updateDeleteButton(container: HTMLElement): void {
  const btn = container.querySelector('#wb-delete-selected') as HTMLElement;
  btn.style.display = selectedIds.size > 0 ? 'inline-block' : 'none';
  btn.textContent = `删除选中 (${selectedIds.size})`;
}

function showStatus(container: HTMLElement, message: string, type: 'success' | 'error'): void {
  const el = container.querySelector('#wb-status')!;
  el.className = `status-message status-${type}`;
  el.textContent = message;
  setTimeout(() => {
    el.textContent = '';
    el.className = '';
  }, 3000);
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
