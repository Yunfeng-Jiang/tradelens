import { createApp } from './app';

createApp().catch((err) => {
  console.error('TradeLens failed to start', err);
  const el = document.getElementById('app');
  if (el) {
    el.innerHTML = `<pre style="padding:24px;color:#ff6b7a">Failed to start TradeLens:\n${String(err)}</pre>`;
  }
});
