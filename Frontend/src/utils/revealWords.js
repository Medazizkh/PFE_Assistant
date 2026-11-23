// Preserve spaces, punctuation and newlines while revealing one word per step.
export function revealWords(text, onUpdate, { signal, delay = 35 } = {}) {
  return new Promise((resolve) => {
    const words = text.match(/\S+\s*|\s+/g) || [];
    let index = 0;
    let content = '';
    let timer;
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const step = () => {
      if (signal?.aborted || index >= words.length) { finish(); return; }
      content += words[index++];
      onUpdate(content);
      if (index < words.length) timer = setTimeout(step, delay);
      else finish();
    };
    signal?.addEventListener('abort', finish, { once: true });
    step();
  });
}
