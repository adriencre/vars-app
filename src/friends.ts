// Groupe privé : positions diffusées en direct par Supabase Realtime, sans base de données ni compte.
import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
export type Friend = { id: string; name: string; hue: number; p: [number, number]; ele: number | null; acc: number; t: number; where: string }
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined, KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined
export const ready = !!(URL_ && KEY)
const FKEY = 'fb-friends'
export const friends = new Map<string, Friend>(JSON.parse(localStorage.getItem(FKEY) ?? '[]'))
let ch: RealtimeChannel | null = null, client: ReturnType<typeof createClient> | null = null
let last: Friend | null = null, sent = 0

// 16 caractères tirés de 32 symboles = 80 bits : le code est le seul secret du groupe.
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789x'[b & 31]).join('')
export const cleanCode = (s: string) => (s.match(/[a-z2-9]{16}(?![a-z0-9])/i)?.[0] ?? '').toLowerCase()

/** Rien de ce qui arrive du réseau n'est supposé bien formé. */
function parse(x: any): Friend | null {
  if (!x || typeof x.id !== 'string' || x.id.length > 40 || typeof x.name !== 'string' || !Array.isArray(x.p)) return null
  const [a, b] = x.p.map(Number)
  if (!(Math.abs(a) <= 180 && Math.abs(b) <= 90) || !Number.isFinite(x.t)) return null
  return { id: x.id, name: x.name.slice(0, 20), hue: (Number(x.hue) || 0) % 360, p: [a, b], ele: Number.isFinite(x.ele) ? x.ele : null, acc: Number(x.acc) || 0, t: Math.min(x.t, Date.now()), where: String(x.where ?? '').slice(0, 60) }
}
const flush = () => { if (ch && last) { sent = Date.now(); ch.send({ type: 'broadcast', event: 'pos', payload: last }) } }

export function join(code: string, me: string, onChange: (online: boolean) => void) {
  leave(false)
  client ??= createClient(URL_!, KEY!)
  const save = () => { localStorage.setItem(FKEY, JSON.stringify([...friends])); onChange(true) }
  ch = client.channel('fb-' + code)
    .on('broadcast', { event: 'pos' }, ({ payload }) => { const f = parse(payload); if (f && f.id !== me && (friends.has(f.id) || friends.size < 20)) { friends.set(f.id, f); save() } })
    .on('broadcast', { event: 'hello' }, flush)
    .on('broadcast', { event: 'bye' }, ({ payload }) => { if (friends.delete(String(payload?.id))) save() })
    .subscribe(s => {
      onChange(s === 'SUBSCRIBED')
      if (s === 'SUBSCRIBED') { ch!.send({ type: 'broadcast', event: 'hello', payload: {} }); flush() }
    })
}
export function share(f: Friend, moving: boolean) {
  last = f
  if (Date.now() - sent > (moving ? 8000 : 30000)) flush()
}
/** `forget` : on quitte vraiment le groupe, ma position disparaît chez les autres. */
export async function leave(forget: boolean, me?: string) {
  const c = ch; ch = null
  if (forget) { friends.clear(); localStorage.removeItem(FKEY); last = null; if (c) await c.send({ type: 'broadcast', event: 'bye', payload: { id: me } }) }
  if (c) client?.removeChannel(c)
}
