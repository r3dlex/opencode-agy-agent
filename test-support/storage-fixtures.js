export const memoryStorage = () => {
  const map = new Map()
  return {
    map,
    get: async (k) => map.get(k),
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => map.delete(k),
  }
}
