// Lets Node's built-in test runner load the app's TypeScript sources directly: resolves the `@/` alias and
// extensionless relative imports to `.ts` files. (Node strips the types itself; JSX/.tsx is not supported.)
import { existsSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SRC = path.resolve(import.meta.dirname, '../src')

function toSourceFile(url) {
  const file = fileURLToPath(url)
  for (const candidate of [file, `${file}.ts`, path.join(file, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return pathToFileURL(candidate).href
  }
  return url
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      return { url: toSourceFile(pathToFileURL(path.join(SRC, specifier.slice(2))).href), shortCircuit: true }
    }
    const parent = context.parentURL ?? ''
    if (specifier.startsWith('.') && parent.startsWith('file:') && !parent.includes('/node_modules/')) {
      return { url: toSourceFile(new URL(specifier, parent).href), shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
})
