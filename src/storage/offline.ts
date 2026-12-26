/** Installs the service worker, which keeps the whole app on the device. */
export interface OfflineEvents { ready: () => void; update: (apply: () => void) => void }

export async function startOffline(events: OfflineEvents): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    const offer = (worker: ServiceWorker) => events.update(() => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      worker.postMessage('use-now');
    });
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        // At the first visit, Safari can report "installed" late, when this worker is already in control. That is not an update.
        const { controller } = navigator.serviceWorker;
        if (worker.state === 'installed' && controller && controller !== worker) offer(worker);
      });
    });
    await navigator.serviceWorker.ready;
    events.ready();
  } catch {
    // Without a service worker the app still works while its page is open.
  }
}
