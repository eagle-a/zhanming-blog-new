// These destinations are inserted by the editor when a local file is dragged or pasted.
export function rewriteLocalImages(markdown: string, resolve: (id: string) => string | undefined): string {
	return markdown.replace(/(!\[[^\]\n]*\]\(\s*<?)local-image:([a-z0-9-]+)(?=[>\s)])/gi, (match, prefix: string, id: string) => {
		const url = resolve(id)
		return url ? `${prefix}${url}` : match
	})
}
