import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { Marker, useMap } from 'react-leaflet';
import { useTheme } from '@mui/material/styles';

export type MapActionTargetChange = (id: string, element: HTMLElement | null, previousElement?: HTMLElement) => void;

const escapeMapLabel = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!));

export default function MapActionChip({ id, label, position, onTargetChange, children }: {
  id: string;
  label: string;
  position: [number, number];
  onTargetChange?: MapActionTargetChange;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const map = useMap();
  const [chipElement, setChipElement] = useState<HTMLElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [extraTarget, setExtraTarget] = useState<HTMLElement | null>(null);
  const color = theme.palette.primary.main;
  const textColor = theme.palette.getContrastText(color);
  const icon = useMemo(() => {
    const safeLabel = escapeMapLabel(label);
    return L.divIcon({
      className: 'stac-item-id-chip stac-map-action-chip',
      html: `<span class="stac-item-label" title="${safeLabel}" style="background:${color};color:${textColor}">${safeLabel}</span><div class="stac-map-actions"><div class="stac-map-primary-actions"></div><div class="stac-map-extra-actions"></div></div>`,
      iconSize: [0, 32],
      iconAnchor: [-8, 16],
    });
  }, [label, color, textColor]);
  const eventHandlers = useMemo(() => ({
    add: (event: L.LeafletEvent) => {
      const marker = (event.target as L.Marker).getElement();
      const actions = marker?.querySelector<HTMLElement>('.stac-map-actions');
      if (marker && actions) {
        L.DomEvent.disableClickPropagation(actions);
        setChipElement(marker);
        setTarget(actions.querySelector<HTMLElement>('.stac-map-primary-actions'));
        setExtraTarget(actions.querySelector<HTMLElement>('.stac-map-extra-actions'));
      }
    },
  }), []);

  useEffect(() => {
    if (!target || !onTargetChange) return;
    onTargetChange(id, target);
    return () => onTargetChange(id, null, target);
  }, [id, onTargetChange, target]);

  useEffect(() => {
    if (!chipElement) return;
    const labelElement = chipElement.querySelector<HTMLElement>('.stac-item-label');
    const actionsElement = chipElement.querySelector<HTMLElement>('.stac-map-actions');
    if (!labelElement || !actionsElement) return;
    const reposition = () => {
      const mapWidth = map.getSize().x;
      labelElement.style.maxWidth = `${Math.max(24, Math.min(340, mapWidth - actionsElement.offsetWidth - 16))}px`;
      const point = map.latLngToContainerPoint(position);
      if (point.x < 0 || point.x > mapWidth) {
        chipElement.style.setProperty('margin-left', '8px');
        return;
      }
      const left = Math.max(0, Math.min(point.x + 8, mapWidth - chipElement.offsetWidth - 4));
      chipElement.style.setProperty('margin-left', `${left - point.x}px`);
    };
    const observer = new ResizeObserver(reposition);
    observer.observe(chipElement);
    observer.observe(actionsElement);
    map.on('move zoom resize', reposition);
    reposition();
    return () => {
      observer.disconnect();
      map.off('move zoom resize', reposition);
    };
  }, [chipElement, map, position]);

  return <>
    <Marker position={position} icon={icon} interactive={false} keyboard={false}
      zIndexOffset={children ? 2000 : 1000} eventHandlers={eventHandlers} />
    {extraTarget && children && createPortal(children, extraTarget)}
  </>;
}
