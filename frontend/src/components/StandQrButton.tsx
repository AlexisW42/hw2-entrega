import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download, QrCode as QrIcon } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import type { Stand } from '@/domain/types'

export function StandQrButton({ stand }: { stand: Stand }) {
  const [open, setOpen] = useState(false)
  const [dataUrl, setDataUrl] = useState<string>('')
  const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/stand/${stand.qrCode}`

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

  return (
    <>
      <Button variant="outline" size="sm" icon={<QrIcon className="h-4 w-4" />} onClick={() => setOpen(true)}>
        QR del stand
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Catálogo público por QR"
        description="El comprador escanea este código para ver disponibilidad y precios."
        footer={
          <>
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
        </div>
      </Modal>
    </>
  )
}
