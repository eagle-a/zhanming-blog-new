const explicitBundler = process.argv.some(arg => ['--webpack', '--turbo', '--turbopack'].includes(arg))
// Windows can reject Turbopack's generated links to external dependencies.
if (process.platform === 'win32' && !explicitBundler) process.argv.push('--webpack')

await import('next/dist/bin/next')
