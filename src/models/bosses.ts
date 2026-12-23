/** The great creatures: three bosses, the dragon and Thủy Tinh. */
import type { BossPuppet } from './types.ts'
import { makeHoTinh } from './boss/hoTinh.ts'
import { makeMocTinh } from './boss/mocTinh.ts'
import { makeNguTinh } from './boss/nguTinh.ts'

export { makeDragon } from './boss/dragon.ts'
export { makeThuyTinh } from './boss/thuyTinh.ts'

export type BossKind = 'hoTinh' | 'mocTinh' | 'nguTinh'

export function makeBoss(kind: BossKind): BossPuppet {
  return kind === 'nguTinh' ? makeNguTinh() : kind === 'mocTinh' ? makeMocTinh() : makeHoTinh()
}
