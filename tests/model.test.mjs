import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../src/model.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { safeUrl, formatDate, filterRows, categories, emptySettings } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
test('URL validation rejects executable and malformed schemes', () => {
  assert.equal(safeUrl('javascript:alert(1)'), undefined)
  assert.equal(safeUrl('data:text/html,hello'), undefined)
  assert.equal(safeUrl('not a url'), undefined)
  assert.equal(safeUrl('https://example.org'), 'https://example.org/')
  assert.equal(safeUrl('mailto:archive@example.org'), 'mailto:archive@example.org')
})
test('search and category filters combine', () => {
  const rows = [{ title: 'Markets', category: 'Economics', author: 'A' }, { title: 'Logic', category: 'Mathematics', author: 'B' }]
  assert.deepEqual(filterRows(rows, ' markets ', 'Economics'), [rows[0]])
  assert.deepEqual(filterRows(rows, 'B', 'Economics'), [])
  assert.deepEqual(filterRows(rows, '', ''), rows)
})
test('missing dates and personal data have safe defaults', () => {
  assert.equal(formatDate(null), 'Undated')
  assert.equal(formatDate('invalid'), 'Undated')
  assert.equal(categories.length, 7)
  assert.deepEqual(emptySettings.biography, {})
})