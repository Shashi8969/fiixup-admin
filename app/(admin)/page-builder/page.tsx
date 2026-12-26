import { PageBuilder } from '@/components/page-builder/PageBuilder'
import { listComposerPages } from '@/lib/page-composition-actions'

export default async function PageBuilderPage() {
  const result = await listComposerPages()
  return <div className="space-y-4">
    <h1 className="admin-page-title">Page Builder</h1>
    {result.success ? <PageBuilder paths={result.paths} /> : <p role="alert" className="text-red-300">{result.error}</p>}
  </div>
}
