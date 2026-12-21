// Lets Node run the repository's TypeScript directly. Node strips types itself,
// but app code imports without file extensions (`'../model'`), as Vite allows.
// This hook retries such imports with `.ts` and `/index.ts`.
import { registerHooks } from 'node:module'

const unresolved = new Set(['ERR_MODULE_NOT_FOUND', 'ERR_UNSUPPORTED_DIR_IMPORT'])

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if (!unresolved.has(error?.code) || !/^\.\.?\//.test(specifier) || /\.[cm]?[jt]s$/.test(specifier)) throw error
      for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
        try {
          return nextResolve(candidate, context)
        } catch {
          // Try the next candidate.
        }
      }
      throw error
    }
  },
})
