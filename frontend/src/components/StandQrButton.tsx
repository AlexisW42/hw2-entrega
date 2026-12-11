import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { Download, ExternalLink, QrCode as QrIcon, Save } from 'lucide-react'
import { apiFetch, ApiError } from '@/lib/api'
import { mapApiStand, type ApiStand } from '@/lib/apiSync'
import { db } from '@/lib/db'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import type { Stand } from '@/domain/types'

export function StandQrButton({ stand }: { stand: Stand }) {
  const [open, setOpen] = useState(false)
  const [dataUrl, setDataUrl] = useState<string>('')
  const [nameInput, setNameInput] = useState(stand.name)
  const [categoryInput, setCategoryInput] = useState(stand.category)
  const [descInput, setDescInput] = useState(stand.tagline)
  const [slugInput, setSlugInput] = useState(stand.qrCode)
  const [saving, setSaving] = useState(false)
  const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/stand/${stand.qrCode}`

  useEffect(() => {
    setNameInput(stand.name)
    setCategoryInput(stand.category)
    setDescInput(stand.tagline)
    setSlugInput(stand.qrCode)
  }, [stand.name, stand.category, stand.tagline, stand.qrCode, open])

  useEffect(() => {
    if (!open) return
    let active = true
    QRCode.toDataURL(url, {
      width: 560,
      margin: 2,
      color: { dark: '#0F1115', light: '#FFFFFF' },
    })
      .then((result) => {
        if (active) setDataUrl(result)
      })
      .catch(() => setDataUrl(''))
    return () => {
      active = false
    }
  }, [open, url])

  const saveStandSettings = async () => {
    const normalizedSlug = slugInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')

    if (!nameInput.trim() || !normalizedSlug) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Datos incompletos',
        description: 'El nombre y el enlace del stand son obligatorios.',
      })
      return
    }

    setSaving(true)
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)
    try {
      if (canSyncApi) {
        const updated = await apiFetch<ApiStand>(`/api/stands/${stand.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: nameInput.trim(),
            category: categoryInput.trim() || 'Feria IW',
            description: descInput.trim() || null,
            slug: normalizedSlug,
          }),
        })
        await db.stands.put(mapApiStand(updated))
      } else {
        await db.stands.update(stand.id, {
          name: nameInput.trim(),
          category: categoryInput.trim() || 'Feria IW',
          tagline: descInput.trim(),
          qrCode: normalizedSlug,
        })
        await db.outbox.add({
          type: 'stand_update',
          url: `/api/stands/${stand.id}`,
          method: 'PUT',
          body: {
            name: nameInput.trim(),
            category: categoryInput.trim() || 'Feria IW',
            description: descInput.trim() || null,
            slug: normalizedSlug,
          },
          createdAt: Date.now(),
        })
        await useConnectivity.getState().refreshCounts()
      }
      setSlugInput(normalizedSlug)
      useToast.getState().push({
        tone: 'success',
        title: 'Stand actualizado',
        description: `/stand/${normalizedSlug}`,
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo guardar el stand',
        description: err instanceof ApiError ? err.message : 'Intenta nuevamente.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="inline-flex items-center gap-2">
        <Link to={`/stand/${stand.qrCode}`} target="_blank" rel="noopener noreferrer">
          <Button variant="outline" size="sm" icon={<ExternalLink className="h-4 w-4" />}>
            Catálogo público
          </Button>
        </Link>
        <Button variant="outline" size="sm" icon={<QrIcon className="h-4 w-4" />} onClick={() => setOpen(true)}>
          QR del stand
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Catálogo público y configuración"
        description="Personaliza tu stand y comparte el código QR con tus compradores."
        footer={
          <>
            <Link to={`/stand/${stand.qrCode}`} target="_blank" rel="noopener noreferrer" className="mr-auto">
              <Button variant="outline" icon={<ExternalLink className="h-4 w-4" />}>
                Abrir catálogo
              </Button>
            </Link>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cerrar
            </Button>
            {dataUrl && (
              <a href={dataUrl} download={`qr-${stand.qrCode}.png`}>
                <Button variant="dark" icon={<Download className="h-4 w-4" />}>
                  Descargar PNG
                </Button>
              </a>
            )}
          </>
        }
      >
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-2xl border border-line bg-white p-4 shadow-soft">
            {dataUrl ? (
              <img src={dataUrl} alt={`QR de ${stand.name}`} className="h-48 w-48" />
            ) : (
              <div className="grid h-48 w-48 place-items-center text-ink-muted">
                <QrIcon className="h-10 w-10" />
              </div>
            )}
          </div>
          <code className="w-full truncate rounded-lg bg-paper px-3 py-2 text-center text-xs text-ink-soft">
            {url}
          </code>

          <div className="w-full space-y-2.5 border-t border-line pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Nombre del stand" htmlFor="stand-name-input">
                <Input
                  id="stand-name-input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                />
              </Field>
              <Field label="Categoría del stand" htmlFor="stand-category-input">
                <Input
                  id="stand-category-input"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder="Ej. Cafetería"
                />
              </Field>
            </div>
            <Field label="Descripción" htmlFor="stand-desc-input">
              <Input
                id="stand-desc-input"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
              />
            </Field>
            <div className="flex items-end gap-2">
              <Field label="Nombre del enlace (/stand/...)" className="flex-1" htmlFor="stand-slug-input">
                <Input
                  id="stand-slug-input"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="mi-stand-iw"
                />
              </Field>
              <Button
                type="button"
                variant="dark"
                size="md"
                className="mb-0.5 shrink-0"
                loading={saving}
                icon={<Save className="h-4 w-4" />}
                onClick={() => void saveStandSettings()}
              >
                Guardar
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  )
}
