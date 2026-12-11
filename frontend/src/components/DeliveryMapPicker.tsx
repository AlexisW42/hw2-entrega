import { useState } from 'react'
import { ExternalLink, LocateFixed, MapPin } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useToast } from '@/store/toast'

interface DeliveryMapPickerProps {
  addressText: string
  onAddressChange: (val: string) => void
  latitude: string
  onLatitudeChange: (val: string) => void
  longitude: string
  onLongitudeChange: (val: string) => void
}

export function DeliveryMapPicker({
  addressText,
  onAddressChange,
  latitude,
  onLatitudeChange,
  longitude,
  onLongitudeChange,
}: DeliveryMapPickerProps) {
  const [locating, setLocating] = useState(false)

  const latNum = Number(latitude)
  const lngNum = Number(longitude)
  const hasValidCoords =
    latitude.trim() !== '' &&
    longitude.trim() !== '' &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180

  const detectGps = () => {
    if (!navigator.geolocation) {
      useToast.getState().push({
        tone: 'warning',
        title: 'GPS no disponible',
        description: 'Tu navegador no soporta geolocalización.',
      })
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onLatitudeChange(pos.coords.latitude.toFixed(6))
        onLongitudeChange(pos.coords.longitude.toFixed(6))
        setLocating(false)
        useToast.getState().push({ tone: 'success', title: 'Ubicación detectada en el mapa' })
      },
      () => {
        setLocating(false)
        useToast.getState().push({
          tone: 'warning',
          title: 'No se pudo obtener ubicación',
          description: 'Verifica los permisos de ubicación o ingresa las coordenadas manualmente.',
        })
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  const osmUrl = hasValidCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${lngNum - 0.005}%2C${latNum - 0.005}%2C${lngNum + 0.005}%2C${latNum + 0.005}&layer=mapnik&marker=${latNum}%2C${lngNum}`
    : ''

  const googleMapsUrl = hasValidCoords
    ? `https://www.google.com/maps?q=${latNum},${lngNum}`
    : ''

  return (
    <div className="space-y-2.5">
      <Field label="Dirección / Referencia de entrega" htmlFor="del-address">
        <Input
          id="del-address"
          required
          value={addressText}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder="Ej. Av. Carabobo, Residencias El Parque, Apto 4B"
        />
      </Field>

      <div className="rounded-xl border border-line bg-paper/40 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <MapPin className="h-3.5 w-3.5 text-accent" /> Ubicación en mapa (opcional)
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={locating}
            icon={<LocateFixed className="h-3.5 w-3.5" />}
            onClick={detectGps}
          >
            Usar mi GPS
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Latitud" htmlFor="del-lat">
            <Input
              id="del-lat"
              inputMode="decimal"
              value={latitude}
              onChange={(e) => onLatitudeChange(e.target.value)}
              placeholder="Ej. 7.766900"
            />
          </Field>
          <Field label="Longitud" htmlFor="del-lng">
            <Input
              id="del-lng"
              inputMode="decimal"
              value={longitude}
              onChange={(e) => onLongitudeChange(e.target.value)}
              placeholder="Ej. -72.225000"
            />
          </Field>
        </div>

        {hasValidCoords && (
          <div className="space-y-1.5">
            <iframe
              title="Mapa de ubicación"
              src={osmUrl}
              className="h-40 w-full rounded-xl border border-line"
            />
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Abrir en Google Maps
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
