import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';

export interface MapMarker {
  id: string;
  name: string;
  subtitle?: string;
  meta?: string;
  lat: number;
  lng: number;
  kind: 'batch' | 'match' | 'recipient';
  rank?: number;
  selected?: boolean;
}

interface RecipientMapProps {
  markers: MapMarker[];
  height?: number;
  className?: string;
  zoom?: number;
}

const COLORS: Record<MapMarker['kind'], string> = {
  batch: '#B7E36B',
  match: '#134838',
  recipient: '#2C7358',
};

function pinIcon(marker: MapMarker) {
  const size = marker.kind === 'batch' ? 36 : marker.kind === 'match' ? 34 : 28;
  const background = marker.selected ? '#0D362B' : COLORS[marker.kind];
  const color = marker.kind === 'batch' ? '#08261F' : '#FFFFFF';
  const ring = marker.selected ? 'box-shadow:0 0 0 4px rgba(183,227,107,0.75), 0 8px 18px rgba(8,38,31,0.4);' : '';
  const label = marker.kind === 'batch' ? 'B' : marker.kind === 'match' ? String(marker.rank ?? '•') : '•';
  return L.divIcon({
    className: '',
    html: `<div class="map-pin" style="width:${size}px;height:${size}px;background:${background};color:${color};${ring}">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 2],
  });
}

function FitBounds({ markers }: { markers: MapMarker[] }) {
  const map = useMap();
  useEffect(() => {
    if (!markers.length) return;
    const points = markers.map((marker) => [marker.lat, marker.lng] as [number, number]);
    if (points.length === 1) {
      map.setView(points[0], 13, { animate: true });
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [44, 44], maxZoom: 13, animate: true });
    }
  }, [map, markers]);
  return null;
}

export function RecipientMap({ markers, height = 420, className, zoom = 11 }: RecipientMapProps) {
  const icons = useMemo(() => markers.map((marker) => ({ marker, icon: pinIcon(marker) })), [markers]);
  return (
    <div className={className} style={{ height, borderRadius: 18, overflow: 'hidden', border: '1px solid #E3E7DF' }}>
      <MapContainer center={[12.9716, 77.5946]} zoom={zoom} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds markers={markers} />
        {icons.map(({ marker, icon }) => (
          <Marker key={marker.id} position={[marker.lat, marker.lng]} icon={icon} zIndexOffset={marker.selected ? 500 : marker.kind === 'batch' ? 100 : 0}>
            <Popup>
              <div style={{ minWidth: 180 }}>
                <p style={{ fontWeight: 700, color: '#08261F', fontSize: 13 }}>{marker.name}</p>
                {marker.subtitle && <p style={{ color: '#66746D', marginTop: 2 }}>{marker.subtitle}</p>}
                {marker.meta && <p style={{ color: '#134838', marginTop: 6, fontWeight: 600 }}>{marker.meta}</p>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
