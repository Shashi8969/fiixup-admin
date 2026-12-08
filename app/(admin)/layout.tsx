// app/(admin)/layout.tsx
// Wraps all admin pages with the sidebar.

import AdminLayout from '@/components/ui/AdminLayout'

export default function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  return <AdminLayout>{children}</AdminLayout>
}
