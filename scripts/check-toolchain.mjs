import { assertToolchain } from './toolchain.mjs'

try {
	const { nodeVersion, packageManager } = assertToolchain()
	console.log(`Toolchain OK (Node.js ${nodeVersion}, ${packageManager})`)
} catch (error) {
	console.error(error.message)
	process.exitCode = 1
}
