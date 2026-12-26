/** All twenty generals. Built on first use, kept for good. */
import type { HeroId } from '../core/types.ts'
import type { HeroModel } from './types.ts'
import { heroesA } from './heroesA.ts'
import { heroesB } from './heroesB.ts'
import { heroesC } from './heroesC.ts'

const make = { ...heroesA, ...heroesB, ...heroesC } as Record<HeroId, () => HeroModel>
const done = new Map<HeroId, HeroModel>()
export function heroModel(id: HeroId): HeroModel {
  let m = done.get(id)
  if (!m) done.set(id, (m = make[id]()))
  return m
}
