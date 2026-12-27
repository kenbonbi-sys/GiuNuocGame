/**
 * Where the worlds lie on the network: a project of Supabase with the migrations of supabase/migrations in it, and anonymous
 * sign-in turned on. The key is the publishable one and may be seen by anybody; the secret one never comes near a page.
 * Empty: there is no network, worlds are kept in the browser only, and nothing in the game speaks of it.
 */
import type { Place } from './cloud.ts'
const HERE: Place = { url: '', key: '' }
export const PLACE: Place = { url: import.meta.env.VITE_LOA_URL || HERE.url, key: import.meta.env.VITE_LOA_KEY || HERE.key }
