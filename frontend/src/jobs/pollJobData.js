const requestTimeout = 12_000;
const firstRetryDelay = 12_000;
const maxRetryDelay = 120_000;

export default function pollJobData(read, onData, { refreshMs, onError } = {}) {
  const controller = new AbortController();
  let timer;
  let retryDelay = firstRetryDelay;

  function schedule(delay) {
    timer = window.setTimeout(load, delay);
  }

  async function load() {
    if (document.hidden || navigator.onLine === false) {
      schedule(firstRetryDelay);
      return;
    }

    const timeout = AbortSignal.timeout(requestTimeout);
    const signal = AbortSignal.any([controller.signal, timeout]);
    try {
      const data = await read(signal);
      if (controller.signal.aborted) return;
      retryDelay = firstRetryDelay;
      onData(data);
      if (refreshMs) schedule(refreshMs);
    } catch (error) {
      if (controller.signal.aborted) return;
      onError?.(error);
      const delay = Math.min(maxRetryDelay, retryDelay * (1 + Math.random() * 0.2));
      schedule(Math.max(delay, error.retryAfterMs || 0));
      retryDelay = Math.min(maxRetryDelay, retryDelay * 2);
    }
  }

  load();
  return () => {
    controller.abort();
    window.clearTimeout(timer);
  };
}
