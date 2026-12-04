import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { type TestContext } from 'node:test'
import { pathToFileURL } from 'node:url'
import { assertToolchain } from '../scripts/toolchain.mjs'

function fixture(t: TestContext, { pixiNode = '26.13.1', pixiPnpm = '12.26.0', engine = '26.x', types = '^26.6.11' } = {}) {
	const directory = mkdtempSync(path.join(tmpdir(), 'blog-toolchain-'))
	t.after(() => rmSync(directory, { recursive: true, force: true }))
	const root = pathToFileURL(directory + path.sep)
	writeFileSync(new URL('.nvmrc', root), '26.13.1\r\n')
	writeFileSync(
		new URL('pixi.toml', root),
		`[workspace]\r\nname = "blog"\r\n[dependencies] # Project tools\r\nnodejs = '==${pixiNode}'\r\npnpm = "==${pixiPnpm}"\r\n[tasks]\r\ndev = "pnpm dev"\r\n`
	)
	writeFileSync(
		new URL('package.json', root),
		JSON.stringify({ engines: { node: engine }, packageManager: 'pnpm@12.26.0', devDependencies: { '@types/node': types } })
	)
	return { root, nodeVersion: '26.13.1', userAgent: 'pnpm/12.26.0 npm/? node/? win32 x64' }
}

test('accepts matching local pins and the actual Node and pnpm versions', t => {
	assert.deepEqual(assertToolchain(fixture(t)), { nodeVersion: '26.13.1', packageManager: 'pnpm@12.26.0' })
})

test('identifies the specific declaration that has drifted', t => {
	assert.throws(() => assertToolchain(fixture(t, { pixiNode: '26.12.1' })), /pixi\.toml.*nodejs.*26\.13\.1/)
	assert.throws(() => assertToolchain(fixture(t, { pixiPnpm: '12.25.1' })), /pixi\.toml.*pnpm.*12\.26\.0/)
	assert.throws(() => assertToolchain(fixture(t, { engine: '24.x' })), /engines\.node.*26\.x/)
	assert.throws(() => assertToolchain(fixture(t, { types: '^22.1.0' })), /@types\/node.*26/)
})

test('rejects a different local Node patch or pnpm version', t => {
	const options = fixture(t)
	assert.throws(() => assertToolchain({ ...options, nodeVersion: '26.14.0' }), /found Node\.js 26\.14\.0/)
	assert.throws(() => assertToolchain({ ...options, userAgent: 'pnpm/11.4.0' }), /found Node\.js 26\.13\.1 and pnpm 11\.4\.0/)
})

test('allows Vercel to manage the Node patch and rejects a different major', t => {
	const options = { ...fixture(t), cloud: true, userAgent: 'npm/12.2.0' }
	assert.equal(assertToolchain({ ...options, nodeVersion: '26.14.0' }).packageManager, 'pnpm@12.26.0')
	assert.throws(() => assertToolchain({ ...options, nodeVersion: '24.22.3' }), /Vercel must run Node\.js 26\.x/)
})
