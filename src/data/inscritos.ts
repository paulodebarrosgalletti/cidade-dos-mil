import { CONFIG } from '../config';

/** Busca o número de inscritos do canal de tempos em tempos (YouTube Data API v3, channels.list = 1 unidade de cota).
 *  Observação: o YouTube arredonda o número público (ex.: 1.234 vira 1.230). */
export function startLiveSubscribers(onValue: (n: number) => void): () => void {
  const { apiKey, channelId, intervaloMinutos } = CONFIG.youtube;
  if (!apiKey || !channelId) return () => {};
  let stopped = false;
  let timer = 0;
  const tick = async () => {
    if (stopped) return;
    if (!document.hidden) {
      try {
        const url = `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${encodeURIComponent(channelId)}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const j = await res.json();
          const st = j?.items?.[0]?.statistics;
          if (st && !st.hiddenSubscriberCount) {
            const n = Number(st.subscriberCount);
            if (Number.isFinite(n)) onValue(n);
          }
        }
      } catch { /* sem internet ou bloqueado: mantém o último valor */ }
    }
    timer = window.setTimeout(tick, Math.max(1, intervaloMinutos) * 60_000);
  };
  tick();
  return () => { stopped = true; clearTimeout(timer); };
}
