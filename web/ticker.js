// Browsers pause painting and slow timers on hidden pages, but not in workers.
setInterval(() => postMessage(0), 16);
