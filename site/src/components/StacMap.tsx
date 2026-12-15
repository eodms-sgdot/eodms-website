import { useEffect, useMemo, useRef, useContext, useState, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, TileLayer, useMap, GeoJSON, Marker, CircleMarker, Pane, ZoomControl } from 'react-leaflet';
import L, { LatLng, type LeafletEvent } from 'leaflet';
import 'proj4leaflet';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, GlobalStyles, TextField, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ZoomOutMapIcon from '@mui/icons-material/ZoomOutMap';
import { bboxClip, pointOnFeature, polygon } from '@turf/turf';
import { coordEach } from '@turf/meta';
import { AppContext } from '../AppContext';
import { appDesign, getHighlightColor } from '../theme';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import 'leaflet-draw';
import { GeoSearchControl, OpenStreetMapProvider } from 'leaflet-geosearch';
import 'leaflet-geosearch/assets/css/leaflet.css';
import type { STACItem } from '../types'; 
import { getLatLonCoordsFromGeometry } from '../utils/GeometryUtils';
import RotatedImageOverlay from 'react-leaflet-rotated-imageoverlay';
import ThumbnailOverlay from './ThumbnailOverlay';
import MapActionChip, { type MapActionTargetChange } from './MapActionChip';
import type { SearchResult } from 'leaflet-geosearch/dist/providers/provider.js';
import { GeolocatorProvider } from './providers/GeolocatorProvider';
import { VectorTileLayer } from './layer/VectorTileLayer';
import { getBaseMapAttribution, type BaseMap } from "../basemaps";
import GeoJsonAoiImportControl from './GeoJsonAoiImportControl';
import { AoiImportError, buildAoiSpatialFilter, getAoiParts, parseGeoJsonAoi, type AoiGeometry } from '../utils/GeoJsonAoi';
import { getArcticMaximumResolution } from '../utils/ArcticView';
import { formatLocationCaption, reverseGeocode } from '../services/ReverseGeocoding';
import markerIconUrl from 'leaflet/dist/images/marker-icon.png';
import markerIconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png';

interface LocationPoint {
  longitude: number;
  latitude: number;
  address: string;
  bbox: [number, number, number, number];
}

const AOI_LOCATION_PANE = 'stac-aoi-location';

const locationIcon = L.icon({
  iconUrl: markerIconUrl, iconRetinaUrl: markerIconRetinaUrl, shadowUrl: markerShadowUrl,
  iconSize: [25, 41], iconAnchor: [12, 41], tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});

function createLocationMarker(point: LocationPoint, showTooltip = true) {
  const caption = formatLocationCaption(point.address, point.longitude, point.latitude);
  const text = document.createElement('span');
  text.textContent = caption;
  text.style.whiteSpace = 'pre-line';
  const marker = L.marker([point.latitude, point.longitude], {
    icon: locationIcon, title: caption, alt: caption, pane: AOI_LOCATION_PANE, shadowPane: AOI_LOCATION_PANE,
  }).bindTooltip(text, { permanent: true, direction: 'top', pane: AOI_LOCATION_PANE, className: 'stac-location-tooltip' });
  marker.on('add', () => {
    if (!showTooltip) marker.closeTooltip();
  });
  marker.on('click', event => {
    L.DomEvent.stopPropagation(event);
    marker.openTooltip();
  });
  return marker;
}

function updateLocationMarker(marker: L.Marker, point: LocationPoint) {
  const caption = formatLocationCaption(point.address, point.longitude, point.latitude);
  const text = document.createElement('span');
  text.textContent = caption;
  text.style.whiteSpace = 'pre-line';
  marker.setTooltipContent(text);
  const element = marker.getElement();
  if (element) {
    element.title = caption;
    element.setAttribute('alt', caption);
  }
}

interface DrawnLocationActions {
  add: (marker: L.Marker) => boolean;
  remove: (marker: L.Marker) => void;
}

declare global { interface Window { L: typeof L; } }
window.L = L;

const ARCTIC_GRID_ORIGIN: [number, number] = [-4889334.802955, 4889334.802955];
const ARCTIC_GRID_BOUNDS = L.bounds(
  L.point(-4889334.802955, -4889334.802955),
  L.point(4889334.802955, 4889334.802955)
);
const ARCTIC_GRID_RESOLUTIONS = Array.from(
  // Extend the CRS for overzoom; WMTS requests remain capped at native level 10.
  { length: 19 },
  (_, zoom) => 136421171.96428573 * 0.00028 / (2 ** zoom)
);
const ARCTIC_CRS = new L.Proj.CRS(
  'EPSG:3573',
  '+proj=laea +lat_0=90 +lon_0=-100 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs',
  { origin: ARCTIC_GRID_ORIGIN, resolutions: ARCTIC_GRID_RESOLUTIONS, bounds: ARCTIC_GRID_BOUNDS }
);
// Leaflet constrains panning using the projected SW/NE diagonal of maxBounds.
const ARCTIC_VIEW_BOUNDS = L.latLngBounds(
  ARCTIC_CRS.unproject(L.point(...ARCTIC_GRID_ORIGIN)),
  ARCTIC_CRS.unproject(L.point(-ARCTIC_GRID_ORIGIN[0], -ARCTIC_GRID_ORIGIN[1]))
);

/**
 * Properties for the StacMap component.
 */
interface StacMapProps {
  /** Callback fired when a user selects a search result from GeoSearch */
  onLocationSelected: (bbox: [number, number, number, number]) => void;
  /** Bounding box coordinates used to programmatically animate and zoom the map */
  zoomBounds?: [number, number, number, number] | null;
  /** Zoom the map to the currently loaded search results */
  onZoomToResults: () => void;
  /** Array of STAC features retrieved from the search */
  searchResults?: STACItem[];
  /** Dictionary mapping STAC Item IDs to their assigned highlight color string */
  selectedFootprints?: ReadonlySet<string>;
  /** Callback fired when a user clicks on a rendered GeoJSON footprint */
  onFeatureClick?: (id: string) => void;
  /** ID of the result currently focused from the map or results panel */
  focusedItem?: string | null;
  /** The ID of the item currently hovered on the map or in the results list */
  hoveredItem?: string | null;
  /** Callback fired when the pointer enters or leaves a footprint */
  onHoverItem?: (id: string | null) => void;
  /** Fit the initial map view to Canada */
  focusCanada?: boolean;
  /** Show the location search as an always-visible bar */
  showLocationSearchBar?: boolean;
  /** Compact map controls while a mobile drawer is open. */
  compactControls?: boolean;
  /** Dictionary mapping STAC Item IDs to the URL of their active thumbnail image */
  activeThumbnails?: Record<string, string>;
  /** Allow manual rotation of map thumbnails in the NAPL experience. */
  allowThumbnailRotation?: boolean;
  /** Expose the focused item's map-chip action container. */
  onMapActionTargetChange?: MapActionTargetChange;
  /** Controls placed above the map attribution. */
  mapCornerControls?: ReactNode;
  /** Controls centered above the map attribution. */
  mapCenterControls?: ReactNode;
  /** Callback for updating the active AOI */
  setBbox: (bbox: string | null) => void;
  /** Active AOI in the current app session */
  aoiBbox?: string | null;
  aoiGeometry?: AoiGeometry | null;
  onAoiImported: (geometry: AoiGeometry, bounds: [number, number, number, number]) => void;
}

interface DrawCreatedEvent extends L.LeafletEvent {
  layer: L.Rectangle;
}

type ResultLayer = 'points' | 'footprints';
const DENSE_FOOTPRINT_THRESHOLD = 30;

function getRepresentativePosition(item: STACItem): [number, number] | null {
  if (!item.geometry) return null;
  const [longitude, latitude] = pointOnFeature(item.geometry).geometry.coordinates;
  return [latitude, longitude];
}

function FootprintDensityController({ items, onDensityChange }: {
  items: STACItem[];
  onDensityChange: (isDense: boolean) => void;
}) {
  const map = useMap();
  const initialDensityChecked = useRef(false);

  useEffect(() => {
    if (items.length === 0 || initialDensityChecked.current) return;

    let fallbackTimer: number;
    const checkInitialDensity = () => {
      if (initialDensityChecked.current) return;

      const mapBounds = map.getPixelBounds();
      const visibleFootprints = items.reduce((count, item) => {
        if (!item.geometry) return count;
        const footprintBounds = L.bounds([]);
        coordEach(item.geometry, coordinates => {
          footprintBounds.extend(map.project(L.latLng(coordinates[1], coordinates[0])));
        });
        return footprintBounds.isValid() && mapBounds.intersects(footprintBounds) ? count + 1 : count;
      }, 0);
      initialDensityChecked.current = true;
      if (visibleFootprints >= DENSE_FOOTPRINT_THRESHOLD) onDensityChange(true);
    };

    map.once('moveend', checkInitialDensity);
    fallbackTimer = window.setTimeout(checkInitialDensity, 500);
    return () => {
      map.off('moveend', checkInitialDensity);
      window.clearTimeout(fallbackTimer);
    };
  }, [items, map, onDensityChange]);

  return null;
}

function parseBbox(bbox?: string | null): [number, number, number, number] | null {
  const coordinates = bbox?.split(',').map(Number);
  if (coordinates?.length !== 4 || !coordinates.every(Number.isFinite)) return null;

  const [west, south, east, north] = coordinates;
  return west >= -180 && west < east && east <= 180 && south >= -90 && south < north && north <= 90
    ? [west, south, east, north]
    : null;
}

function ResultPaneInteractionController() {
  const map = useMap();
  useEffect(() => {
    const pane = map.getPane('stac-results')!;
    const container = map.getContainer();
    const start = () => {
      pane.classList.add('stac-aoi-tool-active');
      container.classList.add('stac-map-tool-active');
    };
    const stop = () => {
      pane.classList.remove('stac-aoi-tool-active');
      container.classList.remove('stac-map-tool-active');
    };
    const startEvents = [L.Draw.Event.DRAWSTART, L.Draw.Event.EDITSTART, L.Draw.Event.DELETESTART];
    const stopEvents = [L.Draw.Event.DRAWSTOP, L.Draw.Event.EDITSTOP, L.Draw.Event.DELETESTOP];
    startEvents.forEach(event => map.on(event, start));
    stopEvents.forEach(event => map.on(event, stop));
    return () => {
      startEvents.forEach(event => map.off(event, start));
      stopEvents.forEach(event => map.off(event, stop));
      stop();
    };
  }, [map]);
  return null;
}

function fitMapBounds(map: L.Map, bounds: L.LatLngBounds, zoomOffset = 0) {
  if (map.options.crs !== ARCTIC_CRS) {
    if (zoomOffset === 0) {
      map.fitBounds(bounds, { padding: [50, 50], animate: true });
      return;
    }

    const fitZoom = map.getBoundsZoom(bounds, false, L.point(50, 50));
    const zoom = Math.min(map.getMaxZoom(), fitZoom + zoomOffset);
    map.setView(bounds.getCenter(), zoom, { animate: true });
    return;
  }

  // Polar parallels curve, so opposite geographic corners do not bound their projected extent.
  const projectedBounds = L.bounds([]);
  const south = Math.max(-89.999999, bounds.getSouth());
  const north = Math.min(89.999999, bounds.getNorth());
  for (let step = 0; step <= 64; step++) {
    const fraction = step / 64;
    const longitude = bounds.getWest() + (bounds.getEast() - bounds.getWest()) * fraction;
    const latitude = south + (north - south) * fraction;
    for (const position of [
      L.latLng(south, longitude),
      L.latLng(north, longitude),
      L.latLng(latitude, bounds.getWest()),
      L.latLng(latitude, bounds.getEast())
    ]) {
      const projected = map.project(position, 0);
      if (Number.isFinite(projected.x) && Number.isFinite(projected.y)) projectedBounds.extend(projected);
    }
  }

  const size = projectedBounds.getSize();
  if (!projectedBounds.isValid() || !Number.isFinite(size.x) || !Number.isFinite(size.y) || size.x <= 0 || size.y <= 0) return;
  const available = map.getSize().subtract([100, 100]);
  const scale = Math.min(Math.max(1, available.x) / size.x, Math.max(1, available.y) / size.y);
  const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), ARCTIC_CRS.zoom(scale * ARCTIC_CRS.scale(0)) + zoomOffset));
  const center = bounds.getCenter();
  center.lat = Math.max(-89.999999, Math.min(89.999999, center.lat));
  map.setView(center, zoom, { animate: false });
}

function ArcticViewConstraints() {
  const map = useMap();
  useEffect(() => {
    if (map.options.crs !== ARCTIC_CRS) return;
    const updateMinimumZoom = () => {
      const size = map.getSize();
      // Allow the full tile grid to fit, but keep viewport corners inside LAEA's inverse domain.
      const inverseRadius = 2 * 6371007.180918;
      const gridHalfSize = ARCTIC_GRID_ORIGIN[1];
      const maximumResolution = getArcticMaximumResolution(size.x, size.y, gridHalfSize, inverseRadius);
      map.setMinZoom(Math.max(0, ARCTIC_CRS.zoom(1 / maximumResolution)));
    };
    updateMinimumZoom();
    map.on('resize', updateMinimumZoom);
    return () => { map.off('resize', updateMinimumZoom); };
  }, [map]);
  return null;
}

function MapSizeObserver({ compact }: { compact: boolean }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const parent = container.parentElement;
    const attribution = container.querySelector<HTMLElement>('.leaflet-control-attribution');
    const layerControl = container.querySelector<HTMLElement>('.stac-result-layer-control');
    let observedToolbar: HTMLElement | null = null;
    let observedSearchInput: HTMLElement | null = null;
    const updateSize = () => {
      const attributionHeight = attribution?.getBoundingClientRect().height ?? 0;
      const layerControlWidth = layerControl?.getBoundingClientRect().width ?? 0;
      const short = container.clientHeight < 44 + attributionHeight + 10 + 2 * appDesign.controlSize + 4;
      container.style.setProperty('--stac-attribution-height', `${attributionHeight}px`);
      container.style.setProperty('--stac-layer-control-width', `${layerControlWidth}px`);
      container.classList.toggle('stac-short-map', short);
      container.classList.toggle('stac-short-wide-map', short && container.clientWidth >= 360);
      container.classList.toggle('stac-mobile-drawer-open', compact);
      container.classList.toggle('stac-stacked-search', container.clientWidth < 500 && container.clientHeight >= 220 + attributionHeight);
      const toolbar = container.querySelector<HTMLElement>('.stac-aoi-control');
      const searchInput = container.querySelector<HTMLElement>('.leaflet-geosearch-bar input');
      if (toolbar !== observedToolbar) {
        if (observedToolbar) observer.unobserve(observedToolbar);
        observedToolbar = toolbar;
        if (toolbar) observer.observe(toolbar);
      }
      if (searchInput !== observedSearchInput) {
        if (observedSearchInput) observer.unobserve(observedSearchInput);
        observedSearchInput = searchInput;
        if (searchInput) observer.observe(searchInput);
      }
      const mapRect = container.getBoundingClientRect();
      const controlsBottom = Math.max(
        searchInput ? searchInput.getBoundingClientRect().bottom + 2 : mapRect.top + 10 + appDesign.controlSize,
        layerControl?.getBoundingClientRect().bottom ?? mapRect.top,
      );
      const minimumToggleTop = controlsBottom - mapRect.top + 8;
      const toolbarButtons = toolbar?.querySelectorAll('.leaflet-draw-toolbar > a, .stac-aoi-import-slot').length || 6;
      const requiredHeight = minimumToggleTop + appDesign.controlSize + 8
        + toolbarButtons * appDesign.controlSize + 4 + 2 * appDesign.controlSize + 4 + 20 + attributionHeight;
      container.classList.toggle('stac-compact-map', compact || container.clientHeight < requiredHeight);
      if (parent) {
        const cornerControls = container.querySelector<HTMLElement>('.stac-corner-controls');
        const toolbarTop = toolbar?.getClientRects().length ? toolbar.getBoundingClientRect().top : mapRect.bottom;
        const cornerTop = cornerControls?.getClientRects().length ? cornerControls.getBoundingClientRect().top : mapRect.bottom;
        const toggleTop = Math.max(minimumToggleTop, Math.min(toolbarTop, cornerTop) - mapRect.top - appDesign.controlSize - 8);
        const parentRect = parent.getBoundingClientRect();
        parent.style.setProperty('--stac-panel-toggle-top', `${mapRect.top - parentRect.top + toggleTop}px`);
      }
      map.invalidateSize({ animate: false, pan: false });
    };
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    if (attribution) observer.observe(attribution);
    if (layerControl) observer.observe(layerControl);
    updateSize();
    const frame = requestAnimationFrame(updateSize);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      container.classList.remove('stac-compact-map', 'stac-short-map', 'stac-short-wide-map', 'stac-stacked-search', 'stac-mobile-drawer-open');
      container.style.removeProperty('--stac-attribution-height');
      container.style.removeProperty('--stac-layer-control-width');
      parent?.style.removeProperty('--stac-panel-toggle-top');
    };
  }, [compact, map]);
  return null;
}

interface MapViewRequest {
  basemap: BaseMap | undefined;
  bounds: StacMapProps['zoomBounds'];
  coordinateBounds: StacMapProps['zoomBounds'];
}

function MapZoomController({ basemap, bounds, coordinateBounds, focusCanada, previousRequestRef }: {
  basemap: BaseMap | undefined;
  bounds: StacMapProps['zoomBounds'];
  coordinateBounds: StacMapProps['zoomBounds'];
  focusCanada: boolean;
  previousRequestRef: React.RefObject<MapViewRequest | null>;
}) {
  const map = useMap();
  useEffect(() => {
    const previous = previousRequestRef.current;
    previousRequestRef.current = { basemap, bounds, coordinateBounds };
    const basemapChanged = !previous || previous.basemap?.name !== basemap?.name;
    map.invalidateSize({ animate: false });

    if (basemapChanged && basemap) {
      if (focusCanada && !previous?.basemap) {
        fitMapBounds(map, L.latLngBounds([[41, -141], [84, -52]]), 1);
        return;
      }

      const [minX, minY, maxX, maxY] = basemap.extent;
      const crs = map.options.crs!;
      const extent = L.bounds(
        map.project(crs.unproject(L.point(minX, minY)), 0),
        map.project(crs.unproject(L.point(maxX, maxY)), 0)
      );
      const available = map.getSize().subtract(basemap.type === 'wmts' ? [0, 0] : [40, 40]);
      const size = extent.getSize();
      const scale = Math.min(Math.max(1, available.x) / size.x, Math.max(1, available.y) / size.y);
      const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), crs.zoom(scale * crs.scale(0))));
      map.setView(map.unproject(extent.getCenter(), 0), zoom, { animate: false });
      return;
    }

    const requestedBounds = coordinateBounds && coordinateBounds !== previous?.coordinateBounds
      ? coordinateBounds
      : bounds && bounds !== previous?.bounds
        ? bounds
        : null;
    if (requestedBounds) {
      fitMapBounds(map, L.latLngBounds([[requestedBounds[1], requestedBounds[0]], [requestedBounds[3], requestedBounds[2]]]));
    }
  }, [basemap, bounds, coordinateBounds, focusCanada, map, previousRequestRef]);
  return null;
}

/**
 * Shapes drawn on a repeated world copy (after panning across the antimeridian) have longitudes
 * outside ±180. Shift the whole shape by a multiple of 360° so its centre lies in the canonical world.
 */
function wrapToCanonicalWorld(feature: GeoJSON.Feature): GeoJSON.Feature {
  const longitudes: number[] = [];
  const collect = (value: unknown): void => {
    if (Array.isArray(value) && typeof value[0] === 'number') longitudes.push(value[0]);
    else if (Array.isArray(value)) value.forEach(collect);
  };
  if (!feature.geometry || !('coordinates' in feature.geometry)) return feature;
  collect(feature.geometry.coordinates);
  if (longitudes.length === 0) return feature;
  const shift = 360 * Math.round((Math.min(...longitudes) + Math.max(...longitudes)) / 2 / 360);
  const apply = (value: unknown, offset: number): unknown => Array.isArray(value) && typeof value[0] === 'number'
    ? [value[0] - offset, ...value.slice(1)]
    : Array.isArray(value) ? value.map(item => apply(item, offset)) : value;
  const shifted = shift === 0 ? feature : { ...feature, geometry: { ...feature.geometry, coordinates: apply(feature.geometry.coordinates, shift) } as GeoJSON.Geometry };
  const crossesAntimeridian = Math.min(...longitudes) - shift < -180 || Math.max(...longitudes) - shift > 180;
  if (!crossesAntimeridian || shifted.geometry.type !== 'Polygon') return shifted;
  // Split shapes spanning the antimeridian into the parts on either side of it.
  const world: GeoJSON.BBox = [-180, -90, 180, 90];
  const rings = shifted.geometry.coordinates;
  const parts = [0, 360, -360]
    .map(offset => bboxClip(polygon(apply(rings, offset) as GeoJSON.Position[][]), world).geometry)
    .filter((part): part is GeoJSON.Polygon => part.type === 'Polygon' && part.coordinates.length > 0 && part.coordinates[0].length >= 4)
    .map(part => part.coordinates);
  return { ...shifted, geometry: { type: 'MultiPolygon', coordinates: parts } };
}

/**
 * Attaches the Leaflet.Draw toolbar to the map and listens for completion events.
 * * @param {Object} props
 * @param {Function} props.onAoiDrawn - Callback to pass the generated BBOX up to the parent.
 * @param {Function} props.setBbox - Callback to clear the active AOI when it's removed.
 */
function DrawControl({ onOpenCoordinateEntry, coordinateEntryLabel, drawnItemsRef, drawnLocationActionsRef, aoiBbox, aoiGeometry, onAoiImported, setBbox, locationPoint }: {
  onOpenCoordinateEntry: () => void;
  coordinateEntryLabel: string;
  drawnItemsRef: React.RefObject<L.FeatureGroup>;
  drawnLocationActionsRef: React.RefObject<DrawnLocationActions | null>;
  aoiBbox?: string | null;
  aoiGeometry?: AoiGeometry | null;
  onAoiImported: StacMapProps['onAoiImported'];
  setBbox: (bbox: string | null) => void;
  locationPoint: LocationPoint | null;
}) {
  const map = useMap();
  const { t } = useContext(AppContext)!;
  const [aoiError, setAoiError] = useState<string | null>(null);
  const [importContainer, setImportContainer] = useState<HTMLElement | null>(null);
  // The geometry last derived from the drawn layers. When the parent echoes it back
  // through aoiGeometry, the layers already match and must not be rebuilt.
  const layerGeometryRef = useRef<AoiGeometry | null>(null);
  const aoiGeometryRef = useRef(aoiGeometry ?? null);

  const renderAoiGeometry = useCallback((geometry: AoiGeometry) => {
    const drawnItems = drawnItemsRef.current;
    drawnItems.clearLayers();
    for (const part of getAoiParts(geometry)) {
      L.geoJSON(part, {
        pointToLayer: (_, latlng) => L.circleMarker(latlng, { radius: 6, weight: 2, fillOpacity: 0.7 }),
      }).eachLayer(layer => drawnItems.addLayer(layer));
    }
    layerGeometryRef.current = geometry;
  }, [drawnItemsRef]);

  // Externally supplied AOIs (file import, restored state) replace whatever is drawn.
  useEffect(() => {
    aoiGeometryRef.current = aoiGeometry ?? null;
    const drawnItems = drawnItemsRef.current;
    if (aoiGeometry) {
      if (aoiGeometry !== layerGeometryRef.current) renderAoiGeometry(aoiGeometry);
      return;
    }
    layerGeometryRef.current = null;
    if (!aoiBbox) {
      drawnItems.clearLayers();
      return;
    }
    if (locationPoint && locationPoint.bbox.join(',') === aoiBbox) {
      const previousMarker = drawnItems.getLayers().find((layer): layer is L.Marker =>
        layer instanceof L.Marker && layer.options.icon === locationIcon);
      const showTooltip = previousMarker?.isTooltipOpen() ?? true;
      drawnItems.clearLayers();
      drawnItems.addLayer(createLocationMarker(locationPoint, showTooltip));
      return;
    }
    const coordinates = parseBbox(aoiBbox);
    if (drawnItems.getLayers().length === 0 && coordinates) {
      const [west, south, east, north] = coordinates;
      drawnItems.addLayer(L.rectangle([[south, west], [north, east]]));
    }
  }, [aoiGeometry, aoiBbox, drawnItemsRef, renderAoiGeometry, locationPoint]);

  useEffect(() => {
    const drawnItems = drawnItemsRef.current;
    map.addLayer(drawnItems);
    const hideLocationTooltips = (event: MouseEvent) => {
      if (event.target instanceof Element
        && event.target.closest(`.leaflet-${AOI_LOCATION_PANE}-pane img.leaflet-marker-icon`)) return;
      drawnItems.eachLayer(layer => {
        if (layer instanceof L.Marker && layer.options.icon === locationIcon) layer.closeTooltip();
      });
    };
    document.addEventListener('click', hideLocationTooltips, true);

    const drawControl = new L.Control.Draw({
      position: 'bottomleft',
      edit: { featureGroup: drawnItems, remove: true },
      draw: { polyline: false, polygon: { showArea: false }, circle: false, marker: false, circlemarker: false, rectangle: { showArea: false } },
    });
    
    map.addControl(drawControl);
    const controlContainer = drawControl.getContainer();
    if (controlContainer) {
      controlContainer.classList.add('stac-aoi-control');
      controlContainer.querySelectorAll('.leaflet-draw-toolbar').forEach(toolbar => toolbar.classList.remove('leaflet-bar'));
      const uploadSlot = L.DomUtil.create('div', 'stac-aoi-import-slot');
      controlContainer.prepend(uploadSlot);
      setImportContainer(uploadSlot);
    }
    const deleteButton = drawControl.getContainer()?.querySelector<HTMLAnchorElement>('.leaflet-draw-edit-remove');
    const updateDeleteButtonState = () => {
      if (!deleteButton) return;
      const count = drawnItems.getLayers().length;
      deleteButton.classList.toggle('stac-delete-available', count > 0);
      deleteButton.dataset.geometryCount = String(count);
      const label = t('deleteAoiGeometries').replace('{count}', String(count));
      deleteButton.title = label;
      deleteButton.setAttribute('aria-label', label);
    };
    drawnItems.on('layeradd layerremove', updateDeleteButtonState);
    updateDeleteButtonState();
    const hideDeleteBadge = () => controlContainer?.classList.add('stac-actions-open');
    const showDeleteBadge = () => controlContainer?.classList.remove('stac-actions-open');
    map.on(L.Draw.Event.TOOLBAROPENED, hideDeleteBadge);
    map.on(L.Draw.Event.TOOLBARCLOSED, showDeleteBadge);

    const drawToolbar = drawControl.getContainer()?.querySelector('.leaflet-draw-toolbar');
    if (drawToolbar instanceof HTMLElement) {
      const coordinateButton = L.DomUtil.create('a', 'leaflet-draw-coordinate-entry', drawToolbar);
      coordinateButton.href = '#';
      coordinateButton.title = coordinateEntryLabel;
      coordinateButton.setAttribute('role', 'button');
      coordinateButton.setAttribute('aria-label', coordinateEntryLabel);
      coordinateButton.textContent = '';
      coordinateButton.style.backgroundImage = 'none';
      coordinateButton.style.color = '#fff';
      coordinateButton.style.fontSize = '10px';
      coordinateButton.style.fontWeight = 'bold';
      coordinateButton.style.lineHeight = '26px';
      coordinateButton.style.position = 'relative';
      L.DomEvent.disableClickPropagation(coordinateButton);
      L.DomEvent.on(coordinateButton, 'click', (event) => {
        L.DomEvent.preventDefault(event);
        onOpenCoordinateEntry();
      });
    }
    
    // Every drawn layer is a separate AOI; together they form one geometry whose parts are ORed in the search filter.
    const syncAoiFromLayers = () => {
      const layers = drawnItems.getLayers() as Array<L.Layer & { toGeoJSON(): GeoJSON.Feature }>;
      if (layers.length === 0) {
        layerGeometryRef.current = null;
        setBbox(null);
        return;
      }
      const geometries = layers.map(layer => parseGeoJsonAoi(JSON.stringify(wrapToCanonicalWorld(layer.toGeoJSON()))));
      const geometry: AoiGeometry = geometries.length === 1 ? geometries[0] : { type: 'GeometryCollection', geometries };
      buildAoiSpatialFilter(geometry);
      const bounds = drawnItems.getBounds();
      layerGeometryRef.current = geometry;
      onAoiImported(geometry, [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
    };
    const showAoiError = (error: unknown) => setAoiError(t(error instanceof AoiImportError ? error.translationKey : 'aoiInvalidPolygon'));

    const addDrawnLayer = (layer: L.Layer) => {
      drawnItems.addLayer(layer);
      try {
        syncAoiFromLayers();
        setAoiError(null);
        return true;
      } catch (error) {
        drawnItems.removeLayer(layer);
        showAoiError(error);
        return false;
      }
    };

    const onDrawCreated = (e: L.LeafletEvent) => {
      addDrawnLayer((e as DrawCreatedEvent).layer);
    };

    const onDrawEditedOrDeleted = () => {
      try {
        syncAoiFromLayers();
        setAoiError(null);
      } catch (error) {
        if (aoiGeometryRef.current) renderAoiGeometry(aoiGeometryRef.current);
        showAoiError(error);
      }
    };

    drawnLocationActionsRef.current = {
      add: addDrawnLayer,
      remove: marker => {
        if (!drawnItems.hasLayer(marker)) return;
        drawnItems.removeLayer(marker);
        onDrawEditedOrDeleted();
      },
    };

    map.on(L.Draw.Event.CREATED, onDrawCreated);
    map.on(L.Draw.Event.DELETED, onDrawEditedOrDeleted);
    map.on(L.Draw.Event.EDITED, onDrawEditedOrDeleted);
    
    return () => { 
      drawnLocationActionsRef.current = null;
      document.removeEventListener('click', hideLocationTooltips, true);
      drawnItems.off('layeradd layerremove', updateDeleteButtonState);
      map.off(L.Draw.Event.TOOLBAROPENED, hideDeleteBadge);
      map.off(L.Draw.Event.TOOLBARCLOSED, showDeleteBadge);
      setImportContainer(null);
      map.removeControl(drawControl); 
      map.off(L.Draw.Event.CREATED, onDrawCreated); 
      map.off(L.Draw.Event.DELETED, onDrawEditedOrDeleted);
      map.off(L.Draw.Event.EDITED, onDrawEditedOrDeleted);
    };
  }, [map, onOpenCoordinateEntry, coordinateEntryLabel, drawnItemsRef, drawnLocationActionsRef, onAoiImported, setBbox, renderAoiGeometry, t]);
  
  return <>
    {importContainer && <GeoJsonAoiImportControl container={importContainer} onImport={onAoiImported} />}
    {aoiError && <Alert severity="error" onClose={() => setAoiError(null)} sx={{ position: 'absolute', bottom: 32, left: 48, right: 48, zIndex: 1000 }}>{aoiError}</Alert>}
  </>;
}

const POINT_SEARCH_HALF_SIZE_METERS = 5;
const METERS_PER_DEGREE = 111_320;

function createPointSearchBbox(longitude: number, latitude: number): [number, number, number, number] {
  const latitudeDelta = POINT_SEARCH_HALF_SIZE_METERS / METERS_PER_DEGREE;
  const lat = Math.min(90 - latitudeDelta, Math.max(-90 + latitudeDelta, latitude));
  const longitudeMetersPerDegree = METERS_PER_DEGREE * Math.cos(lat * Math.PI / 180);
  const longitudeDelta = POINT_SEARCH_HALF_SIZE_METERS / longitudeMetersPerDegree;
  const lon = Math.min(180 - longitudeDelta, Math.max(-180 + longitudeDelta, longitude));

  return [
    Number((lon - longitudeDelta).toFixed(10)),
    Number((lat - latitudeDelta).toFixed(10)),
    Number((lon + longitudeDelta).toFixed(10)),
    Number((lat + latitudeDelta).toFixed(10)),
  ];
}

/**
 * Adds a confirmation chip beside the location pin created by a right-click.
 * Ignores clicks that finish a draw, edit or delete gesture.
 */
function ClickToSearch({ onCancel, onCandidateSelected, drawnItemsRef, label, color, textColor }: {
  onCancel: () => void;
  onCandidateSelected: (longitude: number, latitude: number) => boolean;
  drawnItemsRef: React.RefObject<L.FeatureGroup>;
  label: string;
  color: string;
  textColor: string;
}) {
  const map = useMap();
  const [point, setPoint] = useState<LatLng | null>(null);
  const pointRef = useRef<LatLng | null>(null);

  const updatePoint = (nextPoint: LatLng | null) => {
    pointRef.current = nextPoint;
    setPoint(nextPoint);
  };

  const icon = useMemo(() => L.divIcon({
    className: 'stac-search-here',
    iconSize: [0, 0],
    html: `<span class="chip" style="background:${color};color:${textColor}">${label} &rarr;</span>`,
  }), [label, color, textColor]);

  useEffect(() => {
    const drawnItems = drawnItemsRef.current;
    let active = true;
    const onAoiRemoved = () => {
      // Replacing a pin to update its address must not dismiss the confirmation chip.
      queueMicrotask(() => {
        if (active && drawnItems.getLayers().length === 0) {
          pointRef.current = null;
          setPoint(null);
        }
      });
    };
    drawnItems.on('layerremove', onAoiRemoved);
    return () => { active = false; drawnItems.off('layerremove', onAoiRemoved); };
  }, [drawnItemsRef]);

  useEffect(() => {
    const drawnItems = drawnItemsRef.current;
    let toolActive = false;
    let toolStoppedAt = 0;
    const onToolStart = () => { toolActive = true; updatePoint(null); };
    const onToolStop = () => { toolActive = false; toolStoppedAt = Date.now(); };
    // The click that ends a rectangle drag arrives just after draw:drawstop.
    const onContextMenu = (e: L.LeafletMouseEvent) => {
      const target = e.originalEvent.target;
      if (target instanceof Element) {
        if (target.closest('.stac-result-layer-control, .leaflet-control, .leaflet-marker-icon')) return;
        const isAoiPath = drawnItems.getLayers().some(layer =>
          layer instanceof L.Path && layer.getElement()?.contains(target));
        if (!isAoiPath && target.closest('.leaflet-interactive')) return;
      }
      if (toolActive || Date.now() - toolStoppedAt <= 300) return;
      L.DomEvent.preventDefault(e.originalEvent);
      const candidate = e.latlng.wrap();
      if (onCandidateSelected(candidate.lng, candidate.lat)) updatePoint(candidate);
    };
    const onMapClick = (e: L.LeafletMouseEvent) => {
      if (!pointRef.current) return;
      const target = e.originalEvent.target;
      if (target instanceof Element && target.closest('.stac-result-layer-control, .leaflet-control, .leaflet-marker-icon')) return;
      updatePoint(null);
    };
    const onKeyDown = (e: L.LeafletKeyboardEvent) => {
      if (e.originalEvent.key === 'Escape' && pointRef.current) {
        updatePoint(null);
        onCancel();
      }
    };

    const startEvents = [L.Draw.Event.DRAWSTART, L.Draw.Event.EDITSTART, L.Draw.Event.DELETESTART];
    const stopEvents = [L.Draw.Event.DRAWSTOP, L.Draw.Event.EDITSTOP, L.Draw.Event.DELETESTOP];
    startEvents.forEach(ev => map.on(ev, onToolStart));
    stopEvents.forEach(ev => map.on(ev, onToolStop));
    map.on('contextmenu', onContextMenu);
    map.on('click', onMapClick);
    map.on('keydown', onKeyDown);
    return () => {
      startEvents.forEach(ev => map.off(ev, onToolStart));
      stopEvents.forEach(ev => map.off(ev, onToolStop));
      map.off('contextmenu', onContextMenu);
      map.off('click', onMapClick);
      map.off('keydown', onKeyDown);
    };
  }, [map, onCancel, onCandidateSelected, drawnItemsRef]);

  if (!point) return null;
  return (
    <Marker
      position={point}
      icon={icon}
      title={label}
      alt={label}
      eventHandlers={{ click: () => updatePoint(null) }}
    />
  );
}

function SearchControl({onPointSelected, searchLabel, clearLabel, selectedProvider, showBar}: {
  onPointSelected: (point: LocationPoint) => void;
  searchLabel: string;
  clearLabel: string;
  selectedProvider: string;
  showBar: boolean;
}) {
  const map = useMap();
  
  useEffect(() => {

    const provider = selectedProvider === 'osm' ? new OpenStreetMapProvider() : new GeolocatorProvider();

    const searchControl = new (GeoSearchControl as unknown as new (options: object) => L.Control)({
      provider: provider,
      style: showBar ? 'bar' : 'button',
      autoClose: true,
      keepResult: true,
      retainZoomLevel: false,
      showMarker: false,
      searchLabel: searchLabel + '...',
      ...(showBar ? { clearSearchLabel: clearLabel } : {}),
    });

    const handleShowLocation = (event:LeafletEvent) => {

      const result = event as LeafletEvent & {location: SearchResult}
      const b = result.location.bounds;
      const { x: longitude, y: latitude, label: address } = result.location;
      let bbox = createPointSearchBbox(longitude, latitude);
      if (b) {
        // Leaflet geosearch returns bounds [[S,W],[N,E]]
        const southWest = L.latLng(b[0][0], b[0][1]);
        const northEast = L.latLng(b[1][0], b[1][1]);
        const bounds = L.latLngBounds(southWest, northEast);
        fitMapBounds(map, bounds);

        bbox = [b[0][1], b[0][0], b[1][1], b[1][0]];
      } else {
        fitMapBounds(map, L.latLngBounds([[bbox[1], bbox[0]], [bbox[3], bbox[2]]]));
      }
      onPointSelected({ longitude, latitude, address, bbox });
    };
    
    map.addControl(searchControl);
    if (showBar) {
      map.getContainer().querySelector<HTMLInputElement>('.leaflet-geosearch-bar input')
        ?.setAttribute('aria-label', searchLabel);
    }
    map.on('geosearch/showlocation', handleShowLocation);

    return () => {
      map.removeControl(searchControl);
      map.off('geosearch/showlocation', handleShowLocation);
    };
  }, [map, searchLabel, clearLabel, onPointSelected, selectedProvider, showBar]);

  return null;
}

/**
 * Main map component that renders the base layer, drawing tools, STAC footprints, and image overlays.
 * * @param {StacMapProps} props - The properties applied to the map.
 * @returns {JSX.Element} The rendered React-Leaflet MapContainer.
 */
const FOOTPRINT_STAGGER_MS = 35;
const FOOTPRINT_STAGGER_MAX_MS = 700;
const EMPTY_SET: ReadonlySet<string> = new Set();
const FootprintStyles = () => {
  const theme = useTheme();
  const controlBorder = theme.palette.mode === 'dark' ? appDesign.darkBorder : appDesign.lightBorder;
  const controlHover = theme.palette.mode === 'dark' ? appDesign.darkHover : appDesign.lightHover;
  
  // Centralized AOI button icon definitions for consistent styling
  // Add new buttons by adding entries here - the styling will be automatically applied
  const aoiButtonIcons = {
    rectangle: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='${theme.palette.mode === 'dark' ? 'white' : '%23555'}'%3E%3Crect x='3' y='5' width='18' height='14' stroke='${theme.palette.mode === 'dark' ? 'white' : '%23555'}' stroke-width='1.5' fill='none'/%3E%3C/svg%3E")`,
    polygon: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${theme.palette.mode === 'dark' ? 'white' : '%23555'}' stroke-width='1.5'%3E%3Cpath d='M12 2l8 6v10l-8 4-8-4V8l8-6z'/%3E%3C/svg%3E")`,
    edit: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='${theme.palette.mode === 'dark' ? 'white' : '%23555'}'%3E%3Cpath d='M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z'/%3E%3Cpath d='M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z'/%3E%3C/svg%3E")`,
    delete: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='${theme.palette.mode === 'dark' ? 'white' : '%23555'}'%3E%3Cpath d='M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z'/%3E%3C/svg%3E")`,
    coordinate: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2C7.58 2 4 5.58 4 10c0 5.25 8 13 8 13s8-7.75 8-13c0-4.42-3.58-8-8-8zm0 11c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z' fill='${theme.palette.mode === 'dark' ? 'white' : '%23555'}'/%3E%3C/svg%3E")`,
  };

  return (
  <GlobalStyles styles={{
    '.leaflet-container, .leaflet-container .leaflet-draw-actions a, .leaflet-container .leaflet-draw-tooltip': { fontFamily: theme.typography.fontFamily },
    '.leaflet-container .stac-location-tooltip': {
      width: 260,
      maxWidth: 'calc(100vw - 40px)',
      boxSizing: 'border-box',
      whiteSpace: 'pre-line',
      overflowWrap: 'anywhere',
    },
    '.stac-location-search-map .leaflet-geosearch-bar': {
      margin: '10px 0 0 10px',
      width: 'min(400px, calc(100% - var(--stac-layer-control-width, 140px) - 30px))',
      maxWidth: 'none',
    },
    '.stac-location-search-map.stac-stacked-search .leaflet-geosearch-bar': {
      width: 'calc(100% - 20px)',
    },
    '.leaflet-container .leaflet-control-zoom': {
      border: `2px solid ${controlBorder}`,
      backgroundClip: 'padding-box',
    },
    '.leaflet-container .leaflet-control-zoom a': {
      width: appDesign.controlSize, height: appDesign.controlSize, lineHeight: `${appDesign.controlSize}px`,
      backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary,
    },
    '.leaflet-container .leaflet-control-zoom a:hover': { backgroundColor: controlHover },
    '.leaflet-container .leaflet-bottom.leaflet-left .leaflet-control-zoom': {
      marginBottom: 'calc(var(--stac-attribution-height, 0px) + 10px)',
    },
    '.stac-center-controls': {
      position: 'absolute', left: '50%', bottom: 'calc(var(--stac-attribution-height, 0px) + 10px)',
      transform: 'translateX(-50%)', zIndex: 1001,
    },
    '.stac-compact-map .leaflet-bottom.leaflet-right .stac-corner-controls': {
      marginBottom: `calc(var(--stac-attribution-height, 0px) + ${appDesign.controlSize + 14}px)`,
    },
    '.stac-mobile-drawer-open:not(.stac-map-tool-active) .leaflet-bottom.leaflet-right .stac-corner-controls': {
      marginBottom: 'calc(var(--stac-attribution-height, 0px) + 10px)',
    },
    '@container (max-width: 570px)': {
      '.stac-compact-map .stac-center-controls': {
        bottom: 'calc(var(--stac-attribution-height, 0px) + 54px)',
      },
    },
    '@container (max-width: 632px)': {
      '.stac-short-wide-map .stac-center-controls': {
        bottom: 'calc(var(--stac-attribution-height, 0px) + 54px)',
      },
    },
    '.stac-location-search-map .leaflet-geosearch-bar form': {
      padding: 0,
      border: `2px solid ${controlBorder}`,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
    },
    '.stac-location-search-map .leaflet-geosearch-bar form input': {
      minWidth: 0,
      width: '100%',
      minHeight: appDesign.controlSize,
      height: 'auto',
      padding: `8px ${appDesign.controlSize + 8}px 8px 12px`,
      textIndent: 0,
      font: `${appDesign.interfaceText}/1.4 ${theme.typography.fontFamily}`,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
    },
    '.stac-location-search-map .leaflet-geosearch-bar form input::placeholder': {
      color: theme.palette.text.secondary,
      opacity: 1,
    },
    '.stac-location-search-map .leaflet-geosearch-bar button.reset': {
      width: appDesign.controlSize,
      height: appDesign.controlSize,
      padding: 0,
      lineHeight: `${appDesign.controlSize}px`,
      fontSize: '1.25rem',
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
    },
    '.stac-location-search-map .leaflet-geosearch-bar button.reset:hover': { backgroundColor: controlHover },
    '.stac-location-search-map .leaflet-geosearch-bar .results': {
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
      fontSize: appDesign.interfaceText,
    },
    '.stac-location-search-map .leaflet-geosearch-bar .results > *': {
      minHeight: appDesign.controlSize,
      lineHeight: 1.4,
      padding: '8px 12px',
    },
    '.stac-location-search-map .leaflet-geosearch-bar .results.active': { borderColor: controlBorder },
    '.stac-location-search-map .leaflet-geosearch-bar .results > .active, .stac-location-search-map .leaflet-geosearch-bar .results > :hover': {
      backgroundColor: controlHover,
      borderColor: controlBorder,
    },
    '.stac-location-search-map .leaflet-geosearch-bar form:focus-within': {
      outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
      outlineOffset: 1,
    },
    '.stac-location-search-map .leaflet-geosearch-bar button.reset:focus-visible': {
      outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
      outlineOffset: '-3px',
    },
    '@keyframes stacControlHint': {
      '0%, 100%': { outlineColor: theme.palette.primary.main },
      '50%': { outlineColor: 'transparent' },
    },
    '.stac-location-search-map .stac-instruction-highlight': {
      outline: `3px solid ${theme.palette.primary.main}`,
      outlineOffset: 2,
      animation: 'stacControlHint 0.8s ease-in-out 3',
    },
    '.stac-result-layer-control': { top: 10, zIndex: 1000 },
    '.stac-location-search-map .stac-result-layer-control': { zIndex: 999 },
    '.stac-location-search-map.stac-stacked-search .stac-result-layer-control': { top: appDesign.controlSize + 24 },
    '@keyframes stacFootprintIn': {
      from: { opacity: 0, transform: 'scale(0.85)' },
      to: { opacity: 1, transform: 'none' },
    },
    '.stac-footprint': {
      transformBox: 'fill-box',
      transformOrigin: 'center',
      animation: 'stacFootprintIn 450ms cubic-bezier(0.2, 0.8, 0.2, 1.2) both',
      transition: 'fill-opacity 150ms ease, stroke-opacity 150ms ease, stroke-width 150ms ease',
    },
    '.leaflet-container .stac-aoi-tool-active .leaflet-interactive': { pointerEvents: 'none' },
    '.stac-map-action-chip': { pointerEvents: 'none', width: 'max-content !important', height: 'auto !important' },
    '.stac-map-actions': {
      pointerEvents: 'auto', display: 'flex', alignItems: 'center',
      backgroundColor: theme.palette.background.paper, borderRadius: theme.shape.borderRadius, boxShadow: theme.shadows[2],
    },
    '.stac-map-actions .MuiIconButton-root': { width: appDesign.controlSize, height: appDesign.controlSize, borderRadius: 6 },
    '.stac-map-actions .MuiIconButton-root:focus-visible, .stac-map-actions .MuiIconButton-root.Mui-focusVisible': {
      outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
      outlineOffset: '-3px',
    },
    '.stac-map-primary-actions:empty, .stac-map-extra-actions:empty': { display: 'none' },
    '.stac-search-here': { overflow: 'visible', cursor: 'pointer' },
    '.stac-search-here .chip': {
      position: 'absolute',
      left: 18,
      top: -appDesign.controlSize / 2,
      height: appDesign.controlSize,
      padding: '0 12px',
      display: 'flex',
      alignItems: 'center',
      borderRadius: appDesign.controlSize / 2,
      whiteSpace: 'nowrap',
      font: `600 ${appDesign.interfaceText}/1.2 ${theme.typography.fontFamily}`,
      boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
      transformOrigin: 'left center',
      animation: 'stacFootprintIn 200ms ease-out both',
      transition: 'filter 120ms ease',
    },
    '.stac-aoi-control': {
      border: `2px solid ${controlBorder}`,
      borderRadius: 4,
      backgroundColor: theme.palette.background.paper,
      backgroundClip: 'padding-box',
      display: 'flex',
      flexDirection: 'column',
      width: 'fit-content',
    },
    '.stac-mobile-drawer-open:not(.stac-map-tool-active) .stac-aoi-control': { display: 'none' },
    '.stac-aoi-control .leaflet-draw-toolbar': {
      border: 0,
      borderRadius: 0,
      boxShadow: 'none',
      marginTop: 0,
      display: 'flex !important',
      flexDirection: 'column',
    },
    '.stac-aoi-control .leaflet-draw-toolbar > a': {
      width: appDesign.controlSize,
      height: appDesign.controlSize,
      lineHeight: `${appDesign.controlSize}px`,
      borderRadius: 0,
      borderBottom: `1px solid ${controlBorder}`,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
      backgroundImage: 'none !important',
      position: 'relative',
    },
    '.stac-aoi-control .leaflet-draw-toolbar > a::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '20px',
      height: '20px',
      backgroundSize: 'contain',
      backgroundRepeat: 'no-repeat',
    },
    '.stac-aoi-control .leaflet-draw-draw-rectangle::after': {
      backgroundImage: aoiButtonIcons.rectangle,
    },
    '.stac-aoi-control .leaflet-draw-draw-polygon::after': {
      backgroundImage: aoiButtonIcons.polygon,
    },
    '.stac-aoi-control .leaflet-draw-edit-edit::after': {
      backgroundImage: aoiButtonIcons.edit,
    },
    '.leaflet-draw-coordinate-entry::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '20px',
      height: '20px',
      backgroundImage: aoiButtonIcons.coordinate,
      backgroundSize: 'contain',
      backgroundRepeat: 'no-repeat',
    },
    '.stac-aoi-control .leaflet-draw-edit-remove::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '20px',
      height: '20px',
      backgroundImage: aoiButtonIcons.delete,
      backgroundSize: 'contain',
      backgroundRepeat: 'no-repeat',
      zIndex: 2,
    },
    '.stac-aoi-control .leaflet-draw-toolbar > a:hover, .stac-aoi-control .leaflet-draw-actions a:hover': {
      backgroundColor: controlHover,
    },
    '.stac-aoi-control .leaflet-draw-actions a': {
      backgroundColor: theme.palette.background.paper,
      borderLeft: `1px solid ${controlBorder}`,
      color: theme.palette.text.primary,
      height: appDesign.controlSize,
      lineHeight: `${appDesign.controlSize}px`,
      fontSize: appDesign.interfaceText,
    },
    '.stac-aoi-control .leaflet-draw-actions': {
      left: '100% !important',
    },
    '.leaflet-container .leaflet-control-zoom a:focus-visible, .stac-aoi-control a:focus-visible, .stac-aoi-control button:focus-visible': {
      outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
      outlineOffset: '-3px',
      position: 'relative',
      zIndex: 3,
    },
    '.stac-aoi-control .stac-aoi-import-slot': {
      width: appDesign.controlSize,
      height: appDesign.controlSize,
      borderBottom: `1px solid ${controlBorder}`,
      backgroundColor: theme.palette.background.paper,
    },
    '.stac-compact-map .stac-aoi-control, .stac-compact-map .stac-aoi-control .leaflet-draw-toolbar': {
      flexDirection: 'row',
    },
    '.stac-compact-map .leaflet-bottom.leaflet-left .stac-aoi-control': {
      position: 'absolute',
      left: appDesign.controlSize + 10,
      bottom: 0,
      marginBottom: 'calc(var(--stac-attribution-height, 0px) + 10px)',
    },
    '.stac-compact-map .stac-aoi-control .stac-aoi-import-slot': {
      borderBottom: 0,
      boxShadow: `inset -1px 0 ${controlBorder}`,
    },
    '.stac-compact-map .stac-aoi-control .leaflet-draw-toolbar > a': {
      borderBottom: 0,
      borderRight: `1px solid ${controlBorder}`,
    },
    '.stac-compact-map .stac-aoi-control .leaflet-draw-actions': {
      left: '0 !important',
      top: 'auto !important',
      bottom: `${appDesign.controlSize}px !important`,
    },
    '.stac-compact-map .stac-aoi-control .leaflet-draw-section:last-of-type .leaflet-draw-actions': {
      left: 'auto !important',
      right: 0,
    },
    '.stac-short-wide-map .leaflet-control-zoom': { display: 'flex' },
    '.stac-short-wide-map .leaflet-control-zoom-in': {
      borderBottom: 0, borderRight: `1px solid ${controlBorder}`, borderRadius: '2px 0 0 2px',
    },
    '.stac-short-wide-map .leaflet-control-zoom-out': { borderRadius: '0 2px 2px 0' },
    '.stac-short-wide-map .leaflet-bottom.leaflet-left .stac-aoi-control': { left: 2 * appDesign.controlSize + 10 },
    '@container (max-width: 440px)': {
      '.stac-compact-map:has(.stac-center-controls) .leaflet-bottom.leaflet-right .stac-corner-controls': {
        marginBottom: `calc(var(--stac-attribution-height, 0px) + ${2 * appDesign.controlSize + 22}px)`,
      },
      '.stac-compact-map .stac-aoi-control .leaflet-draw-section:not(:last-of-type) .leaflet-draw-actions': {
        left: `-${appDesign.controlSize}px !important`,
      },
      '.stac-compact-map .stac-aoi-control .leaflet-draw-actions a': { fontSize: '0.875rem' },
    },
    '.stac-short-map .leaflet-bottom.leaflet-left': { zIndex: 1001 },
    '@container (min-width: 600px)': {
      '.stac-short-wide-map .stac-aoi-control .leaflet-draw-section': { position: 'static' },
      '.stac-short-wide-map .stac-aoi-control .leaflet-draw-section .leaflet-draw-actions, .stac-short-wide-map .stac-aoi-control .leaflet-draw-section:last-of-type .leaflet-draw-actions': {
        left: '100% !important', right: 'auto !important', top: '0 !important', bottom: 'auto !important',
      },
    },
    '.stac-location-search-map.stac-short-map:not(.stac-short-wide-map) .leaflet-geosearch-bar': {
      marginLeft: appDesign.controlSize + 24,
      width: `min(400px, calc(100% - var(--stac-layer-control-width, 140px) - ${appDesign.controlSize + 44}px))`,
    },
    '.stac-aoi-control .leaflet-draw-edit-remove': {
      borderRight: 0,
      borderBottom: 0,
    },
    '.leaflet-draw-toolbar .leaflet-draw-edit-remove': {
      position: 'relative',
      overflow: 'visible',
    },
    '.leaflet-draw-toolbar .leaflet-draw-edit-remove.stac-delete-available::before': {
      content: 'attr(data-geometry-count)',
      position: 'absolute',
      top: -5,
      right: -7,
      minWidth: 16,
      height: 16,
      padding: '0 3px',
      boxSizing: 'border-box',
      borderRadius: 8,
      backgroundColor: '#b3192e',
      color: '#fff',
      font: `700 10px/16px ${theme.typography.fontFamily}`,
      textAlign: 'center',
      pointerEvents: 'none',
      zIndex: 1,
    },
    '.leaflet-draw-toolbar .leaflet-draw-edit-remove.leaflet-disabled::before': {
      backgroundColor: '#757575',
    },
      '.stac-aoi-control.stac-actions-open .leaflet-draw-edit-remove::before': {
        display: 'none',
      },
    '.leaflet-draw-toolbar .leaflet-draw-edit-remove.stac-delete-available': {
      backgroundImage: 'none',
    },
    '.leaflet-draw-toolbar .leaflet-draw-edit-remove.stac-delete-available::after': {
      content: '""',
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: 18,
      height: 18,
      transform: 'translate(-50%, -50%)',
      backgroundColor: theme.palette.error.main,
      maskImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 9h2v9H8zm6 0h2v9h-2zM18 4h-3.5l-1-1h-5l-1 1H5v2h14V4zM6 7v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6z'/%3E%3C/svg%3E\")",
      maskRepeat: 'no-repeat',
      maskPosition: 'center',
      maskSize: 'contain',
      WebkitMaskImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 9h2v9H8zm6 0h2v9h-2zM18 4h-3.5l-1-1h-5l-1 1H5v2h14V4zM6 7v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6z'/%3E%3C/svg%3E\")",
      WebkitMaskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      WebkitMaskSize: 'contain',
    },
    '.stac-search-here:focus-visible .chip': {
      outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
      outlineOffset: 2,
    },
    '@media (prefers-reduced-motion: reduce)': {
      '.stac-location-search-map .stac-instruction-highlight': { animation: 'none' },
      '.stac-footprint, .stac-search-here .chip': { animation: 'none', transition: 'none' },
    },
  }} />
  );
};

function MapCornerControls({ children, centered = false }: { children: ReactNode; centered?: boolean }) {
  const map = useMap();
  const [container] = useState(() => {
    const element = L.DomUtil.create('div');
    L.DomEvent.disableClickPropagation(element);
    L.DomEvent.disableScrollPropagation(element);
    return element;
  });

  useEffect(() => {
    if (centered) {
      container.classList.add('stac-center-controls');
      map.getContainer().appendChild(container);
      return () => { container.remove(); };
    }
    container.classList.add('stac-corner-controls');
    const control = new L.Control({ position: 'bottomright' });
    control.onAdd = () => container;
    control.addTo(map);
    return () => { control.remove(); };
  }, [centered, container, map]);

  return createPortal(children, container);
}

export default function StacMap(props: StacMapProps) {
  const { baseMapLayer } = useContext(AppContext)!;
  const previousViewRequestRef = useRef<MapViewRequest | null>(null);
  const [thumbnailRotations] = useState(() => new Map<string, number>());
  const [locationPoint, setLocationPoint] = useState<LocationPoint | null>(null);
  const [geocodingError, setGeocodingError] = useState(false);
  const reverseRequestRef = useRef<AbortController | null>(null);
  useEffect(() => () => reverseRequestRef.current?.abort(), []);
  useEffect(() => {
    for (const id of thumbnailRotations.keys()) {
      if (!props.activeThumbnails?.[id]) thumbnailRotations.delete(id);
    }
  }, [props.activeThumbnails, thumbnailRotations]);
  // Leaflet layers and controls belong to one map and must not survive a CRS change.
  return <ProjectedStacMap key={baseMapLayer?.type === "wmts" ? "arctic" : "mercator"} {...props} previousViewRequestRef={previousViewRequestRef} thumbnailRotations={thumbnailRotations} locationPoint={locationPoint} setLocationPoint={setLocationPoint} geocodingError={geocodingError} setGeocodingError={setGeocodingError} reverseRequestRef={reverseRequestRef} />;
}

function ProjectedStacMap({ onLocationSelected, zoomBounds, onZoomToResults, searchResults = [], selectedFootprints = EMPTY_SET, onFeatureClick, focusedItem = null, hoveredItem = null, onHoverItem, focusCanada = false, showLocationSearchBar = false, compactControls = false, activeThumbnails = {}, allowThumbnailRotation = false, onMapActionTargetChange, mapCornerControls, mapCenterControls, aoiBbox, aoiGeometry, onAoiImported, setBbox, previousViewRequestRef, thumbnailRotations, locationPoint, setLocationPoint, geocodingError, setGeocodingError, reverseRequestRef }: StacMapProps & {
  previousViewRequestRef: React.RefObject<MapViewRequest | null>;
  thumbnailRotations: Map<string, number>;
  locationPoint: LocationPoint | null;
  setLocationPoint: React.Dispatch<React.SetStateAction<LocationPoint | null>>;
  geocodingError: boolean;
  setGeocodingError: React.Dispatch<React.SetStateAction<boolean>>;
  reverseRequestRef: React.RefObject<AbortController | null>;
}) {
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  const drawnItemsRef = useRef<L.FeatureGroup>(new L.FeatureGroup());
  const drawnLocationActionsRef = useRef<DrawnLocationActions | null>(null);
  const pendingLocationRef = useRef<{ marker: L.Marker; combined: boolean } | null>(null);
  const [failedCombinedPoint, setFailedCombinedPoint] = useState<GeoJSON.Point | null>(null);
  useEffect(() => {
    if (!aoiBbox || (aoiGeometry && !pendingLocationRef.current?.combined)) reverseRequestRef.current?.abort();
  }, [aoiBbox, aoiGeometry, reverseRequestRef]);
  const resultLayerControlRef = useRef<HTMLDivElement>(null);
  const { language, locationSearchProvider, baseMapLayer, thumbnailOpacity, t } = useContext(AppContext)!;
  const thumbnailOverlayOptions = useMemo(() => ({ zIndex: 1000, opacity: thumbnailOpacity / 100 }), [thumbnailOpacity]);
  const [resultLayer, setResultLayer] = useState<ResultLayer>('footprints');
  const userSelectedResultLayer = useRef(false);
  const handleDensityChange = useCallback((isDense: boolean) => {
    if (isDense && !userSelectedResultLayer.current) setResultLayer('points');
  }, []);
  const [coordinateDialogOpen, setCoordinateDialogOpen] = useState(false);
  const [coordinateValues, setCoordinateValues] = useState(['', '']);
  const [coordinateError, setCoordinateError] = useState(false);
  const [coordinateZoomBounds, setCoordinateZoomBounds] = useState<[number, number, number, number] | null>(null);
  const coordinateLabels = [t('longitude'), t('latitude')];
  useEffect(() => {
    if (resultLayerControlRef.current) {
      L.DomEvent.disableClickPropagation(resultLayerControlRef.current);
      L.DomEvent.disableScrollPropagation(resultLayerControlRef.current);
    }
  }, []);
  const handleOpenCoordinateEntry = useCallback(() => {
    setCoordinateValues(['', '']);
    setCoordinateError(false);
    setCoordinateDialogOpen(true);
  }, []);
  const handleCoordinateSubmit = () => {
    const coordinates = coordinateValues.map(value => value.trim() === '' ? NaN : Number(value));
    const [longitude, latitude] = coordinates;
    if (!coordinates.every(Number.isFinite) || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
      setCoordinateError(true);
      return;
    }

    setCoordinateDialogOpen(false);
    const bounds = handleCandidateSelected(longitude, latitude);
    if (bounds) setCoordinateZoomBounds(bounds);
  };

  const replaceLocationAoi = useCallback((point: LocationPoint) => {
    reverseRequestRef.current?.abort();
    setGeocodingError(false);
    setLocationPoint(point);
    drawnItemsRef.current.clearLayers();
    const marker = createLocationMarker(point);
    drawnItemsRef.current.addLayer(marker);
    onLocationSelected(point.bbox);
    return marker;
  }, [onLocationSelected, setLocationPoint, setGeocodingError, reverseRequestRef]);

  const handleCandidateSelected = useCallback((longitude: number, latitude: number, appendToShapes = false) => {
    const bbox = createPointSearchBbox(longitude, latitude);
    const point = { longitude, latitude, bbox, address: t('addressLookupPending') };
    const combined = appendToShapes && drawnItemsRef.current.getLayers().some(layer =>
      !(layer instanceof L.Marker && layer.options.icon === locationIcon));
    let marker: L.Marker;
    if (combined) {
      marker = createLocationMarker(point);
      if (!drawnLocationActionsRef.current?.add(marker)) return null;
      reverseRequestRef.current?.abort();
      setGeocodingError(false);
    } else {
      marker = replaceLocationAoi(point);
    }
    pendingLocationRef.current = { marker, combined };
    const request = new AbortController();
    reverseRequestRef.current = request;
    void reverseGeocode(longitude, latitude, language, request.signal).then(address => {
      if (request.signal.aborted || (combined && !drawnItemsRef.current.hasLayer(marker))) return;
      if (combined) updateLocationMarker(marker, { ...point, address });
      else setLocationPoint(current => current === point ? { ...point, address } : current);
    }).catch((error: unknown) => {
      if (request.signal.aborted || (combined && !drawnItemsRef.current.hasLayer(marker))) return;
      console.error('Reverse geocoding failed', error);
      setGeocodingError(true);
      const failedPoint = { ...point, address: t('addressLookupUnavailable') };
      if (combined) {
        setFailedCombinedPoint(marker.toGeoJSON().geometry);
        updateLocationMarker(marker, failedPoint);
      }
      else setLocationPoint(current => current === point ? failedPoint : current);
    });
    return bbox;
  }, [replaceLocationAoi, reverseRequestRef, language, setLocationPoint, setGeocodingError, t]);

  const handleMapCandidateSelected = useCallback((longitude: number, latitude: number) =>
    handleCandidateSelected(longitude, latitude, true) !== null, [handleCandidateSelected]);

  const handleCancelSearchHere = useCallback(() => {
    reverseRequestRef.current?.abort();
    const pending = pendingLocationRef.current;
    pendingLocationRef.current = null;
    if (pending?.combined) {
      drawnLocationActionsRef.current?.remove(pending.marker);
      setGeocodingError(false);
      return;
    }
    setLocationPoint(null);
    setGeocodingError(false);
    drawnItemsRef.current?.clearLayers();
    setBbox(null);
  }, [setBbox, setLocationPoint, setGeocodingError, reverseRequestRef]);

  return (
    <>
    <FootprintStyles />
    <MapContainer
      center={[56.13, -106.34]}
      zoom={4}
      zoomControl={false}
      zoomSnap={baseMapLayer?.type === "wmts" ? 0 : 1}
      minZoom={0}
      maxZoom={18}
      maxBounds={baseMapLayer?.type === "wmts" ? ARCTIC_VIEW_BOUNDS : undefined}
      maxBoundsViscosity={baseMapLayer?.type === "wmts" ? 1 : 0}
      zoomAnimation={false}
      crs={baseMapLayer?.type === "wmts" ? ARCTIC_CRS : L.CRS.EPSG3857}
      className={showLocationSearchBar ? 'stac-location-search-map' : undefined}
      style={{ height: '100%', width: '100%', containerType: showLocationSearchBar ? 'inline-size' : undefined }}
      data-tour="map"
    >
      <ZoomControl position="bottomleft" />
      <MapSizeObserver compact={compactControls} />
      <ArcticViewConstraints />
      { baseMapLayer ? (
        baseMapLayer.type === "tile" ? (
          <TileLayer key={baseMapLayer.name + language} url={baseMapLayer.url} attribution={getBaseMapAttribution(baseMapLayer, language)} />
        ) : baseMapLayer.type === "vectortile" ? (
          <VectorTileLayer key={baseMapLayer.name + language} url={baseMapLayer.url} language={baseMapLayer.name === 'cbmt' ? language : undefined} attribution={getBaseMapAttribution(baseMapLayer, language)} />
        ) : baseMapLayer.type === "wmts" ? (
          <TileLayer key={baseMapLayer.name + language} url={baseMapLayer.url} attribution={getBaseMapAttribution(baseMapLayer, language)} maxNativeZoom={10} />
        ) : (
          <></> // Invalid layer type
        )
      ) : (
        <></> // No layer found
      )
      }
      <Pane name={AOI_LOCATION_PANE} pane="overlayPane" style={{ zIndex: 200 }}>
        <SearchControl onPointSelected={replaceLocationAoi} searchLabel={t(showLocationSearchBar ? 'addressOrPlacePlaceholder' : 'locationPlaceholder')} clearLabel={t('clear')} selectedProvider={locationSearchProvider} showBar={showLocationSearchBar}/>
        <DrawControl onOpenCoordinateEntry={handleOpenCoordinateEntry} coordinateEntryLabel={t('coordinateEntry')} drawnItemsRef={drawnItemsRef} drawnLocationActionsRef={drawnLocationActionsRef} aoiBbox={aoiBbox} aoiGeometry={aoiGeometry} onAoiImported={onAoiImported} setBbox={setBbox} locationPoint={locationPoint}/>
        <ClickToSearch onCancel={handleCancelSearchHere} onCandidateSelected={handleMapCandidateSelected} drawnItemsRef={drawnItemsRef} label={t('searchHere')} color={brandColor} textColor={theme.palette.primary.contrastText} />
      </Pane>
      {geocodingError && (locationPoint?.bbox.join(',') === aoiBbox
        || (failedCombinedPoint && aoiGeometry && getAoiParts(aoiGeometry).some(part =>
          part.type === 'Point' && part.coordinates[0] === failedCombinedPoint.coordinates[0]
            && part.coordinates[1] === failedCombinedPoint.coordinates[1])))
        && <Alert severity="error" onClose={() => setGeocodingError(false)} sx={{ position: 'absolute', bottom: 32, left: 48, right: 48, zIndex: 1000 }}>{t('reverseGeocodingError')}</Alert>}
      <MapZoomController basemap={baseMapLayer} bounds={zoomBounds} coordinateBounds={coordinateZoomBounds} focusCanada={focusCanada} previousRequestRef={previousViewRequestRef} />
      <FootprintDensityController items={searchResults} onDensityChange={handleDensityChange} />
      {mapCornerControls && <MapCornerControls>{mapCornerControls}</MapCornerControls>}
      {mapCenterControls && <MapCornerControls centered>{mapCenterControls}</MapCornerControls>}

      <div ref={resultLayerControlRef} className="stac-result-layer-control" hidden={searchResults.length === 0} style={{ position: 'absolute', right: 10 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={resultLayer}
          onChange={(_, next: ResultLayer | null) => {
            if (next) {
              userSelectedResultLayer.current = true;
              setResultLayer(next);
              onZoomToResults();
            }
          }}
          aria-label={t('resultMapLayer')}
          sx={{
            bgcolor: 'background.paper',
            boxShadow: 2,
            '& .MuiToggleButton-root': {
              minHeight: appDesign.controlSize, px: 1.25, py: 0.5,
              fontSize: appDesign.interfaceText, textTransform: 'none',
              '&:focus-visible, &.Mui-focusVisible': {
                outline: `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
                outlineOffset: '-3px', position: 'relative', zIndex: 1,
              },
            },
            '& .MuiToggleButton-root.Mui-selected': { color: 'primary.main', bgcolor: 'action.selected' },
          }}
        >
          <Tooltip title={t('zoomToResultExtents')}>
            <ToggleButton value="zoom" aria-label={t('zoomToResultExtents')} aria-pressed={undefined}
              onClick={event => { event.preventDefault(); onZoomToResults(); }}>
              <ZoomOutMapIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>
          <Tooltip describeChild title={t('resultPointsTooltip').replace('{count}', String(DENSE_FOOTPRINT_THRESHOLD))}>
            <ToggleButton value="points" aria-label={t('resultPoints')}>{t('resultPoints')}</ToggleButton>
          </Tooltip>
          <Tooltip describeChild title={t('resultFootprintsTooltip').replace('{count}', String(DENSE_FOOTPRINT_THRESHOLD))}>
            <ToggleButton value="footprints" aria-label={t('resultFootprints')}>{t('resultFootprints')}</ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>
      </div>

      <Dialog open={coordinateDialogOpen} onClose={() => setCoordinateDialogOpen(false)}>
        <DialogTitle>{t('coordinateEntry')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t('coordinateBuffer')}</DialogContentText>
          {coordinateError && <Alert severity="error" sx={{ mb: 2 }}>{t('invalidCoordinates')}</Alert>}
          {coordinateLabels.map((label, index) => (
            <TextField
              key={label}
              autoFocus={index === 0}
              margin="dense"
              label={label}
              type="number"
              slotProps={{ htmlInput: { step: 'any' } }}
              value={coordinateValues[index]}
              onChange={event => setCoordinateValues(values => values.map((value, valueIndex) => valueIndex === index ? event.target.value : value))}
              fullWidth
            />
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCoordinateDialogOpen(false)}>{t('cancel')}</Button>
          <Button onClick={handleCoordinateSubmit} variant="contained">{t('apply')}</Button>
        </DialogActions>
      </Dialog>

      <Pane name="stac-results" pane="overlayPane" style={{ zIndex: 300 }}>
      <ResultPaneInteractionController />
      {resultLayer === 'footprints' && searchResults.map((item, index) => {
        const isSelected = selectedFootprints.has(item.id);
        const isHovered = item.id === hoveredItem;
        const color = isSelected ? highlightColor : brandColor;
        const style: L.PathOptions = { className: 'stac-footprint', ...(isSelected
          ? { color, weight: isHovered ? 4 : 3, opacity: 0.9, fillColor: color, fillOpacity: isHovered ? 0.35 : 0.25 }
          : isHovered
            ? { color, weight: 2, opacity: 1, fillColor: color, fillOpacity: 0.25 }
            : { color, weight: 1, opacity: 0.3, fillColor: color, fillOpacity: 0.08 }) };
        const delay = Math.min(index * FOOTPRINT_STAGGER_MS, FOOTPRINT_STAGGER_MAX_MS);
        return (
          <GeoJSON
            key={`footprint-${item.id}-${index}`}
            data={item}
            style={style}
            onEachFeature={(_, layer) => {
              layer.on('add', () => {
                const el = (layer as L.Path).getElement() as SVGElement | undefined;
                if (el) el.style.animationDelay = `${delay}ms`;
              });
            }}
            eventHandlers={{
              click: (e) => { L.DomEvent.stopPropagation(e); onFeatureClick?.(item.id); },
              mouseover: () => onHoverItem?.(item.id),
              mouseout: () => onHoverItem?.(null),
            }}
          />
        );
      })}

      {resultLayer === 'points' && searchResults.map((item, index) => {
        const position = getRepresentativePosition(item);
        if (!position) return null;
        const isSelected = selectedFootprints.has(item.id);
        const isHovered = item.id === hoveredItem;
        const color = isSelected ? highlightColor : brandColor;
        return (
          <CircleMarker
            key={`point-${item.id}-${index}`}
            center={position}
            radius={isSelected || isHovered ? 7 : 5}
            pathOptions={{
              color,
              weight: isSelected || isHovered ? 2 : 1,
              opacity: 1,
              fillColor: color,
              fillOpacity: isSelected || isHovered ? 1 : 0.75,
            }}
            eventHandlers={{
              click: (event) => { L.DomEvent.stopPropagation(event); onFeatureClick?.(item.id); },
              mouseover: () => onHoverItem?.(item.id),
              mouseout: () => onHoverItem?.(null),
            }}
          />
        );
      })}
      </Pane>

      {focusedItem && (() => {
        const item = searchResults.find(result => result.id === focusedItem);
        if (!item?.geometry) return null;
        if (allowThumbnailRotation && activeThumbnails[item.id] && getLatLonCoordsFromGeometry(item.geometry).length >= 4) return null;
        const position = getRepresentativePosition(item);
        if (!position) return null;
        const coords = activeThumbnails[item.id] ? getLatLonCoordsFromGeometry(item.geometry) : [];
        const thumbnailCorners: [LatLng, LatLng, LatLng] | undefined = coords.length >= 4
          ? [new LatLng(coords[0][0], coords[0][1]), new LatLng(coords[1][0], coords[1][1]), new LatLng(coords[3][0], coords[3][1])]
          : undefined;

        return <MapActionChip key={`focused-item-${item.id}`} id={item.id}
          position={position} thumbnailCorners={thumbnailCorners} onTargetChange={onMapActionTargetChange} />;
      })()}

      {Object.entries(activeThumbnails).map(([id, url]) => {
        const item = searchResults.find(s => s.id === id);
        if (!item || !item.geometry) return null;

        const coords = getLatLonCoordsFromGeometry(item.geometry);
        
        if (coords.length >= 4) {
          const topLeft = new LatLng(coords[0][0], coords[0][1]);
          const bottomLeft = new LatLng(coords[1][0], coords[1][1]);
          const topRight = new LatLng(coords[3][0], coords[3][1]);
          if (allowThumbnailRotation) {
            const position = getRepresentativePosition(item);
            if (!position) return null;
            const orderKey = item.properties?.order_key;
            const itemLabel = orderKey === null || orderKey === undefined ? id : String(orderKey);
            return <ThumbnailOverlay key={id} id={id} itemLabel={itemLabel} position={position} url={url} topLeft={topLeft} bottomLeft={bottomLeft}
              topRight={topRight} rotations={thumbnailRotations} options={thumbnailOverlayOptions}
              focused={id === focusedItem} onMapActionTargetChange={onMapActionTargetChange} />;
          }
          return (
            <RotatedImageOverlay
              key={id}
              imgSrc={url}
              bottomleft={bottomLeft}
              topleft={topLeft}
              topright={topRight}
              options={thumbnailOverlayOptions}
            />
          );
        }
      })}
    </MapContainer>
    </>
  );
}