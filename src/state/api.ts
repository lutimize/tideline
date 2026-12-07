// A stand-in sync server. It accepts ops after a delay and can be told to fail, so the optimistic
// path (apply now, confirm later, roll back on failure) is exercised for real in the browser.
import type { Op } from './ops';

export interface SyncServer {
  send(op: Op): Promise<void>;
  setFailing(on: boolean): void;
  isFailing(): boolean;
}

export function createSyncServer(latencyMs = 350): SyncServer {
  let failing = false;
  return {
    send(op) {
      const fail = failing;
      return new Promise((resolve, reject) =>
        setTimeout(() => (fail ? reject(new Error(`Sync rejected ${op.kind}`)) : resolve()), latencyMs),
      );
    },
    setFailing(on) {
      failing = on;
    },
    isFailing: () => failing,
  };
}
