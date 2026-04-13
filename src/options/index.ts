import { initApiSettings } from './api-settings';
import { initWordBook } from './word-book';
import { initFlashcard } from './flashcard';

function init() {
  setupTabs();

  const hash = window.location.hash.slice(1);
  if (hash) switchTab(hash);

  initApiSettings(document.getElementById('tab-settings')!);
  initWordBook(document.getElementById('tab-wordbook')!);
  initFlashcard(document.getElementById('tab-flashcard')!);
}

function setupTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const tabId = (tab as HTMLElement).dataset.tab!;
      switchTab(tabId);
    });
  });
}

function switchTab(tabId: string) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach((c) => {
    (c as HTMLElement).style.display = 'none';
  });

  document.querySelector(`.tab[data-tab="${tabId}"]`)?.classList.add('active');
  const content = document.getElementById(`tab-${tabId}`);
  if (content) content.style.display = 'block';
}

init();
