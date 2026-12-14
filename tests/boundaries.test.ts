import { ESLint } from 'eslint'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

describe('dependency boundaries', () => {
  let root: string
  const eslint = new ESLint()

  beforeAll(async () => {
    root = await mkdtemp(join(process.cwd(), 'src', '__boundaries-'))
    for (const dir of ['core', 'infra', 'shared', 'modules/one', 'modules/two', 'app']) {
      await mkdir(join(root, 'src', dir), { recursive: true })
    }
    for (const file of ['core/model.ts', 'infra/store.ts', 'modules/two/index.ts', 'modules/two/private.ts']) {
      await writeFile(join(root, 'src', file), 'export const value = 1\n')
    }
  })

  afterAll(async () => {
    if (root) await rm(root, { recursive: true, force: true })
  })

  async function violations(from: string, source: string) {
    const [result] = await eslint.lintText(source, { filePath: join(root, 'src', from) })
    if (!result) throw new Error('ESLint returned no result')
    return result.messages.filter((message) => message.ruleId?.startsWith('boundaries/')).map((message) => message.message)
  }

  it('rejects core depending on infrastructure', async () => {
    expect(await violations('core/example.ts', "import '../infra/store'\n")).not.toHaveLength(0)
  })

  it('allows infrastructure to depend on core', async () => {
    expect(await violations('infra/example.ts', "import '../core/model'\n")).toEqual([])
  })

  it('allows only type imports from core in shared', async () => {
    expect(await violations('shared/example.ts', "import type { value } from '../core/model'\n")).toEqual([])
    expect(await violations('shared/example.ts', "import '../core/model'\n")).not.toHaveLength(0)
  })

  it('allows other modules through their public entry point only', async () => {
    expect(await violations('modules/one/example.ts', "import '../two/index'\n")).toEqual([])
    expect(await violations('modules/one/example.ts', "import '../two/private'\n")).not.toHaveLength(0)
  })

  it('rejects a feature importing infrastructure', async () => {
    expect(await violations('modules/one/example.ts', "import '../../infra/store'\n")).not.toHaveLength(0)
  })
})