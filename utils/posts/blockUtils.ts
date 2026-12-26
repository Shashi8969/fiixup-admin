import type { Block } from '@/components/posts/editor/types'
import { editorialRecord } from '@/lib/editorial-blocks'

export function defaultBlock(type: string): Omit<Block, '_id'> {
  switch (type) {
    case 'heading':      return { type, level: 2, content: 'New Heading' }
    case 'table_of_contents': return { type, label: 'On this page', mainOnly: false }
    case 'button_group': return { type, align: 'start', items: [{ label: 'View services', href: '/services', variant: 'primary' }] }
    case 'paragraph':    return { type, content: 'Write your paragraph here…' }
    case 'list':         return { type, style: 'bullet', items: ['Item 1', 'Item 2'] }
    case 'table':        return { type, headers: ['Column 1', 'Column 2'], rows: [['', '']] }
    case 'tip':          return { type, content: 'Your tip here.', label: 'Fiixup Tip' }
    case 'warning':      return { type, content: 'Your warning here.', label: 'Important' }
    case 'image':        return { type, url: '', alt: '', caption: '' }
    case 'video':        return { type, url: '', title: '', caption: '' }
    case 'box':          return { type, title: '', content: '', theme: 'blue', icon: 'Info' }
    case 'feature_grid': return { type, columns: 3, theme: 'slate', items: [{ title: '', content: '', icon: 'CheckCircle' }] }
    case 'booking_form': return { type, title: 'Request a mechanic', content: '' }
    case 'breadcrumb_trail': return { type, items: [{ name: 'Home', url: '/' }, { name: '', url: '' }] }
    case 'quote':        return { type, content: 'Quote text here.', author: '' }
    case 'code':         return { type, language: 'javascript', content: '// code here' }
    case 'divider':      return { type }
    case 'cta':          return { type, heading: 'Book Doorstep Service', subtext: 'Fast, certified mechanics at your location.', buttonText: 'Book Now', buttonHref: '/contact' }
    case 'faq':          return { type, items: [{ question: 'Question here?', answer: 'Answer here.' }] }
    case 'steps':        return { type, items: [{ title: 'Step 1', description: 'Description.' }] }
    case 'link':         return { type, text: 'Link text', href: '/', external: false }
    case 'service_card': return { type, title: 'Service Name', description: 'Service description.', price: '₹499', href: '' }
    case 'pros_cons':    return { type, pros: ['Pro 1'], cons: ['Con 1'] }
    case 'comparison':   return { type, headers: ['Option A', 'Option B'], rows: [{ label: 'Feature', values: ['Value A', 'Value B'] }] }
    default:             return { type, content: '' }
  }
}

export function uid() { return Math.random().toString(36).slice(2, 9) }

export function storedBlocks(raw: unknown): (Omit<Block, '_id'> & { type: string })[] {
  let data = raw
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { return [] }
  }
  if (!Array.isArray(data)) return []
  return data.map(editorialRecord).flatMap(({ _id, ...block }) =>
    typeof block.type === 'string' ? [{ ...block, type: block.type }] : [])
}

export function toBlocks(raw: unknown): Block[] {
  return storedBlocks(raw).map((block) => ({ ...block, _id: uid() }))
}

export function stripIds(blocks: Block[]): Record<string, unknown>[] {
  return blocks.map(({ _id, ...rest }) => rest)
}

export function editableBlocks(blocks: Record<string, unknown>[] | undefined): Block[] {
  return (blocks ?? []).map((block, index) => ({
    ...block, type: String(block.type ?? ''), _id: typeof block._id === 'string' ? block._id : 'loaded-' + index,
  }))
}
