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
  const [slugInput, setSlugInput] = useState(stand.qrCode)
  const [savingSlug, setSavingSlug] = useState(false)
  const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/stand/${stand.qrCode}`

  useEffect(() => {
    setSlugInput(stand.qrCode)
  }, [stand.qrCode, open])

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

  const saveSlug = async () => {
    const normalized = slugInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')

    if (!normalized) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Enlace inválido',
        description: 'Usa solo letras, números, guiones o guiones bajos.',
      })
      return
    }

    setSavingSlug(true)
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)
    try {
      if (canSyncApi) {
        const updated = await apiFetch<ApiStand>(`/api/stands/${stand.id}`, {
          method: 'PUT',
          body: JSON.stringify({ slug: normalized }),
        })
        await db.stands.put(mapApiStand(updated))
      } else {
        await db.stands.update(stand.id, { qrCode: normalized })
      }
      setSlugInput(normalized)
      useToast.getState().push({
        tone: 'success',
        title: 'Enlace actualizado',
        description: `/stand/${normalized}`,
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo guardar el enlace',
        description: err instanceof ApiError ? err.message : 'Intenta nuevamente.',
      })
    } finally {
      setSavingSlug(false)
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
        title="Catálogo público por QR"
        description="El comprador escanea este código para ver disponibilidad y precios."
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
              <img src={dataUrl} alt={`QR de ${stand.name}`} className="h-56 w-56" />
            ) : (
              <div className="grid h-56 w-56 place-items-center text-ink-muted">
                <QrIcon className="h-10 w-10" />
              </div>
            )}
          </div>
          <div className="text-center">
            <p className="font-display text-base font-semibold">{stand.name}</p>
            <p className="mt-0.5 text-xs text-ink-muted">Código: {stand.qrCode}</p>
          </div>
          <code className="w-full truncate rounded-lg bg-paper px-3 py-2 text-center text-xs text-ink-soft">
            {url}
          </code>

          <div className="w-full border-t border-line pt-3">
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
                variant="outline"
                size="md"
                className="mb-0.5 shrink-0"
                loading={savingSlug}
                disabled={slugInput.trim() === '' || slugInput.trim() === stand.qrCode}
                icon={<Save className="h-4 w-4" />}
                onClick={() => void saveSlug()}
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
