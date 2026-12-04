import { readFileSync } from 'node:fs'

export function assertToolchain({
	root = new URL('../', import.meta.url),
	nodeVersion = process.versions.node,
	userAgent = process.env.npm_config_user_agent,
	cloud = false
} = {}) {
	const read = name => readFileSync(new URL(name, root), 'utf8')
	const packageJson = JSON.parse(read('package.json'))
	const pinnedNode = read('.nvmrc').trim()
	const pinnedPnpm = /^pnpm@(\d+\.\d+\.\d+)$/.exec(packageJson.packageManager)?.[1]
	const nodeMajor = /^(\d+)\.\d+\.\d+$/.exec(pinnedNode)?.[1]
	if (!nodeMajor) throw new Error('.nvmrc must pin an exact Node.js version, such as 26.13.1.')
	if (!pinnedPnpm) throw new Error('package.json packageManager must pin an exact pnpm version, such as pnpm@12.26.0.')

	const dependencies = read('pixi.toml')
		.split(/(?=^[ \t]*\[)/m)
		.find(section => /^[ \t]*\[[ \t]*dependencies[ \t]*\][ \t]*(?:#[^\r\n]*)?\r?\n/.test(section))
	const pins = Object.fromEntries(
		Array.from(dependencies?.matchAll(/^[ \t]*(nodejs|pnpm)[ \t]*=[ \t]*(["'])==(\d+\.\d+\.\d+)\2[ \t]*(?:#[^\r\n]*)?\r?$/gm) ?? [], match => [
			match[1],
			match[3]
		])
	)
	if (pins.nodejs !== pinnedNode) throw new Error(`Set pixi.toml [dependencies] nodejs = "==${pinnedNode}" to match .nvmrc.`)
	if (pins.pnpm !== pinnedPnpm) throw new Error(`Set pixi.toml [dependencies] pnpm = "==${pinnedPnpm}" to match package.json packageManager.`)
	if (packageJson.engines?.node !== `${nodeMajor}.x`) throw new Error(`Set package.json engines.node to "${nodeMajor}.x" to match .nvmrc.`)
	if (!new RegExp(`^[~^]?${nodeMajor}\\.\\d+\\.\\d+$`).test(packageJson.devDependencies?.['@types/node'])) {
		throw new Error(`Set package.json @types/node to a version in major ${nodeMajor}.`)
	}

	if (cloud) {
		if (nodeVersion.split('.')[0] !== nodeMajor) throw new Error(`Vercel must run Node.js ${nodeMajor}.x. Found ${nodeVersion}.`)
	} else {
		const runningPnpm = /^pnpm\/(\S+)/.exec(userAgent ?? '')?.[1]
		if (nodeVersion !== pinnedNode || runningPnpm !== pinnedPnpm) {
			throw new Error(
				`Expected Node.js ${pinnedNode} and pnpm ${pinnedPnpm}; found Node.js ${nodeVersion} and pnpm ${runningPnpm ?? 'unknown'}. Re-run through Pixi.`
			)
		}
	}

	return { nodeVersion: pinnedNode, packageManager: packageJson.packageManager }
}
