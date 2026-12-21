import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KEYS } from './storage'
import { FakeCloud } from './__fixtures__/fakeCloud'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { CloudRow, Put } from './sync'

/**
 * Drives the real sync cycle (`startSync` → `runCycle`) against a fake Supabase
 * client backed by FakeCloud, covering the moments that decide whether data
 * survives: a device's first run, a replace that must win, and a tap while a
 * cycle is still talking to the cloud.
 */

const USER = { id: 'user-1', email: 'me@example.com' }

const env = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('./supabase', () => ({
  get supabase() { return env.client },
  inPlainWords: (error: { message: string }) => error.message,
}))

/** The most rows the server gives at once, whatever is asked for. */
const MAX_ROWS = 2

function fakeClient(cloud: FakeCloud, sent: Put[][], onSend: () => void, onRead: () => void) {
  const query = () => {
    let rows = [...cloud.rows.values()]
    const b = {
      select: () => b,
      eq: () => b,
      gt: (column: 'updated_at' | 'key', v: string) => { rows = rows.filter(r => r[column] > v); return b },
      in: (_c: string, keys: string[]) => { rows = rows.filter(r => keys.includes(r.key)); return b },
      order: (column: 'key') => { rows.sort((x, y) => (x[column] < y[column] ? -1 : 1)); return b },
      limit: (n: number) => { rows = rows.slice(0, Math.min(n, MAX_ROWS)); return b },
      then: (resolve: (v: { data: CloudRow[]; error: null }) => unknown) => {
        const data = rows.map(r => ({ ...r }))
        onRead()
        return Promise.resolve({ data, error: null }).then(resolve)
      },
    }
    return b
  }
  return {
    auth: {
      getSession: async () => ({ data: { session: { user: USER } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
    },
    from: () => query(),
    rpc: async (_fn: string, args: { p_rows: Put[] }) => {
      sent.push(args.p_rows)
      onSend()
      return { data: cloud.put(args.p_rows), error: null }
    },
  }
}

let cloud: FakeCloud
let sent: Put[][]
let onSend: () => void
let onRead: () => void

const get = (key: string) => {
  const raw = localStorage.getItem(key)
  return raw == null ? undefined : JSON.parse(raw)
}
const set = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
const ids = (v: unknown) => (v as { id: string }[]).map(x => x.id)

async function boot() {
  vi.resetModules()
  const sync = await import('./sync')
  const storage = await import('./storage')
  await sync.startSync()
  return { ...sync, ...storage }
}

beforeEach(() => {
  cloud = new FakeCloud()
  sent = []
  onSend = () => {}
  onRead = () => {}
  env.client = fakeClient(cloud, sent, () => onSend(), () => onRead())
  vi.stubGlobal('localStorage', memoryStorage())
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {} })
  vi.stubGlobal('window', { setInterval: () => 0, addEventListener: () => {} })
})

describe('sync cycle', () => {
  it('a fresh device pulls the meds before uploading anything', async () => {
    cloud.put([{ key: KEYS.MEDICINES, raw: JSON.stringify([{ id: 'vitd' }]), deleted: false, base: null }])
    set(KEYS.MEDICINES, [])   // onboarding's empty starter list

    await boot()

    expect(ids(get(KEYS.MEDICINES))).toEqual(['vitd'])
    expect(ids(cloud.value(KEYS.MEDICINES))).toEqual(['vitd'])
    // Nothing was ever offered to the cloud as an empty list.
    const offered = sent.flat().filter(p => p.key === KEYS.MEDICINES).map(p => p.raw)
    expect(offered).not.toContain('[]')
  })

  it('pulls every row, even while another device is saving', async () => {
    const days = ['01', '02', '03', '04', '05'].map(d => KEYS.sleepDay(`2026-12-${d}`))
    cloud.put(days.map(key => ({ key, raw: '{"bed":23}', deleted: false, base: null })))
    // Between two pages, a day already read is saved again and becomes the newest.
    onRead = () => {
      onRead = () => {}
      cloud.put([{ key: days[0], raw: '{"bed":22}', deleted: false, base: 1 }])
    }
    const app = await boot()
    expect(days.map(get).slice(1)).toEqual(Array(4).fill({ bed: 23 }))

    // And the day that changed meanwhile comes with the next pull.
    await app.sync('pull')
    expect(get(days[0])).toEqual({ bed: 22 })
  })

  it("the original device's first run on new code keeps its own meds", async () => {
    // Cloud was polluted by another device's empty list under the old code.
    cloud.put([{ key: KEYS.MEDICINES, raw: '[]', deleted: false, base: null }])
    set(KEYS.MEDICINES, [{ id: 'vitd' }, { id: 'omega' }])
    // Sync state left behind by the old push-only code: hashes, no versions.
    set(KEYS.SYNC_STATE, { userId: USER.id, lastPushAt: 1, keys: { [KEYS.MEDICINES]: { hash: 'x:1', updatedAt: 'y' } } })

    await boot()

    expect(ids(get(KEYS.MEDICINES))).toEqual(['vitd', 'omega'])
    expect(ids(cloud.value(KEYS.MEDICINES))).toEqual(['vitd', 'omega'])
    expect(get(KEYS.SYNC_STATE).reconciled).toBe(true)
  })

  it('replace makes the cloud an exact copy of this device', async () => {
    cloud.put([
      { key: KEYS.MEDICINES, raw: JSON.stringify([{ id: 'a' }, { id: 'b' }]), deleted: false, base: null },
      { key: KEYS.SKINCARE, raw: JSON.stringify([{ id: 'k' }]), deleted: false, base: null },
    ])
    const sync = await boot()
    expect(ids(get(KEYS.MEDICINES))).toEqual(['a', 'b'])

    // What Settings does for a replace restore.
    localStorage.clear()
    set(KEYS.MEDICINES, [{ id: 'a' }])
    set(KEYS.SETTINGS, { theme: 'vault' })
    sync.markThisDeviceAuthoritative()
    await sync.sync('pull')

    expect(ids(cloud.value(KEYS.MEDICINES))).toEqual(['a'])
    expect(cloud.value(KEYS.SKINCARE)).toBeUndefined()
    expect(cloud.value(KEYS.SETTINGS)).toEqual({ theme: 'vault' })
    expect(ids(get(KEYS.MEDICINES))).toEqual(['a'])
    expect(localStorage.getItem(KEYS.SYNC_OVERWRITE)).toBeNull()
  })

  it('rebuilds the open screens before it sends anything, so a tap never undoes a merge', async () => {
    set(KEYS.MEDICINES, [{ id: 'mine' }])
    const app = await boot()

    // Another device adds a medicine; this one has a change of its own to send.
    const row = cloud.rows.get(KEYS.MEDICINES)!
    cloud.put([{ key: KEYS.MEDICINES, raw: JSON.stringify([{ id: 'mine' }, { id: 'theirs' }]), deleted: false, base: row.version }])
    set(KEYS.SETTINGS, { theme: 'vault' })

    const before = app.outsideChanges()
    let rebuilt = 0
    onSend = () => {
      onSend = () => {}
      rebuilt = app.outsideChanges() - before
      // The tap: a screen adds to the list it is showing, which is what is stored.
      app.writeJSON(KEYS.MEDICINES, [...app.readJSON<{ id: string }[]>(KEYS.MEDICINES, []), { id: 'tapped' }])
    }
    await app.sync('pull')
    await app.sync('push')   // the timer's next tick

    expect(rebuilt).toBe(1)
    expect(ids(cloud.value(KEYS.MEDICINES))).toEqual(['mine', 'theirs', 'tapped'])
  })

  it('leaves the screens alone when a pull brings nothing new', async () => {
    set(KEYS.MEDICINES, [{ id: 'mine' }])
    const app = await boot()
    const before = app.outsideChanges()

    await app.sync('pull')

    expect(app.outsideChanges()).toBe(before)
  })
})
