import type { Envelope, Realtime } from '@nomercy-entertainment/rune';
import type { ShallowRef } from 'vue';

export interface KeepLoadedOptions<T> {
  readonly realtime: Pick<Realtime, 'on'>;
  readonly room: string;
  /** The events of the room after which the answer is loaded again. */
  readonly events: readonly string[];
  /** Reports its own failure; a failed load keeps the last answer. */
  readonly load: () => Promise<T>;
  /** The one place the answer is kept. */
  readonly target: ShallowRef<T>;
  readonly empty: T;
}

/** Loads now and after each named event of the room. The returned call stops it and empties the answer. */
export function keepLoaded<T>(options: KeepLoadedOptions<T>): () => void {
  let open = true;

  const reload = (): void => {
    void options.load().then((answer) => {
      if (open) {
        options.target.value = answer;
      }
    }, () => undefined);
  };

  const stopFollowing = options.realtime.on(options.room, (envelope: Envelope) => {
    if (options.events.includes(envelope.event)) {
      reload();
    }
  });

  reload();

  return () => {
    open = false;
    stopFollowing();
    options.target.value = options.empty;
  };
}
