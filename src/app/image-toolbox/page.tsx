'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { motion } from 'motion/react'
import { ANIMATION_DELAY, INIT_DELAY } from '@/consts'
import { DialogModal } from '@/components/dialog-modal'

type ConvertedMeta = {
	url: string
	size: number
}

type SelectedImage = {
	file: File
	preview: string
	width: number
	height: number
	converted?: ConvertedMeta
	converting?: boolean
}

const MAX_NAME_LENGTH = 32

function getFileExtension(name: string) {
	const idx = name.lastIndexOf('.')
	return idx >= 0 ? name.slice(idx) : ''
}

function formatFileName(name: string) {
	if (name.length <= MAX_NAME_LENGTH) return name
	const ext = getFileExtension(name)
	if (!ext) {
		return `${name.slice(0, MAX_NAME_LENGTH - 3)}...`
	}
	const maxBaseLength = Math.max(1, MAX_NAME_LENGTH - ext.length - 3)
	return `${name.slice(0, maxBaseLength)}...${ext}`
}

function formatBytes(bytes: number) {
	if (bytes < 1024) return `${bytes.toFixed(0)} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

async function fileToWebp(file: File, quality: number, maxWidth?: number) {
	const bitmap = await createImageBitmap(file)
	const canvas = document.createElement('canvas')

	try {
		const ratio = maxWidth ? Math.min(1, maxWidth / bitmap.width) : 1
		canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
		canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
		const ctx = canvas.getContext('2d')
		if (!ctx) throw new Error('无法初始化画布')
		ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
	} finally {
		bitmap.close()
	}

	return new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(
			result => {
				if (result?.type === 'image/webp') resolve(result)
				else reject(new Error('无法生成 WEBP 文件'))
			},
			'image/webp',
			quality
		)
	})
}

export default function Page() {
	const [images, setImages] = useState<SelectedImage[]>([])
	const [quality, setQuality] = useState(0.8)
	const [limitMaxWidth, setLimitMaxWidth] = useState(false)
	const [maxWidth, setMaxWidth] = useState(1200)
	const [batchConverting, setBatchConverting] = useState(false)
	const [comparePreview, setComparePreview] = useState<string | null>(null)
	const [isDragging, setIsDragging] = useState(false)
	const [importFailures, setImportFailures] = useState<string[]>([])
	const [conversionError, setConversionError] = useState('')
	const hasImages = images.length > 0
	const hasConverted = images.some(item => !!item.converted)
	const comparison = images.find(item => item.preview === comparePreview)
	const imagesRef = useRef<SelectedImage[]>([])
	const mounted = useRef(false)
	const dragCounterRef = useRef(0)

	const updateImages = useCallback((next: SelectedImage[]) => {
		imagesRef.current = next
		setImages(next)
	}, [])

	const handleFiles = useCallback(
		async (fileList: FileList | null) => {
			if (!fileList?.length) return
			const decoded: Omit<SelectedImage, 'preview'>[] = []
			const failures: string[] = []
			for (const file of Array.from(fileList)) {
				try {
					const bitmap = await createImageBitmap(file)
					decoded.push({ file, width: bitmap.width, height: bitmap.height })
					bitmap.close()
				} catch {
					failures.push(file.name)
				}
				if (!mounted.current) return
			}

			const next = [...imagesRef.current]
			for (const item of decoded) {
				const { name, size, lastModified } = item.file
				const exists = next.some(({ file }) => file.name === name && file.size === size && file.lastModified === lastModified)
				if (!exists) next.push({ ...item, preview: URL.createObjectURL(item.file) })
			}
			updateImages(next)
			setImportFailures(failures)
		},
		[updateImages]
	)

	const handleDragEnter = useCallback((event: DragEvent<HTMLLabelElement>) => {
		event.preventDefault()
		event.stopPropagation()
		dragCounterRef.current += 1
		setIsDragging(true)
	}, [])

	const handleDragOver = useCallback((event: DragEvent<HTMLLabelElement>) => {
		event.preventDefault()
		event.stopPropagation()
	}, [])

	const handleDragLeave = useCallback((event: DragEvent<HTMLLabelElement>) => {
		event.preventDefault()
		event.stopPropagation()
		dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
		if (dragCounterRef.current === 0) {
			setIsDragging(false)
		}
	}, [])

	const handleDrop = useCallback(
		(event: DragEvent<HTMLLabelElement>) => {
			event.preventDefault()
			event.stopPropagation()
			setIsDragging(false)
			dragCounterRef.current = 0
			handleFiles(event.dataTransfer?.files ?? null)
		},
		[handleFiles]
	)

	const totalSize = useMemo(() => {
		const bytes = images.reduce((acc, item) => acc + item.file.size, 0)
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
		return `${(bytes / 1024 / 1024).toFixed(2)} MB`
	}, [images])

	const convertImage = useCallback(
		async (preview: string) => {
			const target = imagesRef.current.find(item => item.preview === preview)
			if (!target || target.converting) return true
			updateImages(imagesRef.current.map(item => (item === target ? { ...item, converting: true } : item)))
			try {
				const blob = await fileToWebp(target.file, quality, limitMaxWidth ? maxWidth : undefined)
				const current = imagesRef.current.find(item => item.preview === preview)
				if (!current) return true
				const converted = { url: URL.createObjectURL(blob), size: blob.size }
				if (current.converted) URL.revokeObjectURL(current.converted.url)
				updateImages(imagesRef.current.map(item => (item === current ? { ...item, converting: false, converted } : item)))
				return true
			} catch {
				if (!imagesRef.current.some(item => item.preview === preview)) return true
				updateImages(imagesRef.current.map(item => (item.preview === preview ? { ...item, converting: false } : item)))
				return false
			}
		},
		[quality, limitMaxWidth, maxWidth, updateImages]
	)

	async function handleConvertImage({ preview, file }: SelectedImage) {
		setConversionError('')
		if (!(await convertImage(preview))) setConversionError(`无法转换 ${file.name}，请重试。`)
	}

	async function handleConvertAll() {
		if (batchConverting) return
		const batch = imagesRef.current
		setBatchConverting(true)
		setConversionError('')
		try {
			const failures: string[] = []
			for (const { preview, file } of batch) {
				if (!(await convertImage(preview))) failures.push(file.name)
			}
			if (mounted.current && failures.length) setConversionError(`无法转换：${failures.join('、')}`)
		} finally {
			if (mounted.current) setBatchConverting(false)
		}
	}

	function handleDownloadImage({ file, converted }: SelectedImage) {
		if (!converted) return
		const link = document.createElement('a')
		link.href = converted.url
		link.download = `${file.name.replace(/\.[^.]+$/, '')}.webp`
		document.body.appendChild(link)
		link.click()
		link.remove()
	}

	function handleRemoveImage({ preview, converted }: SelectedImage) {
		updateImages(imagesRef.current.filter(item => item.preview !== preview))
		URL.revokeObjectURL(preview)
		if (converted) URL.revokeObjectURL(converted.url)
		if (comparePreview === preview) setComparePreview(null)
	}

	useEffect(() => {
		mounted.current = true
		return () => {
			mounted.current = false
			for (const { preview, converted } of imagesRef.current) {
				URL.revokeObjectURL(preview)
				if (converted) URL.revokeObjectURL(converted.url)
			}
			imagesRef.current = []
		}
	}, [])

	const closeComparison = () => setComparePreview(null)

	return (
		<div className='relative px-6 pt-32 pb-12 text-sm max-sm:pt-28'>
			<div className='mx-auto flex max-w-3xl flex-col gap-6'>
				<motion.div
					initial={{ opacity: 0, scale: 0.9 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ delay: INIT_DELAY }}
					className='space-y-2 text-center'>
					<p className='text-secondary text-xs tracking-[0.2em] uppercase'>Image Toolbox</p>
					<h1 className='text-2xl font-semibold'>PNG / JPG 转 WEBP</h1>
					<p className='text-secondary'>选择图片 → 调整质量 → 一键转换下载</p>
				</motion.div>

				<motion.label
					initial={{ opacity: 0, scale: 0.9 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ delay: INIT_DELAY + ANIMATION_DELAY }}
					onDragEnter={handleDragEnter}
					onDragOver={handleDragOver}
					onDragLeave={handleDragLeave}
					onDrop={handleDrop}
					className={`group hover:border-brand/20 card relative flex cursor-pointer flex-col items-center justify-center gap-3 text-center transition-colors hover:bg-white/80 ${
						isDragging ? 'border-brand bg-white' : ''
					}`}>
					<input
						type='file'
						accept='image/*'
						multiple
						className='hidden'
						onChange={event => {
							void handleFiles(event.currentTarget.files)
							event.currentTarget.value = ''
						}}
					/>
					<div className='bg-brand/10 text-brand/60 group-hover:bg-brand/10 flex h-20 w-20 items-center justify-center rounded-full text-3xl transition'>
						📷
					</div>
					<div>
						<p className='text-base font-medium'>点击或拖拽图片</p>
						<p className='text-secondary text-xs'>支持 PNG、JPG 等格式。HEIC 支持取决于浏览器。</p>
					</div>
				</motion.label>

				{importFailures.length > 0 && (
					<p role='alert' className='break-words text-rose-700'>
						无法读取：{importFailures.join('、')}
					</p>
				)}
				{conversionError && (
					<p role='alert' className='break-words text-rose-700'>
						{conversionError}
					</p>
				)}

				{hasImages && (
					<motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className='card relative'>
						<div className='text-secondary flex items-center justify-between border-b border-slate-200 pb-3 text-xs tracking-[0.2em] uppercase'>
							<span>已选择 {images.length} 张图片</span>
							<span>{totalSize}</span>
						</div>
						<ul className='divide-y divide-slate-200'>
							{images.map(item => {
								const { file, preview, converted, converting } = item
								return (
									<li key={preview} className='flex items-center gap-4 py-3'>
										<div className='h-12 w-12 overflow-hidden rounded-xl border border-slate-200 bg-slate-50'>
											<img src={preview} alt={file.name} className='h-full w-full object-cover' />
										</div>
										<div className='flex flex-1 flex-col'>
											<p className='font-medium'>{formatFileName(file.name)}</p>
											<p className='text-secondary text-xs'>
												{item.width} × {item.height} · {formatBytes(file.size)}
												{converted ? `（转换后 ${formatBytes(converted.size)}）` : ''}
											</p>
										</div>
										<div className='flex flex-wrap justify-end gap-2 text-xs'>
											<button
												onClick={() => handleConvertImage(item)}
												disabled={converting || batchConverting}
												className='rounded-full px-3 py-1 font-medium transition disabled:cursor-not-allowed disabled:text-slate-300'>
												{converting ? '转换中...' : converted ? '重新转换' : '转换'}
											</button>
											{converted ? (
												<>
													<button
														onClick={() => setComparePreview(preview)}
														className='border-brand text-brand hover:bg-brand/10 rounded-full border px-3 py-1 font-semibold transition'>
														对比
													</button>
													<button
														onClick={() => handleDownloadImage(item)}
														className='border-brand text-brand hover:bg-brand/10 rounded-full border px-3 py-1 font-semibold transition'>
														下载
													</button>
												</>
											) : null}
											<button
												onClick={() => handleRemoveImage(item)}
												className='rounded-full border border-red-200 px-3 py-1 font-medium text-rose-400 transition hover:bg-rose-50'>
												移除
											</button>
										</div>
									</li>
								)
							})}
						</ul>
					</motion.div>
				)}

				<motion.div
					initial={{ opacity: 0, scale: 0.9 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ delay: INIT_DELAY + 2 * ANIMATION_DELAY }}
					className='card relative'>
					<div className='flex flex-wrap items-center gap-4'>
						<div className='flex-1 space-y-4'>
							<div>
								<p className='text-secondary text-xs tracking-[0.2em] uppercase'>质量</p>
								<div className='flex items-center gap-3 pt-2'>
									<input
										type='range'
										min={0.3}
										max={1}
										step={0.05}
										value={quality}
										onChange={event => setQuality(parseFloat(event.target.value))}
										className='range-track'
									/>
									<span className='w-12 text-right text-sm font-medium'>{Math.round(quality * 100)}%</span>
								</div>
							</div>
							<div className='flex items-center gap-3'>
								<div className='flex items-center gap-2'>
									<input
										type='checkbox'
										id='limit-max-width'
										checked={limitMaxWidth}
										onChange={event => setLimitMaxWidth(event.target.checked)}
										className='h-4 w-4 rounded border-slate-300'
									/>
									<label htmlFor='limit-max-width' className='text-secondary cursor-pointer text-xs tracking-[0.2em] uppercase'>
										限制最大宽度
									</label>
								</div>
								{limitMaxWidth && (
									<div className='flex items-center gap-2'>
										<input
											type='number'
											min={100}
											max={10000}
											step={100}
											value={maxWidth}
											onChange={event => setMaxWidth(Math.min(10000, Math.max(100, parseInt(event.target.value) || 1200)))}
											className='w-24 rounded border border-slate-200 px-2 py-1 text-sm'
										/>
										<span className='text-xs text-slate-500'>px</span>
									</div>
								)}
							</div>
						</div>
						<div className='flex flex-wrap gap-2 text-sm'>
							<button
								onClick={handleConvertAll}
								disabled={!hasImages || batchConverting || images.some(item => item.converting)}
								className='rounded-full border border-slate-200 px-4 py-2 font-medium transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300'>
								{batchConverting ? '全部转换中…' : '全部转换'}
							</button>
							<button
								onClick={() => images.forEach(handleDownloadImage)}
								disabled={!hasConverted}
								className='border-brand text-brand rounded-full border px-4 py-2 font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300'>
								全部下载
							</button>
						</div>
					</div>
				</motion.div>
			</div>

			{comparison?.converted && (
				<DialogModal open={true} onClose={closeComparison} className='w-full'>
					<div className='grid w-full grid-cols-2 gap-4' onClick={closeComparison}>
						<div className='flex flex-col items-end p-4'>
							<div>
								<div className='text-secondary text-center text-sm font-medium'>原图 ({formatBytes(comparison.file.size)})</div>
								<img src={comparison.preview} alt='原图' className='mt-3 max-h-[90vh] rounded-xl bg-slate-100' />
							</div>
						</div>
						<div className='flex flex-col items-start p-4'>
							<div>
								<div className='text-secondary text-center text-sm font-medium'>WEBP ({formatBytes(comparison.converted.size)})</div>
								<img src={comparison.converted.url} alt='转换后的图片' className='mt-3 max-h-[90vh] rounded-xl bg-slate-100' />
							</div>
						</div>
					</div>
				</DialogModal>
			)}
		</div>
	)
}
