import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { packageManager } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
if (!/^pnpm@\d+\.\d+\.\d+$/.test(packageManager) || !process.env.npm_execpath) {
	throw new Error('Run npm run install:vercel with an exact pnpm packageManager version.')
}

const install = spawnSync(
	process.execPath,
	[process.env.npm_execpath, 'exec', '--yes', `--package=${packageManager}`, '--', 'pnpm', 'install', '--frozen-lockfile', '--prod=false'],
	{
		stdio: 'inherit'
	}
)
if (install.error) throw install.error
process.exitCode = install.status ?? 1
