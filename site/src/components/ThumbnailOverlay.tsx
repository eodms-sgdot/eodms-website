import { useContext, useMemo, useState } from 'react';
import L, { type ImageOverlayOptions, type LatLng } from 'leaflet';
import { useMap } from 'react-leaflet';
import RotatedImageOverlay from 'react-leaflet-rotated-imageoverlay';
import { IconButton, Tooltip } from '@mui/material';
import RotateRightIcon from '@mui/icons-material/RotateRight';
import { AppContext } from '../AppContext';
import { rotatedThumbnailCorners } from '../utils/ThumbnailRotation';
import MapActionChip, { type MapActionTargetChange } from './MapActionChip';
import { mapTooltipSlotProps } from '../utils/MapTooltip';

export default function ThumbnailOverlay({ id, itemLabel, position, url, topLeft, bottomLeft, topRight, rotations, options, focused, onMapActionTargetChange }: {
  id: string;
  itemLabel: string;
  position: [number, number];
  url: string;
  topLeft: LatLng;
  bottomLeft: LatLng;
  topRight: LatLng;
  rotations: Map<string, number>;
  options: ImageOverlayOptions;
  focused: boolean;
  onMapActionTargetChange?: MapActionTargetChange;
}) {
  const map = useMap();
  const { t } = useContext(AppContext)!;
  const [turns, setTurns] = useState(() => rotations.get(id) ?? 0);
  const [rotatedTopLeft, rotatedBottomLeft, rotatedTopRight] = useMemo(() => {
    const zoom = map.getZoom();
    return rotatedThumbnailCorners(
      map.project(topLeft, zoom), map.project(bottomLeft, zoom), map.project(topRight, zoom), turns,
    ).map(point => map.unproject(L.point(point.x, point.y), zoom));
  }, [map, topLeft, bottomLeft, topRight, turns]);
  const tooltip = `${t('rotateMapThumbnail')} (${turns * 90}°)`;
  const label = `${tooltip}: ${itemLabel}`;

  return <>
    <RotatedImageOverlay imgSrc={url} topleft={rotatedTopLeft} bottomleft={rotatedBottomLeft}
      topright={rotatedTopRight} options={options} />
    {focused && <MapActionChip id={id} position={position}
      thumbnailCorners={[rotatedTopLeft, rotatedBottomLeft, rotatedTopRight]} onTargetChange={onMapActionTargetChange}>
      <Tooltip title={tooltip} slotProps={mapTooltipSlotProps(map.getContainer())}>
      <IconButton
        size="small"
        aria-label={label}
        onMouseDown={event => event.stopPropagation()}
        onTouchStart={event => event.stopPropagation()}
        onDoubleClick={event => event.stopPropagation()}
        onClick={event => {
          event.stopPropagation();
          const next = (turns + 1) % 4;
          rotations.set(id, next);
          setTurns(next);
        }}
        sx={{
          width: 28, height: 28, pointerEvents: 'auto', color: turns ? 'error.main' : 'text.primary',
        }}
      >
        <RotateRightIcon sx={{ fontSize: 18 }} />
      </IconButton>
      </Tooltip>
    </MapActionChip>}
  </>;
}
