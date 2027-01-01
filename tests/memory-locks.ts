/** The part of Web Locks that an exchange uses, shared by every window given the same instance. */
export function memoryLocks(): LockManager {
  const held = new Set<string>()
  return {
    query: () => Promise.reject(new Error('Not simulated')),
    async request<T>(name: string, options: LockOptions | LockGrantedCallback<T>, callback?: LockGrantedCallback<T>): Promise<T> {
      if (typeof options === 'function' || !callback || !options.ifAvailable) throw new Error('Only non-waiting requests are simulated')
      if (held.has(name)) return callback(null)
      held.add(name)
      try {
        return await callback({ name, mode: 'exclusive' })
      } finally {
        held.delete(name)
      }
    },
  }
}
