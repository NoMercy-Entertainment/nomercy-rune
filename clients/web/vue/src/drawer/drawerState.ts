import { computed, reactive } from 'vue';

// Which drawers are open, by the id the server gave each one. A drawer the page never named has no entry.
const openIds = reactive(new Set<string>());

export function isDrawerOpen(id: string): boolean {
  return openIds.has(id);
}

export function openDrawer(id: string): void {
  openIds.add(id);
}

export function closeDrawer(id: string): void {
  openIds.delete(id);
}

/** The open flag of one drawer as a ref-like pair the host binds. */
export function useDrawerOpen(id: () => string) {
  return computed(() => isDrawerOpen(id()));
}
