import type { World } from '../../src/loa/core/types.ts'
/** A made-up world with one chieftain and nobody else: the crew as the parts expect it. */
export function alone(w: World): World {
  w.crew = [{ get self() { return w.s.self }, get me() { return w.me }, get input() { return w.input } }]
  w.turn = 0; w.as = (_, f) => f(); w.best = (k, base) => w.me.stat(k, base); w.close = () => w.s.self
  w.s.pals ??= []; w.s.self.who = 0
  return w
}
