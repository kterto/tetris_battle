// Runs before the page is painted, so a saved theme never flashes. settings.js does the real work.
try {
  document.documentElement.dataset.theme = JSON.parse(localStorage.getItem("block-battle")).theme;
} catch { /* Nothing saved yet. */ }
