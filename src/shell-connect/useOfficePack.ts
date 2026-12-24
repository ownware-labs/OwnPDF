import { useCallback, useEffect, useRef, useState } from 'react';
import type { PackState } from '../core/officePack.ts';
import { checkPack, isOwnComputer, loadPack, restartForPack } from '../storage/officePack.ts';

/** Looks for the Office pack when a tool first needs it. */
export function useOfficePack(needed: boolean) {
  const [pack, setPack] = useState<PackState>({ kind: 'checking' });
  const [waiting, setWaiting] = useState(false);
  const asked = useRef(false);
  const loading = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    const stop = new AbortController();
    loading.current = stop;
    let shown = 0;
    void loadPack((done, total) => {
      // Many small parts arrive. The bar needs only some of them.
      if (done && done < total && done - shown < total / 200) return;
      shown = done;
      setPack({ kind: 'loading', done, total });
    }, stop.signal).then(setPack);
  }, []);

  useEffect(() => {
    if (!needed || asked.current) return;
    asked.current = true;
    void checkPack().then((state) => {
      if (state.kind === 'offered' && isOwnComputer()) load();
      else setPack(state);
    });
  }, [needed, load]);

  const cancel = useCallback(() => loading.current?.abort(), []);
  const restart = useCallback(() => {
    setWaiting(true);
    void restartForPack();
  }, []);
  return { pack, waiting, load, cancel, restart };
}
