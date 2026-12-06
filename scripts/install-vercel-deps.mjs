import { spawnSync } from 'node:child_process'
import { assertToolchain } from './toolchain.mjs'

const { packageManager } = assertToolchain({ cloud: true })
console.log(`Vercel toolchain: Node.js ${process.versions.node}, ${packageManager}`)
if (!process.env.npm_execpath) throw new Error('Run npm run install:vercel to install the Vercel build dependencies.')

const install = spawnSync(
	process.execPath,
	[process.env.npm_execpath, 'exec', '--yes', `--package=${packageManager}`, '--', 'pnpm', 'install', '--frozen-lockfile', '--prod=false'],
	{
		stdio: 'inherit'
	}
)
if (install.error) throw install.error
process.exitCode = install.status ?? 1
