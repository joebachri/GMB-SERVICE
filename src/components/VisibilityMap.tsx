import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { VisibilityGridPoint } from '../types';

interface VisibilityMapProps {
  points: VisibilityGridPoint[];
  selectedPointId: string | null;
  onSelectPoint: (point: VisibilityGridPoint) => void;
}

function getRankMarkerColor(rank: number): string {
  if (rank <= 3) return '#16A34A'; // Vert
  if (rank <= 10) return '#EA580C'; // Orange
  return '#DC2626'; // Rouge
}

export const VisibilityMap: React.FC<VisibilityMapProps> = ({
  points,
  selectedPointId,
  onSelectPoint,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectPoint);
  onSelectRef.current = onSelectPoint;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [45.764, 4.8357],
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || points.length === 0) return;

    group.clearLayers();
    const bounds = L.latLngBounds([]);

    points.forEach((pt) => {
      const bg = getRankMarkerColor(pt.rank);
      const label = pt.rank > 10 ? '10+' : String(pt.rank);
      const isSelected = pt.id === selectedPointId;
      const size = isSelected ? 38 : 32;

      const icon = L.divIcon({
        className: 'bpl-grid-marker',
        html: `<div style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${bg};
          color:#FFFFFF;
          font-family:'JetBrains Mono',monospace;
          font-weight:700;
          font-size:${pt.rank > 10 ? '11px' : '13px'};
          display:flex;
          align-items:center;
          justify-content:center;
          border:${isSelected ? '3px solid #0F172A' : '2px solid #FFFFFF'};
          box-shadow:0 2px 6px rgba(15,23,42,0.28);
          cursor:pointer;
          user-select:none;
        ">${label}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([pt.lat, pt.lng], { icon });
      marker.on('click', () => {
        onSelectRef.current(pt);
      });
      marker.addTo(group);
      bounds.extend([pt.lat, pt.lng]);
    });

    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [points, selectedPointId]);

  return (
    <div
      ref={containerRef}
      className="h-[340px] w-full overflow-hidden rounded-2xl border border-slate-200 sm:h-[420px]"
      aria-label="Carte interactive de visibilité locale"
    />
  );
};
