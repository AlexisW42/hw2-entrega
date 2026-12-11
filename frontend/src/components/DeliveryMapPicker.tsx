import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, MapPin, Search, Layers } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useToast } from '@/store/toast'

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')

type MapLayer = 'street' | 'satellite'

const LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Esri, Maxar, Earthstar Geographics',
    },
  },
  layers: [{ id: 'esri-satellite', type: 'raster', source: 'esri' }],
}

const OSM_FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm-fallback', type: 'raster', source: 'osm' }],
}

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

interface DeliveryMapPickerProps {
  addressText: string
  onAddressChange: (val: string) => void
  latitude: string
  onLatitudeChange: (val: string) => void
  longitude: string
  onLongitudeChange: (val: string) => void
  hideAddressField?: boolean
  mapHeightClass?: string
}

export function DeliveryMapPicker({
  addressText,
  onAddressChange,
  latitude,
  onLatitudeChange,
  longitude,
  onLongitudeChange,
  hideAddressField = false,
  mapHeightClass = 'h-52',
}: DeliveryMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRef = useRef<maplibregl.Marker | null>(null)
  const fallbackAppliedRef = useRef(false)

  const [layer, setLayer] = useState<MapLayer>('street')
  const [locating, setLocating] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([])
  const [searching, setSearching] = useState(false)
  const [pinLabel, setPinLabel] = useState<string | null>(null)

  const addressRef = useRef(addressText)
  addressRef.current = addressText

  const placePin = (lng: number, lat: number, flyZoom?: number) => {
    const map = mapRef.current
    if (!map) return

    if (!markerRef.current) {
      const marker = new maplibregl.Marker({ color: '#FF5A1F', draggable: true })
        .setLngLat([lng, lat])
        .addTo(map)

      marker.on('dragend', () => {
        const pos = marker.getLngLat()
        onLatitudeChange(pos.lat.toFixed(6))
        onLongitudeChange(pos.lng.toFixed(6))
        void reverseGeocode(pos.lat, pos.lng)
      })
      markerRef.current = marker
    } else {
      markerRef.current.setLngLat([lng, lat])
    }

    onLatitudeChange(lat.toFixed(6))
    onLongitudeChange(lng.toFixed(6))

    if (flyZoom) {
      map.flyTo({ center: [lng, lat], zoom: flyZoom, essential: true })
    }
  }

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { headers: { 'Accept-Language': 'es' } },
      )
      if (!res.ok) return
      const data = (await res.json()) as { display_name?: string }
      if (data.display_name) {
        const short = data.display_name.split(',').slice(0, 3).join(',').trim()
        setPinLabel(short)
        if (!addressRef.current.trim()) {
          onAddressChange(short)
        }
      }
    } catch {
      // Silencioso si está offline
    }
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const hasInitial =
      latitude.trim() !== '' &&
      longitude.trim() !== '' &&
      Number.isFinite(Number(latitude)) &&
      Number.isFinite(Number(longitude))

    const initialCenter: [number, number] = hasInitial
      ? [Number(longitude), Number(latitude)]
      : [-72.225, 7.7669]

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: LIBERTY_STYLE,
      center: initialCenter,
      zoom: hasInitial ? 15 : 13.5,
      pitch: 0,
      bearing: 0,
      maxZoom: 20,
      attributionControl: { compact: true },
    })

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    let tileSeen = false
    const fallbackTimer = window.setTimeout(() => {
      if (!tileSeen && !fallbackAppliedRef.current) {
        fallbackAppliedRef.current = true
        map.setStyle(OSM_FALLBACK_STYLE)
      }
    }, 8000)

    map.on('sourcedata', (e: maplibregl.MapSourceDataEvent) => {
      if (e.dataType === 'source' && e.isSourceLoaded) {
        tileSeen = true
      }
    })

    map.on('error', () => {
      if (!tileSeen && !fallbackAppliedRef.current) {
        fallbackAppliedRef.current = true
        map.setStyle(OSM_FALLBACK_STYLE)
      }
    })

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const { lng, lat } = e.lngLat
      placePin(lng, lat)
      void reverseGeocode(lat, lng)
    })

    mapRef.current = map

    if (hasInitial) {
      placePin(Number(longitude), Number(latitude))
    }

    return () => {
      window.clearTimeout(fallbackTimer)
      markerRef.current?.remove()
      markerRef.current = null
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchLayer = (next: MapLayer) => {
    setLayer(next)
    fallbackAppliedRef.current = false
    mapRef.current?.setStyle(next === 'satellite' ? SATELLITE_STYLE : LIBERTY_STYLE)
  }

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
        const { latitude: lat, longitude: lng } = pos.coords
        placePin(lng, lat, 16)
        void reverseGeocode(lat, lng)
        setLocating(false)
        useToast.getState().push({ tone: 'success', title: 'Ubicación marcada en el mapa' })
      },
      () => {
        setLocating(false)
        useToast.getState().push({
          tone: 'warning',
          title: 'No se pudo obtener ubicación',
          description: 'Busca tu zona o haz clic directamente en el mapa.',
        })
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  useEffect(() => {
    const q = searchQuery.trim()
    if (q.length < 3) {
      setSuggestions([])
      return
    }
    let active = true
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ve&limit=5&q=${encodeURIComponent(q)}`,
          { headers: { 'Accept-Language': 'es' } },
        )
        if (!res.ok) return
        const data = (await res.json()) as NominatimResult[]
        if (active) setSuggestions(data)
      } catch {
        // Silencioso si está offline
      } finally {
        if (active) setSearching(false)
      }
    }, 400)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [searchQuery])

  const pickSuggestion = (item: NominatimResult) => {
    const lat = Number(item.lat)
    const lng = Number(item.lon)
    const short = item.display_name.split(',').slice(0, 3).join(',').trim()
    setPinLabel(short)
    setSuggestions([])
    setSearchQuery('')
    if (!addressText.trim()) {
      onAddressChange(short)
    }
    placePin(lng, lat, 16)
  }

  return (
    <div className="space-y-2.5">
      {!hideAddressField && (
        <Field label="Dirección / Punto de referencia" htmlFor="del-address">
          <Input
            id="del-address"
            required
            value={addressText}
            onChange={(e) => onAddressChange(e.target.value)}
            placeholder="Ej. Av. Carabobo, Residencias El Parque, Apto 4B"
          />
        </Field>
      )}

      <div className="flex h-full flex-col space-y-2 rounded-xl border border-line bg-paper/40 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <MapPin className="h-3.5 w-3.5 text-accent" />
            {pinLabel ? `Pin: ${pinLabel}` : 'Toca el mapa o busca tu zona'}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Layers className="h-3.5 w-3.5" />}
              onClick={() => switchLayer(layer === 'street' ? 'satellite' : 'street')}
            >
              {layer === 'street' ? 'Satélite' : 'Calles'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={locating}
              icon={<LocateFixed className="h-3.5 w-3.5" />}
              onClick={detectGps}
            >
              Mi ubicación
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar sector, calle o ciudad en el mapa…"
            className="pl-8 text-xs"
          />
          {(suggestions.length > 0 || searching) && (
            <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
              {searching && (
                <p className="px-3 py-2 text-xs text-ink-muted">Buscando ubicación…</p>
              )}
              {suggestions.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onClick={() => pickSuggestion(item)}
                  className="block w-full border-b border-line/60 px-3 py-2 text-left text-xs text-ink last:border-b-0 hover:bg-paper"
                >
                  {item.display_name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          ref={containerRef}
          className={`${mapHeightClass} w-full overflow-hidden rounded-xl border border-line bg-paper`}
        />
      </div>
    </div>
  )
}
