/** localStorage that never throws, with names of its own beside those of Giữ Nước: a private window or a full disk just means nothing is remembered. */
const key = (k: string) => 'loa-thanh.' + k
export const store = {
  /** while true nothing is written down */
  deaf: false,
  get<T>(k: string): T | null {
    try { const v = localStorage.getItem(key(k)); return v === null ? null : (JSON.parse(v) as T) } catch { return null }
  },
  set(k: string, v: unknown) { if (this.deaf) return; try { localStorage.setItem(key(k), JSON.stringify(v)) } catch { /* not remembered */ } },
  drop(k: string) { if (this.deaf) return; try { localStorage.removeItem(key(k)) } catch { /* nothing to drop */ } },
}
