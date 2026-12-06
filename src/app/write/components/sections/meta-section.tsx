import { motion } from 'motion/react'
import { useWriteStore } from '../../stores/write-store'
import { TagInput } from '../ui/tag-input'
import { useCategories } from '@/hooks/use-categories'
import { useConfigStore } from '@/app/(home)/stores/config-store'
import { Select } from '@/components/select'
import { fromLocalDateTimeInput, parsePublicationDate, publicationSchedule, toLocalDateTimeInput } from '@/lib/publication-schedule'

type MetaSectionProps = {
	delay?: number
}

export function MetaSection({ delay = 0 }: MetaSectionProps) {
	const { form, updateForm } = useWriteStore()

	const { categories } = useCategories()
	const { siteContent } = useConfigStore()
	const enableCategories = siteContent.enableCategories ?? false

	const categoryOptions = [{ value: '', label: '未分类' }, ...categories.map(cat => ({ value: cat, label: cat }))]
	const validDate = parsePublicationDate(form.date)
	const dateInput = validDate ? toLocalDateTimeInput(validDate) : form.date
	const scheduled = validDate && publicationSchedule(validDate).scheduled

	return (
		<motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay }} className='card relative'>
			<h2 className='text-sm'>元信息</h2>

			<div className='mt-3 space-y-2'>
				<textarea
					placeholder='为这篇文章写一段简短摘要'
					rows={2}
					className='bg-card block w-full resize-none rounded-xl border p-3 text-sm'
					value={form.summary}
					onChange={e => updateForm({ summary: e.target.value })}
				/>

				<TagInput tags={form.tags} onChange={tags => updateForm({ tags })} />
				{enableCategories && (
					<Select className='w-full text-sm' value={form.category || ''} onChange={value => updateForm({ category: value })} options={categoryOptions} />
				)}
				<label htmlFor='publish-time' className='text-secondary text-xs'>
					发布时间（本地时间）
				</label>
				<input
					id='publish-time'
					type='datetime-local'
					className='bg-card w-full rounded-lg border px-3 py-2 text-sm'
					value={dateInput}
					aria-describedby='publish-time-status'
					aria-invalid={Boolean(form.date && !validDate)}
					onChange={e => {
						const value = e.target.value
						updateForm({ date: fromLocalDateTimeInput(value) ?? value })
					}}
				/>
				<p id='publish-time-status' className='text-secondary text-xs'>
					{!form.date
						? '留空时使用保存时刻。'
						: !validDate
							? '这个时间在本地时区无效，请重新选择。'
							: `${Intl.DateTimeFormat().resolvedOptions().timeZone}${scheduled && !form.hidden ? ' · 到指定时间后公开' : ''}`}
				</p>

				<div className='flex items-center gap-2'>
					<input
						type='checkbox'
						id='hidden-check'
						checked={form.hidden || false}
						onChange={e => updateForm({ hidden: e.target.checked })}
						className='h-4 w-4 rounded border-gray-300'
					/>
					<label htmlFor='hidden-check' className='cursor-pointer text-sm text-gray-600 select-none'>
						隐藏此文章（仅管理员可见）
					</label>
				</div>
			</div>
		</motion.div>
	)
}
