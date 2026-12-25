'use client'
// Video, photo and sponsor-logo settings for the Widget content tab.
import { useId, useState } from 'react'
import { MAX_SLIDE_LINKS, isSafeImageUrl } from '@/lib/settings'
import { parseVideoList } from '@/lib/video'
import { scaleToBlob } from '@/lib/image'
import { MAX_MEDIA, MAX_UPLOAD_BYTES, deleteMedia, mediaChanged, newMediaId, saveMedia, useMediaList, type MediaItem, type MediaKind } from '@/lib/media'
import type { TabProps } from './types'
import { NumberField, Radio, Toggle } from './fields'

export function VideoFields({ prefs, set }: Pick<TabProps, 'prefs' | 'set'>) {
  const id = useId()
  const [videos, setVideos] = useState(prefs.videos)
  const parsed = parseVideoList(videos)
  return (
    <>
      <div className="field">
        <label htmlFor={id}>YouTube links</label>
        <textarea id={id} value={videos} placeholder={'https://www.youtube.com/watch?v=…\nhttps://www.youtube.com/playlist?list=…'}
          onChange={e => setVideos(e.target.value)} onBlur={() => set('videos', videos)} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>
          One per line, or a single playlist link. They loop, muted; turn the sound on from the widget or the phone remote.
          {parsed.playlist ? ' Playlist found.' : parsed.videos.length ? ` ${parsed.videos.length} video${parsed.videos.length > 1 ? 's' : ''} found.` : ''}
        </p>
        {parsed.rejected.length ? <p className="notice error" role="alert">Not a YouTube link: {parsed.rejected.slice(0, 3).join(', ')}</p> : null}
      </div>
      <Toggle label="Turn the video down when it’s time to queue" checked={prefs.videoDuck} onChange={v => set('videoDuck', v)}
        hint="Drops to a fifth of the volume until your match is over, so nobody misses the call." />
      <p className="hint">Music in the pit: keep it at a volume your neighbors are happy with, and check your event’s rules.</p>
    </>
  )
}

export function PhotoFields({ prefs, set, team }: Pick<TabProps, 'prefs' | 'set' | 'team'>) {
  const id = useId()
  const [links, setLinks] = useState(prefs.slideLinks.map(l => (l.caption ? `${l.url} | ${l.caption}` : l.url)).join('\n'))
  const commitLinks = () => {
    const rows = links.split('\n').map(r => r.trim()).filter(Boolean).map(r => {
      const [url, ...cap] = r.split('|')
      return { url: url.trim(), caption: cap.join('|').trim() }
    })
    set('slideLinks', rows)
  }
  const badLinks = links.split('\n').map(r => r.split('|')[0].trim()).filter(u => u && !isSafeImageUrl(u))
  return (
    <>
      <MediaUploads team={team} kind="photo" />
      <div className="field">
        <label htmlFor={id}>…or image links (https), with an optional caption after a |</label>
        <textarea id={id} value={links} placeholder="https://example.com/team.jpg | Our team at States"
          onChange={e => setLinks(e.target.value)} onBlur={commitLinks} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>Linked photos also show on other screens through share links. Up to {MAX_SLIDE_LINKS}.</p>
        {badLinks.length ? <p className="notice error" role="alert">These need to start with https://: {badLinks.slice(0, 3).join(', ')}</p> : null}
      </div>
      <div className="grid-2">
        <NumberField label="Show each photo for" suffix="seconds" value={prefs.slideSeconds} min={3} max={120} onChange={v => set('slideSeconds', v)} />
        <Radio legend="Photo size" name="fit" value={prefs.slideFit} onChange={v => set('slideFit', v)}
          options={[{ value: 'cover', label: 'Fill the frame' }, { value: 'contain', label: 'Show whole photo' }]} />
      </div>
    </>
  )
}


export function MediaUploads({ team, kind }: { team: number | null; kind: MediaKind }) {
  const id = useId()
  const items = useMediaList(team, kind) ?? []
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setMsg(null)
    let added = 0
    const failed: string[] = []
    for (const f of Array.from(files).slice(0, MAX_MEDIA - items.length)) {
      try {
        const data = await scaleToBlob(f, { max: kind === 'photo' ? 1920 : 800, maxBytes: MAX_UPLOAD_BYTES, keepAlpha: kind === 'sponsor' })
        await saveMedia(team, { id: newMediaId(), kind, caption: kind === 'sponsor' ? f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80) : '', data, added: Date.now() + added })
        added++
      } catch {
        failed.push(f.name)
      }
    }
    setBusy(false)
    mediaChanged()
    setMsg(failed.length
      ? { kind: 'error', text: `${added} added. These couldn’t be used: ${failed.slice(0, 3).join(', ')}. Use JPEG, PNG or WebP images under 20 MB.` }
      : { kind: 'ok', text: `${added} added.` })
  }
  const update = async (item: MediaItem, caption: string) => {
    await saveMedia(team, { id: item.id, kind: item.kind, caption: caption.slice(0, 80), data: item.data, added: item.added })
    mediaChanged()
  }
  const remove = async (item: MediaItem) => {
    await deleteMedia(team, item.id)
    mediaChanged()
    setMsg({ kind: 'ok', text: `Removed${item.caption ? ` “${item.caption}”` : ''}.` })
  }

  return (
    <div className="media-uploads">
      <div className="field">
        <label htmlFor={id}>{kind === 'photo' ? 'Upload photos' : 'Upload logos'} (up to {MAX_MEDIA})</label>
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={busy || items.length >= MAX_MEDIA}
          onChange={e => { void upload(e.target.files); e.target.value = '' }} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>
          {kind === 'photo' ? 'Scaled down and kept on this device only, like an uploaded CAD model.' : 'Logos keep transparent backgrounds and show on white tiles. The name under each logo is also what screen readers read.'}
        </p>
      </div>
      <p role="status" className={msg?.kind === 'error' ? 'notice error' : 'hint'}>{busy ? 'Adding…' : msg?.text ?? ''}</p>
      {items.length ? (
        <ul className="media-list">
          {items.map((it, n) => (
            <li key={it.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.url} alt="" />
              <div className="field">
                <label htmlFor={`${id}-c${n}`}>{kind === 'photo' ? `Caption for photo ${n + 1}` : `Name of sponsor ${n + 1}`}</label>
                <input id={`${id}-c${n}`} type="text" maxLength={80} defaultValue={it.caption} onBlur={e => { if (e.target.value !== it.caption) void update(it, e.target.value) }} />
              </div>
              <button type="button" className="btn ghost small" onClick={() => void remove(it)}>
                Remove<span className="sr-only"> {kind === 'photo' ? `photo ${n + 1}` : `logo ${n + 1}`}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
