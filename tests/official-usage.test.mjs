import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const importer = fileURLToPath(new URL('../tools/import-deepseek-usage.py', import.meta.url))
const start = '2026-12-30T00:00:00+08:00'
const end = '2026-12-31T00:00:00+08:00'
const flash = ['fixture-account', start, end, 'deepseek-flash', 'deepseek-flash']
const search = ['fixture-account', start, end, '', 'tool-search']
const scope = ['Harness', 'fixture-key', 'fixture-project', 'Harness 项目']

function fixture(t, mutate = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), 'dsh-official-usage-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const zip = join(folder, 'fixture.zip')
  const output = join(folder, 'official.json')
  const amount = [
    [...flash, ...scope.slice(0, 2), 'output_tokens', '0.000008', '150', ...scope.slice(2)],
    [...flash, ...scope.slice(0, 2), 'request_count', '', '2', ...scope.slice(2)],
    [...flash, ...scope.slice(0, 2), 'input_cache_miss_tokens', '0.000002', '380', ...scope.slice(2)],
    [...flash, ...scope.slice(0, 2), 'input_cache_hit_tokens', '0.00000004', '120', ...scope.slice(2)],
    [...search, ...scope.slice(0, 2), 'function_call', '0.005', '9', ...scope.slice(2)],
  ]
  const cost = [
    [...flash, 'Paid', '0.0019648000000000', 'CNY'],
    [...search, 'Paid', '0.0450000000000000', 'CNY'],
  ]
  mutate(amount, cost)
  const headers = 'user_id,start_time_iso,end_time_iso,model,name'
  const csv = [
    `${headers},api_key_name,api_key,type,price,amount,project_id,project_name\n${amount.map(row => row.join(',')).join('\n')}\n`,
    `${headers},wallet_type,cost,currency\n${cost.map(row => row.join(',')).join('\n')}\n`,
  ]
  execFileSync('python3', ['-c', [
    'import json, sys, zipfile',
    'with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as archive:',
    '    for kind, text in zip(("amount", "cost"), json.load(sys.stdin)):',
    '        archive.writestr(f"{kind}-fixture.csv", text.encode("utf-8-sig"))',
  ].join('\n'), zip], { input: JSON.stringify(csv) })
  return {
    output,
    run: () => spawnSync('python3', [importer, zip, '--date', '2026-12-30', '--output', output], { encoding: 'utf8' }),
  }
}

const official = {
  date: '2026-12-30',
  models: [{ model: 'deepseek-flash', requests: 2, tokens: 650, costCny: 0.0019648 }],
  search: { calls: 9, costCny: 0.045 },
}

test('the importer writes one official CNY day without identifiers or additive reimports', t => {
  const { output, run } = fixture(t)
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  const first = readFileSync(output, 'utf8')
  assert.deepEqual(JSON.parse(first), official)
  assert.doesNotMatch(first + result.stdout + result.stderr, /fixture-(account|key|project)/)
  assert.equal(run().status, 0)
  assert.equal(readFileSync(output, 'utf8'), first)
})

test('the importer does not attribute an account invoice to mixed scopes', t => {
  const variants = [
    rows => { rows[0][6] = 'fixture-key-other' },
    rows => { rows[0][5] = 'Other' },
    rows => { rows[0][10] = 'fixture-project-other' },
    rows => { rows[0][11] = 'Other' },
    (rows, invoices) => { invoices[0][0] = 'fixture-account-other' },
  ]
  for (const mutate of variants) {
    const { output, run } = fixture(t, mutate)
    writeFileSync(output, 'existing')
    const result = run()
    assert.equal(result.status, 1)
    assert.match(result.stderr, /scope|account/)
    assert.doesNotMatch(result.stdout + result.stderr, /fixture-(account|key|project)/)
    assert.equal(readFileSync(output, 'utf8'), 'existing')
  }
})

test('the importer only accepts exact, non-overlapping Beijing calendar-day buckets', t => {
  const variants = [
    rows => { rows[0][1] = '2026-12-30T00:00:00Z' },
    (rows, invoices) => { invoices[0][2] = '2026-12-30T23:00:00+08:00' },
    rows => { rows.push(['off-scope', '2026-12-29T00:00:00+08:00', end, ...rows[0].slice(3)]) },
  ]
  for (const mutate of variants) {
    const { output, run } = fixture(t, mutate)
    writeFileSync(output, 'existing')
    const result = run()
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Beijing calendar-day/)
    assert.equal(readFileSync(output, 'utf8'), 'existing')
  }
  const { output, run } = fixture(t, (rows, invoices) => {
    rows.push(['off-scope', '2026-12-29T00:00:00+08:00', start, ...rows[0].slice(3)])
    invoices.push(['off-scope', '2026-12-29T00:00:00+08:00', start, ...invoices[0].slice(3)])
  })
  assert.equal(run().status, 0)
  assert.deepEqual(JSON.parse(readFileSync(output, 'utf8')), official)
})

test('the importer rejects incomplete usage and unreconciled CNY invoices rather than inventing values', t => {
  const variants = [
    (rows, invoices) => { invoices[0][6] = '0.0019648100000000' },
    rows => { rows[0][8] = '' },
    rows => { rows.splice(1, 1) },
    rows => { rows.push([...rows[1]]) },
  ]
  for (const mutate of variants) {
    const { output, run } = fixture(t, mutate)
    writeFileSync(output, 'existing')
    const result = run()
    assert.equal(result.status, 1)
    assert.match(result.stderr, /invoice|amount|decimal/)
    assert.equal(readFileSync(output, 'utf8'), 'existing')
  }
})

test('the plugin reads only a valid sanitized official day and treats missing or invalid files as unavailable', async t => {
  const { readOfficialUsage } = await import('../src/official-usage.ts')
  const { output, run } = fixture(t)
  assert.equal(readOfficialUsage(output), undefined)
  assert.equal(run().status, 0)
  assert.deepEqual(readOfficialUsage(output), official)

  const row = official.models[0]
  const invalid = [
    '{',
    JSON.stringify({ ...official, date: '2026-02-30' }),
    JSON.stringify({ ...official, models: [{ ...row, tokens: 1.5 }] }),
    JSON.stringify({ ...official, models: [row, row] }),
    JSON.stringify({ ...official, models: [{ ...row, costCny: -1 }] }),
    JSON.stringify({ ...official, models: [{ ...row, requests: 9007199254740992 }] }),
    JSON.stringify({ ...official, models: [{ ...row, api_key: 'should-not-be-in-json' }] }),
    JSON.stringify({ ...official, search: { ...official.search, calls: '9' } }),
  ]
  for (const text of invalid) {
    writeFileSync(output, text)
    assert.equal(readOfficialUsage(output), undefined)
  }
})
