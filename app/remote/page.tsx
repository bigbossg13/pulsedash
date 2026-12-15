import { Suspense } from 'react'
import type { Metadata } from 'next'
import RemoteClient from '@/components/RemoteClient'

export const metadata: Metadata = {
  title: 'Phone remote',
}

export default function RemotePage() {
  return (
    <Suspense fallback={<p style={{ padding: '2rem' }}>Loading remote…</p>}>
      <RemoteClient />
    </Suspense>
  )
}
