import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { Marker, useMap } from 'react-leaflet';
import { getMapActionPosition } from '../utils/MapActionPosition';

export type MapActionTargetChange = (id: string, element: HTMLElement | null, previousElement?: HTMLElement) => void;

export default function MapActionChip({ id, position, thumbnailCorners, onTargetChange, children }: {
  id: string;
  position: [number, number];
  thumbnailCorners?: [L.LatLng, L.LatLng, L.LatLng];
  onTargetChange?: MapActionTargetChange;
  children?: ReactNode;
}) {
  const map = useMap();
  const [chipElement, setChipElement] = useState<HTMLElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [extraTarget, setExtraTarget] = useState<HTMLElement | null>(null);
  const icon = useMemo(() => L.divIcon({
    className: 'stac-map-action-chip',
    html: '<div class="stac-map-actions"><div class="stac-map-primary-actions"></div><div class="stac-map-extra-actions"></div></div>',
    iconSize: [0, 40],
    iconAnchor: [-8, 20],
  }), []);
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
    const actionsElement = chipElement.querySelector<HTMLElement>('.stac-map-actions');
    if (!actionsElement) return;
    const reposition = () => {
      const point = map.latLngToContainerPoint(position);
      const corners: [L.Point, L.Point, L.Point] | undefined = thumbnailCorners
        ? [map.latLngToContainerPoint(thumbnailCorners[0]), map.latLngToContainerPoint(thumbnailCorners[1]), map.latLngToContainerPoint(thumbnailCorners[2])]
        : undefined;
      const action = getMapActionPosition(map.getSize(), point, { x: chipElement.offsetWidth, y: chipElement.offsetHeight }, corners);
      chipElement.style.setProperty('margin-left', `${action.x - point.x}px`);
      chipElement.style.setProperty('margin-top', `${action.y - point.y}px`);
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
  }, [chipElement, map, position, thumbnailCorners]);

  return <>
    <Marker position={position} icon={icon} interactive={false} keyboard={false}
      zIndexOffset={children ? 2000 : 1000} eventHandlers={eventHandlers} />
    {extraTarget && children && createPortal(children, extraTarget)}
  </>;
}
