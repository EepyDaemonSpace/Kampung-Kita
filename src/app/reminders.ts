/** Browser notices for things that are ready, and the long-sitting note. */
import { t } from '@/data/localization/strings';
import { breakDue, mayRemind } from '@/domain/daily/healthy';
import { useGameStore } from '@/ui/stores/useGameStore';

async function show(body: string): Promise<void> {
  const options = { body, tag: 'kampung-ready' };
  // a phone only shows a notice through the service worker
  const worker = await navigator.serviceWorker?.getRegistration();
  if (worker) await worker.showNotification('Kampung Kita', options);
  else new Notification('Kampung Kita', options);
}

/** Returns what to call once a second with the number of things waiting. */
export function healthyPlay(): (ready: number) => void {
  let played = 0;
  let told = false;
  let seen = 0;
  let last = Date.now();
  return (ready) => {
    const now = Date.now();
    const hidden = document.visibilityState === 'hidden';
    // a sleeping laptop is not play time
    if (!hidden) played += Math.min(now - last, 2000);
    last = now;
    const { reminders, locale, setNews } = useGameStore.getState();
    if (!hidden) seen = ready;
    else if (mayRemind({ enabled: reminders && globalThis.Notification?.permission === 'granted', hidden, hour: new Date().getHours(), ready, seen })) {
      seen = ready;
      void show(t(locale, 'healthy.ready')).catch(() => undefined);
    }
    if (!hidden && breakDue(played, told)) {
      told = true;
      setNews(['healthy.break', 'healthy.break_more']);
      window.setTimeout(() => useGameStore.getState().setNews(null), 10_000);
    }
  };
}
