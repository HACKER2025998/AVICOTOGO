'use client'
/** Carte Leaflet : plan OpenStreetMap ou vue satellite, points, trajet. */
import 'leaflet/dist/leaflet.css'
import type { LayerGroup, Map as LMap } from 'leaflet'
import { useEffect, useRef, useState } from 'react'

export type Pin = {
  lat: number
  lng: number
  kind: 'farm' | 'home' | 'bike' | 'drone' | 'field'
  title?: string
  onClick?: () => void
}
const SVG: Record<Pin['kind'], string> = {
  farm: '<path d="M3 21V9l9-6 9 6v12M9 21v-7h6v7"/>',
  home: '<circle cx="12" cy="12" r="4"/>',
  bike: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l4-8h5l3 8M10 9H7M15 9l1-4h3"/>',
  drone:
    '<rect x="9" y="9" width="6" height="6" rx="1.5"/><path d="M9 9L5 5M15 9l4-4M9 15l-4 4M15 15l4 4"/><circle cx="4" cy="4" r="2"/><circle cx="20" cy="4" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="20" r="2"/>',
  field: '<path d="M12 21V10M12 10C12 6 9 4 5 4c0 4 3 6 7 6zM12 14c0-3 3-5 7-5 0 4-3 6-7 5z"/>',
}
/** Carte réelle (OpenStreetMap ou satellite). onPick : l'utilisateur place le point lui-même. */
export default function MapView({
  pins,
  height = 300,
  satellite,
  line,
  trail,
  onPick,
  follow,
}: {
  pins: Pin[]
  height?: number
  satellite?: boolean
  line?: boolean
  trail?: [number, number][]
  onPick?: (lat: number, lng: number) => void
  follow?: boolean
}) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<LMap | null>(null),
    layer = useRef<LayerGroup | null>(null),
    pick = useRef(onPick),
    fitted = useRef('')
  const [ready, setReady] = useState(false)
  pick.current = onPick
  useEffect(() => {
    let dead = false
    import('leaflet').then(({ default: L }) => {
      if (dead || !el.current || map.current) return
      const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: false }).setView(
        [pins[0]?.lat ?? 6.25, pins[0]?.lng ?? 1.2],
        13,
      )
      satellite
        ? L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            maxNativeZoom: 17,
            attribution: 'Esri, Maxar, Earthstar Geographics',
          }).addTo(m)
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          }).addTo(m)
      m.attributionControl.setPrefix(false)
      m.on('click', e => pick.current?.(e.latlng.lat, e.latlng.lng))
      map.current = m
      layer.current = L.layerGroup().addTo(m)
      setReady(true)
    })
    return () => {
      dead = true
      map.current?.remove()
      map.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready || !map.current || !layer.current) return
    let dead = false
    import('leaflet').then(({ default: L }) => {
      if (dead || !map.current || !layer.current) return
      layer.current.clearLayers()
      if (trail && trail.length > 1)
        L.polyline(trail, { color: '#cfe85a', weight: 4, opacity: 0.9 }).addTo(layer.current)
      if (line && pins.length > 1)
        L.polyline(
          pins.map(p => [p.lat, p.lng] as [number, number]),
          { color: '#1f2b16', weight: 3, dashArray: '2 8', lineCap: 'round' },
        ).addTo(layer.current)
      for (const p of pins) {
        const moving = p.kind === 'bike' || p.kind === 'drone',
          drag = !!onPick && p.kind === 'home'
        const k = L.marker([p.lat, p.lng], {
          draggable: drag,
          title: p.title,
          alt: p.title ?? '',
          icon: L.divIcon({
            className: '',
            iconSize: [38, 38],
            iconAnchor: moving ? [19, 19] : [19, 44],
            html: `<div class="pin ${moving ? 'moving' : p.kind === 'home' ? 'red' : ''}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SVG[p.kind]}</svg></div>`,
          }),
        }).addTo(layer.current)
        if (p.title && !drag) {
          const b = document.createElement('b')
          b.textContent = p.title
          k.bindPopup(b)
        }
        if (p.onClick) k.on('click', p.onClick)
        if (drag)
          k.on('dragend', () => {
            const q = k.getLatLng()
            pick.current?.(q.lat, q.lng)
          })
      }
      const sig =
        pins.map(p => p.kind).join() +
        (onPick
          ? ''
          : pins
              .filter(p => p.kind !== 'bike' && p.kind !== 'drone')
              .map(p => p.lat)
              .join())
      if (sig !== fitted.current && pins.length) {
        fitted.current = sig
        pins.length > 1
          ? map.current.fitBounds(L.latLngBounds(pins.map(p => [p.lat, p.lng])), { padding: [44, 44], maxZoom: 17 })
          : map.current.setView([pins[0].lat, pins[0].lng], 15)
      } else if (follow) {
        const d = pins.find(p => p.kind === 'drone' || p.kind === 'bike')
        if (d && !map.current.getBounds().pad(-0.15).contains([d.lat, d.lng])) map.current.panTo([d.lat, d.lng])
      }
    })
    return () => {
      dead = true
    }
  }, [ready, JSON.stringify(pins.map(p => [p.lat, p.lng, p.kind, p.title])), trail?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="map" style={{ ['--h' as string]: height + 'px' }} />
}
