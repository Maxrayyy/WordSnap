import { sendMessage, MessageType } from '../shared/messages';
import type { WordEntry } from '../shared/types';

let words: WordEntry[] = [];
let currentIndex = 0;
let isFlipped = false;

export function initFlashcard(container: HTMLElement): void {
  container.innerHTML = '<div class="flashcard-container" id="fc-container"></div>';
  loadWords(container);
}

async function loadWords(container: HTMLElement): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { limit: 1000 });
    words = result.words.sort((a, b) => a.reviewCount - b.reviewCount);
    shuffleSameReviewCount(words);
    currentIndex = 0;
    showCard(container);
  } catch {
    showEmpty(container);
  }
}

function shuffleSameReviewCount(arr: WordEntry[]): void {
  let i = 0;
  while (i < arr.length) {
    let j = i;
    while (j < arr.length && arr[j].reviewCount === arr[i].reviewCount) j++;
    for (let k = j - 1; k > i; k--) {
      const r = i + Math.floor(Math.random() * (k - i + 1));
      [arr[k], arr[r]] = [arr[r], arr[k]];
    }
    i = j;
  }
}

function showCard(container: HTMLElement): void {
  const fc = container.querySelector('#fc-container')!;

  if (words.length === 0) {
    showEmpty(container);
    return;
  }

  const word = words[currentIndex];
  isFlipped = false;

  fc.innerHTML = `
    <div class="flashcard" id="fc-card">
      <div class="flashcard-word">${escapeHtml(word.word)}</div>
      ${word.phonetic ? `<div class="flashcard-phonetic">${escapeHtml(word.phonetic)}</div>` : ''}
      <div id="fc-answer" style="display:none">
        <div class="flashcard-divider"></div>
        <div class="flashcard-translation">${escapeHtml(word.translation)}</div>
        ${word.context ? `<div class="flashcard-context">"${escapeHtml(word.context)}"</div>` : ''}
      </div>
      <button class="btn btn-primary" id="fc-flip" style="margin-top:16px">翻转查看</button>
    </div>
    <div class="flashcard-actions" id="fc-actions" style="display:none">
      <button class="btn btn-secondary" id="fc-next">下一个</button>
      <button class="btn btn-primary" id="fc-known">认识了</button>
    </div>
    <div class="flashcard-progress">${currentIndex + 1} / ${words.length}</div>
  `;

  fc.querySelector('#fc-flip')?.addEventListener('click', () => flipCard(fc));
  fc.querySelector('#fc-card')?.addEventListener('click', () => {
    if (!isFlipped) flipCard(fc);
  });
  fc.querySelector('#fc-next')?.addEventListener('click', () => {
    currentIndex = (currentIndex + 1) % words.length;
    showCard(container);
  });
  fc.querySelector('#fc-known')?.addEventListener('click', async () => {
    const w = words[currentIndex];
    try {
      await sendMessage(MessageType.UPDATE_WORD, {
        id: w.id,
        updates: { reviewCount: w.reviewCount + 1, lastReviewAt: Date.now() },
      });
      w.reviewCount++;
      w.lastReviewAt = Date.now();
    } catch {
      // silently continue
    }
    currentIndex = (currentIndex + 1) % words.length;
    showCard(container);
  });
}

function flipCard(fc: Element): void {
  if (isFlipped) return;
  isFlipped = true;
  (fc.querySelector('#fc-answer') as HTMLElement).style.display = 'block';
  (fc.querySelector('#fc-flip') as HTMLElement).style.display = 'none';
  (fc.querySelector('#fc-actions') as HTMLElement).style.display = 'flex';
}

function showEmpty(container: HTMLElement): void {
  const fc = container.querySelector('#fc-container')!;
  fc.innerHTML = '<div class="flashcard-empty">单词本为空，添加单词后即可开始复习</div>';
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
