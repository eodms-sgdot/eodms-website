import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useContext, type MouseEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  Box,
  Typography,
  IconButton,
  Card,
  CardMedia,
  CardActionArea,
  CardContent,
  CardActions,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  ButtonGroup,
  Badge,
  FormControlLabel,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableSortLabel,
  Pagination,
  PaginationItem,
  Menu,
  MenuItem,
  ListItemText,
  ToggleButton,
  ToggleButtonGroup,
  Skeleton,
  Checkbox,
  Tooltip,
  Link,
  LinearProgress,
  CircularProgress,
  TextField,
  Snackbar,
  Alert,
} from "@mui/material";
import type { TooltipProps } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { keyframes } from "@emotion/react";
import CloseIcon from "@mui/icons-material/Close";
import type { STACCollection, STACItem } from "../types";
import { isProcessingItem } from "../utils/ProcessingCollection";
import { AppContext } from "../AppContext";
import PanelHeader, { DialogPanelHeader } from "./PanelHeader";
import { appDesign, getHighlightColor } from "../theme";
import DownloadIcon from "@mui/icons-material/Download";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import LuggageIcon from "@mui/icons-material/Luggage";
import AddCardSharpIcon from "@mui/icons-material/AddCardSharp";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import DownloadingSharpIcon from "@mui/icons-material/DownloadingSharp";
import DownloadDoneIcon from "@mui/icons-material/DownloadDone";
import ReplayIcon from "@mui/icons-material/Replay";
import ViewAgendaIcon from "@mui/icons-material/ViewAgenda";
import TableRowsIcon from "@mui/icons-material/TableRows";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import ImageIcon from "@mui/icons-material/Image";
import ViewColumnIcon from "@mui/icons-material/ViewColumn";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import HideImageIcon from "@mui/icons-material/HideImage";
import ScienceIcon from "@mui/icons-material/Science";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CopyErrorDetailsButton from "./CopyErrorDetailsButton";
import AssetDownloadButton, { type DownloadableAsset } from "./AssetDownloadButton";
import { mapTooltipSlotProps } from "../utils/MapTooltip";
import { getNaplOrderOptions, NaplHttpError, normalizeNaplSelection, submitNaplOrder, type NaplOrderOptions, type NaplOrderSelection } from "../services/NaplOrderService";
import type { ExplorerExperience } from "../experiences";
import NaplContactInfo from "./NaplContactInfo";
import { getNaplCartCounts, getNaplCartItemLabel, getNaplItemLabel, loadNaplCart, saveNaplCart, type NaplCartEntry } from "../utils/NaplCart";
import { getEodmsCollectionNameOverride } from "../utils/CollectionDisplayName";
import { getNaplMetadataLabel } from "../utils/QueryableFilterUtils";
import { getThumbnailUrl } from "../utils/ItemLink";
import { NAPL_PRICE_LIST_URL } from "../config/support.config";

const ASSET_ROLE_ORDER = ["data", "metadata", "license"];

const resultActivationHandlers = (item: STACItem, onZoom: (item: STACItem) => void) => ({
  tabIndex: 0,
  onClick: (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element
      && event.target.closest('button, a, input, select, textarea, label, [role="button"], [role="checkbox"], [role="menuitem"]')) return;
    onZoom(item);
  },
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onZoom(item);
  },
});

/** Publicly downloadable files on items that have no orderable product (e.g. CEOS-ARD), data files first. */
const getDirectAssets = (item: STACItem): DownloadableAsset[] =>
  Object.entries(item.assets)
    .filter(([, a]) => /^https?:\/\//.test(a.href) && !a["auth:refs"]?.length
      && a.roles?.some(r => ASSET_ROLE_ORDER.includes(r)))
    .map(([key, a]) => ({
      key,
      title: a.title || key,
      href: a.href,
      rank: ASSET_ROLE_ORDER.findIndex(r => a.roles?.includes(r)),
    }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ key, title, href }) => ({ key, title, href }));

function NaplCartThumbnail({ url, unavailable }: { url?: string; unavailable: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return url && failedUrl !== url ? (
    <Box component="img" src={url} alt="" loading="lazy"
      onError={() => setFailedUrl(url)}
      sx={{ display: "block", maxWidth: { xs: 90, sm: 160 }, width: "auto", height: 120, objectFit: "contain", flexShrink: 0 }} />
  ) : (
    <Typography variant="caption" color="text.secondary" component="p" sx={{ maxWidth: { xs: 90, sm: 160 }, flexShrink: 0 }}>
      {unavailable}
    </Typography>
  );
}

function NaplCartComment({ initialValue, maxLength, label, placeholder, disabled, onChange, onBlur }: {
  initialValue: string;
  maxLength: number;
  label: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <TextField
      fullWidth multiline rows={2} size="small"
      label={label} placeholder={placeholder} value={value}
      onChange={event => {
        const nextValue = event.target.value.substring(0, maxLength);
        setValue(nextValue);
        onChange(nextValue);
      }}
      onBlur={onBlur}
      disabled={disabled}
      helperText={`${value.length}/${maxLength}`}
    />
  );
}

const readyPulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(46, 125, 50, 0.6); }
  100% { box-shadow: 0 0 0 10px rgba(46, 125, 50, 0); }
`;

/**
 * The order service reports no percentage, so progress is staged by status and
 * eases toward the end of each stage the longer the order takes.
 */
const estimateOrderProgress = (status: string, orderDate: string | undefined, now: number) => {
  const elapsed = orderDate ? Math.max(0, now - Date.parse(orderDate)) : 0;
  const ease = (from: number, to: number) => from + (to - from) * (1 - Math.exp(-elapsed / 90_000));
  return status === "Processing" ? ease(40, 92) : ease(12, 38);
};

const inButtonProgressSx = { overflow: "hidden" };

/** A thin bar along the bottom edge of a button; indeterminate when no value is given. */
const ButtonProgress = ({ value, color }: { value?: number; color: "primary" | "warning" | "success" | "error" }) => (
  <LinearProgress
    aria-hidden
    color={color}
    variant={value === undefined ? "indeterminate" : "determinate"}
    value={value}
    sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3 }}
  />
);

type ResultsView = "cards" | "table";
type SortKey = string | null;

const VIEW_STORAGE_KEY = "eodms.resultsView";
const COLUMNS_STORAGE_KEY = "eodms.resultsColumns";

/** The one nominated acquisition date column; always shown first and not user-removable. */
const DATE_KEY = "datetime";

/** Property columns offered first when the user has no saved choice. */
const PREFERRED_COLUMNS = [
  "roll_number", "photo_number", "start_datetime", "beam_mode", "channel", "acquisition_orbit", "total_frames",
  "platform", "sar:product_type", "product_type", "sar:instrument_mode",
  "instrument_mode", "sat:orbit_state", "gsd",
];

const isTemporalKey = (key: string) => /datetime$|^created$|^updated$/.test(key);

const columnLabel = (key: string, isFrench = false) => {
  // Use centralized NAPL metadata field mapping
  return getNaplMetadataLabel(key, isFrench ? "fr" : "en");
};

const getMetadataLabel = (key: string, isFrench = false) => {
  // Use centralized NAPL metadata field mapping
  return getNaplMetadataLabel(key, isFrench ? "fr" : "en");
};

const formatCell = (key: string, value: unknown, dateOnly = false) => {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(entry => typeof entry === "object" ? JSON.stringify(entry) : String(entry)).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return isTemporalKey(key) ? text.slice(0, dateOnly ? 10 : 16).replace("T", " ") : text;
};

const loadColumnPrefs = (): string[] | null => {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY) ?? "null");
    return Array.isArray(parsed) ? parsed.filter(k => typeof k === "string") : null;
  } catch {
    return null;
  }
};

const formatElapsed = (ms: number) => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
};

/**
 * Properties for the ResultsPanel component.
 */
interface ResultsPanelProps {
  /** Array of STAC features to display as cards */
  results: STACItem[];
  loadedResults: STACItem[];
  collections: STACCollection[];
  /** Whether the results drawer is open */
  open: boolean;
  compactMobileDrawer?: boolean;
  /** Callback fired to close the results drawer */
  onClose: () => void;
  /** Callback fired to zoom the map to a specific item's bounds */
  onZoom: (item: STACItem) => void;
  onProcessCart: () => void;
  /** Boolean indicating if a network request is currently active */
  isSearching: boolean;
  /** Dictionary tracking which STAC Items are checked for footprint highlighting */
  selectedFootprints: ReadonlySet<string>;
  /** Callback fired when a user checks/unchecks an item's footprint box */
  onToggleFootprint: (item: STACItem) => void;
  /** Callback to select or deselect all items on the current page */
  onSetPageSelection: (items: STACItem[], selected: boolean) => void;
  /** Callback fired to empty the cart (uncheck every item) */
  onClearCart: () => void;
  /** The ID of the item currently clicked/focused on the map */
  focusedItem: string | null;
  /** The ID of the item currently hovered on the map or in this list */
  hoveredItem: string | null;
  /** Callback fired when the pointer enters or leaves a result card */
  onHoverItem: (id: string | null) => void;
  mapActionTarget?: { id: string; element: HTMLElement } | null;
  /** Dictionary tracking which STAC Items have their map thumbnails active */
  activeThumbnails: Record<string, string>;
  /** Callback fired when a user toggles the image overlay button */
  onToggleThumbnail: (id: string, url: string | undefined) => void;
  /** Callback to remove thumbnail overlays for the current page */
  onRemovePageThumbnails: (items: STACItem[]) => void;
  /** Callback fired to clear all results */
  onClear: () => void;

  /** Boolean indicating more results are available */
  hasNext: boolean;
  /** Boolean indicating previous results are available */
  hasPrevious: boolean;
  /** Number indicating the current result page */
  currentPage: number;
  /** Number indicating the total number of result pages so far */
  totalDiscoveredPages: number;
  /** Callback when the next button is selected */
  onNextPage: () => void;
  /** Callback when the previous button is selected */
  onPreviousPage: () => void;
  /** Callback when a particular page number button is selected */
  onGoToPage: (page: number) => void;
  /** Number indicating the total number of results found */
  numberMatched: number | null;
  /** The current active STAC Catalog URL target */
  stacUrl: string;
  experienceId: ExplorerExperience["id"];
  /** The user id or user name for the current user logged.  */
  userId: string | null;
  /** The token returned from authentication service */
  authToken: string | null;
}

/**
 * Sidebar component that displays a list of STAC Item results returned from a search.
 * Renders individual cards allowing users to view metadata, toggle map footprints, 
 * and render satellite thumbnails.
 * * @param {ResultsPanelProps} props - The properties controlling the list view.
 * @returns {JSX.Element} The rendered Results Panel drawer content.
 */
export default function ResultsPanel({
  results,
  loadedResults,
  collections,
  open,
  compactMobileDrawer = false,
  onClose,
  onZoom,
  onProcessCart,
  isSearching,
  selectedFootprints,
  onToggleFootprint,
  onSetPageSelection,
  onClearCart,
  focusedItem,
  hoveredItem,
  onHoverItem,
  mapActionTarget,
  activeThumbnails,
  onToggleThumbnail,
  onRemovePageThumbnails,
  onClear,
  hasNext,
  hasPrevious,
  currentPage,
  totalDiscoveredPages,
  onNextPage,
  onPreviousPage,
  onGoToPage,
  numberMatched,
  userId,
  experienceId,
}: ResultsPanelProps) {
  const [activeMetadata, setActiveMetadata] = useState<STACItem | null>(null);
  const [sourceCopyNotice, setSourceCopyNotice] = useState<"success" | "error" | null>(null);
  const [view, setView] = useState<ResultsView>(() =>
    localStorage.getItem(VIEW_STORAGE_KEY) === "table" ? "table" : "cards");
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: null, dir: "asc" });
  const [columnPrefs, setColumnPrefs] = useState<string[] | null>(loadColumnPrefs);
  const [columnMenuEl, setColumnMenuEl] = useState<HTMLElement | null>(null);
  const [exportError, setExportError] = useState(false);
  const [exportMenuEl, setExportMenuEl] = useState<HTMLElement | null>(null);
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  const selectedPageItemCount = results.filter(item => selectedFootprints.has(item.id)).length;
  const allPageItemsSelected = results.length > 0 && selectedPageItemCount === results.length;
  const hasPageThumbnails = results.some(item => Boolean(activeThumbnails[item.id]));
  const { t, orders, isOrderingSupported, triggerNewOrder, expireOrder, stacEndpoint, authToken, getValidAuthToken, language } = useContext(AppContext)!;

  const setSelectionHeader = useCallback((cell: HTMLTableCellElement | null) => {
    if (!cell) return;
    const table = cell.closest("table");
    if (!table) return;
    const updateWidth = () => table.style.setProperty("--selection-column-width", `${cell.getBoundingClientRect().width}px`);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(cell);
    return () => observer.disconnect();
  }, []);

  
  // Tracks multiple item IDs currently ordered. 
  const [itemsLoading, setItemsLoading] = useState<Record<string, boolean>>({});
  // Order IDs downloaded during this session.
  const [downloadedOrders, setDownloadedOrders] = useState<Set<string>>(() => new Set());
  // Orders that became ready while this panel was mounted; each pulses once.
  const [justReady, setJustReady] = useState<Set<string>>(() => new Set());
  const [prevOrders, setPrevOrders] = useState(orders);
  if (orders !== prevOrders) {
    const wasPreparing = new Set(prevOrders.filter(o => o.status === "Pending" || o.status === "Processing").map(o => o.orderId));
    const ready = orders.filter(o => o.status === "Available" && wasPreparing.has(o.orderId)).map(o => o.orderId);
    setPrevOrders(orders);
    if (ready.length > 0) setJustReady(prev => new Set([...prev, ...ready]));
  }

  const hasPreparingOrders = orders.some(o => o.status === "Pending" || o.status === "Processing");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!hasPreparingOrders) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasPreparingOrders]);

  /**
   * Creates an order request using the itemUuid, order key and collection. 
   * 
   * @param itemUuid 
   * @param orderKey 
   * @param collection 
   */
  const handleCreateOrder = async (itemUuid: string, orderKey: string, collection: string) => {
    try {
      setItemsLoading(prev => ({ ...prev, [itemUuid]: true }));
      await triggerNewOrder([itemUuid], [orderKey], collection);
    } catch (e) {
      console.error("Order submission error:", e);
      alert(t("errorOrderSubmitFailed"));
    } finally {
      setItemsLoading(prev => ({ ...prev, [itemUuid]: false }));
    }
  };

  // The cart is the set of checked results; it empties whenever the results change.
  const cartItems = useMemo(() => results.filter(i => selectedFootprints.has(i.id)), [results, selectedFootprints]);
  const [cartBusy, setCartBusy] = useState(false);
  const isNaplExperience = experienceId === "napl";
  const collectionOverrides = useMemo(() => new Map(
    collections.map(collection => [collection.id, getEodmsCollectionNameOverride(collection)]),
  ), [collections]);
  const collectionDisplayName = (id: string) => isNaplExperience ? id
    : collectionOverrides.get(id) ?? getEodmsCollectionNameOverride({ id }) ?? id;
  const [naplOptions, setNaplOptions] = useState<NaplOrderOptions | null>(null);
  const [naplCartItems, setNaplCartItemsState] = useState<NaplCartEntry[]>(loadNaplCart);
  const naplCartItemsRef = useRef(naplCartItems);
  const [naplStorageError, setNaplStorageError] = useState(false);
  const [naplDialogOpen, setNaplDialogOpen] = useState(false);
  const [naplOptionsLoading, setNaplOptionsLoading] = useState(false);
  const [naplSubmitting, setNaplSubmitting] = useState(false);
  const [naplRushOrder, setNaplRushOrder] = useState(false);
  const [naplError, setNaplErrorState] = useState<{ message: string; details?: string } | null>(null);
  const setNaplError = (message: string | null, details?: string) => {
    setNaplErrorState(message === null ? null : { message, details });
  };
  const reportNaplError = (error: unknown, fallback: string) => {
    if (error instanceof NaplHttpError) setNaplError(error.message, error.details);
    else setNaplError(error instanceof Error ? error.message : fallback);
  };
  const naplItemOptions = Object.fromEntries(naplCartItems.map(entry => [entry.id, entry.options]));
  const naplMediaLabels: Record<string, string> = {
    PaperPrint: t("naplPaperPrint"),
    Mosaic: t("naplMosaic"),
    ContactTransparency: t("naplContactTransparency"),
    Uncorrected: t("naplUncorrected"),
    TransparencyEnlargement: t("naplTransparencyEnlargement"),
  };
  const naplCartPhotoCounts = new Map<string, number>();
  const naplCartCounts = getNaplCartCounts(naplCartItems);
  for (const entry of naplCartItems) {
    const count = (naplCartPhotoCounts.get(entry.itemId) ?? 0) + entry.quantity;
    naplCartPhotoCounts.set(entry.itemId, count);
  }
  const renderNaplCartCount = (itemId: string) => (
    <Badge badgeContent={naplCartPhotoCounts.get(itemId) ?? 0} color="secondary" max={100}
      aria-label={t("naplCartCount").replace("{count}", String(naplCartPhotoCounts.get(itemId) ?? 0))}>
      <AddCardSharpIcon fontSize="small" />
    </Badge>
  );
  const [naplConfirmation, setNaplConfirmation] = useState<{
    orderId?: string;
    rushOrder: boolean;
    items: { id: string; label: string; options: NaplOrderSelection }[];
  } | null>(null);
  const [naplNotice, setNaplNotice] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);
  const persistNaplCart = (entries: NaplCartEntry[]) => {
    try {
      saveNaplCart(entries);
      setNaplStorageError(false);
    } catch {
      setNaplStorageError(true);
    }
  };
  const setNaplCartItems = (update: NaplCartEntry[] | ((previous: NaplCartEntry[]) => NaplCartEntry[])) => {
    const entries = typeof update === "function" ? update(naplCartItemsRef.current) : update;
    naplCartItemsRef.current = entries;
    persistNaplCart(entries);
    setNaplCartItemsState(entries);
  };
  const naplSessionUser = userId && authToken ? userId : null;
  const naplSession = useRef({ user: naplSessionUser, version: 0 });
  const resetNaplSession = useEffectEvent(() => {
    setNaplCartItems([]);
    setNaplDialogOpen(false);
    setNaplConfirmation(null);
    setNaplRushOrder(false);
    setNaplNotice(null);
    setNaplError(null);
    setCartError(null);
    setNaplOptionsLoading(false);
    setNaplSubmitting(false);
    onClearCart();
  });
  useLayoutEffect(() => {
    const previous = naplSession.current;
    naplSession.current = { user: naplSessionUser, version: previous.version + 1 };
    if (isNaplExperience && (!naplSessionUser || (previous.user && previous.user !== naplSessionUser))) {
      resetNaplSession();
    }
    return () => { naplSession.current.version += 1; };
  }, [isNaplExperience, naplSessionUser]);

  const needsLogin = (item: STACItem) => !!item.assets.product && !(item.assets.product.href && !item.assets.product["auth:refs"]);
  const cartLoginBlocked = isNaplExperience
    ? (!userId || !authToken) && cartItems.some(item => !item.assets.product || needsLogin(item))
    : !userId && cartItems.some(needsLogin);

  const createNaplCartEntry = (item: STACItem): NaplCartEntry => {
    const date = item.properties.start_datetime || item.properties.datetime;
    return {
      id: crypto.randomUUID(),
      itemId: item.id,
      quantity: 1,
      label: getNaplCartItemLabel(item),
      startDateTime: typeof date === "string" ? date : undefined,
      thumbnailUrl: buildThumbUrl(item),
      options: naplOptions
        ? normalizeNaplSelection({ media_type: naplOptions.media_types[0] ?? "" }, naplOptions)
        : { media_type: "" },
    };
  };

  const addSelectedItemsToNaplCart = (items: STACItem[]) => {
    const existingIds = new Set(naplCartItemsRef.current.map(entry => entry.itemId));
    const additions = items.filter(item => {
      if (item.assets.product || existingIds.has(item.id)) return false;
      existingIds.add(item.id);
      return true;
    });
    if (naplCartItemsRef.current.length + additions.length > 100) {
      setCartError(t("naplOrderLimit"));
      return false;
    }
    if (additions.length > 0) {
      setNaplCartItems(previous => {
        const previousIds = new Set(previous.map(entry => entry.itemId));
        return [
          ...previous,
          ...additions.filter(item => !previousIds.has(item.id)).map(createNaplCartEntry),
        ];
      });
    }
    return true;
  };

  const handleCartToggle = (item: STACItem) => {
    if (isNaplExperience && !selectedFootprints.has(item.id) && cartItems.length > 0
      && !!cartItems[0].assets.product !== !!item.assets.product) {
      setCartError(t("naplCartMixBlocked"));
      return;
    }
    if (isNaplExperience && !selectedFootprints.has(item.id) && !item.assets.product
      && userId && authToken && !addSelectedItemsToNaplCart([item])) return;
    setCartError(null);
    if (isNaplExperience && !selectedFootprints.has(item.id) && !item.assets.product && (!userId || !authToken)) {
      setCartError(t("loginToOrder"));
    }
    onToggleFootprint(item);
  };

  const handlePageSelection = (items: STACItem[], selected: boolean) => {
    if (!isNaplExperience || !selected) {
      onSetPageSelection(items, selected);
      return;
    }

    const newItems = items.filter(item => !selectedFootprints.has(item.id));
    const selectedType = cartItems[0] ? !!cartItems[0].assets.product : undefined;
    const pageType = newItems[0] ? !!newItems[0].assets.product : undefined;
    if ((selectedType !== undefined && newItems.some(item => !!item.assets.product !== selectedType))
      || (pageType !== undefined && newItems.some(item => !!item.assets.product !== pageType))) {
      setCartError(t("naplCartMixBlocked"));
      return;
    }
    if (userId && authToken && !addSelectedItemsToNaplCart(newItems)) return;
    if (!userId || !authToken) {
      setCartError(t("loginToOrder"));
    } else {
      setCartError(null);
    }
    onSetPageSelection(items, selected);
  };

  const openNaplOrder = async (items: STACItem[]) => {
    if (naplSubmitting || naplOptionsLoading) return;
    const sessionVersion = naplSession.current.version;
    if (naplCartItems.length + items.length > 100) {
      setNaplError(t("naplOrderLimit"));
      setNaplDialogOpen(true);
      return;
    }
    setNaplDialogOpen(true);
    setNaplError(null);

    setNaplOptionsLoading(true);
    try {
      const options = await getNaplOrderOptions();
      if (sessionVersion !== naplSession.current.version) return;
      setNaplOptions(options);
      if (!options.rush_order.includes(true)) setNaplRushOrder(false);
      const firstItemOptions = naplCartItems.length > 0 && naplItemOptions[naplCartItems[0].id]
        ? naplItemOptions[naplCartItems[0].id]
        : { media_type: options.media_types[0] ?? "" };
      const entries = items.map(item => {
        const templateOptions = { ...firstItemOptions };
        const newItemDate = (item.properties?.start_datetime || item.properties?.datetime) as string | undefined;
        const isNew1943Photo = newItemDate && new Date(newItemDate) <= new Date("1943-06-30T23:59:59Z");
        if (isNew1943Photo && templateOptions.image_resolution === 2032) {
          templateOptions.image_resolution = 1200;
        }
        return {
          id: crypto.randomUUID(),
          itemId: item.id,
          quantity: 1,
          label: getNaplCartItemLabel(item),
          startDateTime: newItemDate,
          thumbnailUrl: buildThumbUrl(item),
          options: normalizeNaplSelection(templateOptions, options),
        };
      });
      const availableItems = new Map([...loadedResults, ...results].map(item => [item.id, item]));
      setNaplCartItems(previous => [
        ...previous.map(entry => {
          const item = availableItems.get(entry.itemId);
          return {
            ...entry,
            label: item ? getNaplCartItemLabel(item) : entry.label,
            options: normalizeNaplSelection(entry.options, options),
          };
        }),
        ...entries,
      ]);
    } catch (error) {
      if (sessionVersion === naplSession.current.version) reportNaplError(error, t("naplOptionsUnavailable"));
    } finally {
      if (sessionVersion === naplSession.current.version) setNaplOptionsLoading(false);
    }
  };

  const is1943OrEarlierPhoto = (cartEntry: NaplCartEntry): boolean => {
    const dateStr = cartEntry.startDateTime;
    if (!dateStr) return false;
    try {
      const date = new Date(dateStr);
      return date <= new Date("1943-06-30T23:59:59Z");
    } catch {
      return false;
    }
  };

  const naplSelectionValid = naplCartItems.length > 0 && naplCartItems.length <= 100
    && naplCartItems.every(item => {
      const options = naplItemOptions[item.id];
      const rule = naplOptions?.media_type_options[options.media_type];
      const is1943Photo = is1943OrEarlierPhoto(item);
      return options && naplOptions?.media_types.includes(options.media_type)
        && rule
        && (rule.formats.length ? rule.formats.includes(options.formats ?? "") : options.formats === undefined)
        && ((rule.image_resolutions?.length ?? 0) ? rule.image_resolutions!.includes(options.image_resolution ?? 0) : options.image_resolution === undefined)
        && (options.flight_line_index_map === undefined
          || typeof options.flight_line_index_map === 'boolean')
        && !(is1943Photo && options.image_resolution === 2032);
    });

  const updateNaplItemOptions = (id: string, patch: Partial<NaplOrderSelection>) => {
    if (!naplOptions) return;
    setNaplCartItems(previous => previous.map(entry => entry.id === id
      ? { ...entry, options: normalizeNaplSelection({ ...entry.options, ...patch }, naplOptions) } : entry));
  };

  const handleNaplSubmit = async () => {
    if (!naplSelectionValid || !authToken || naplSubmitting) return;
    const sessionVersion = naplSession.current.version;
    const items = naplCartItemsRef.current;
    setNaplSubmitting(true);
    setNaplError(null);
    try {
      const token = await getValidAuthToken();
      if (sessionVersion !== naplSession.current.version) return;
      const supportsRushOrder = naplOptions?.rush_order.includes(true) ?? false;
      const orderItems = items.map(item => ({
        unique_identifier: item.itemId,
        options: {
          ...item.options,
          ...(supportsRushOrder ? { rush_order: naplRushOrder } : {}),
        },
      }));
      const response = await submitNaplOrder(orderItems, token);
      if (sessionVersion !== naplSession.current.version) return;
      const displayOrderId = response.order_number ?? response.order_id;
      const orderId = displayOrderId !== undefined ? ` (${displayOrderId})` : "";
      setNaplConfirmation({
        orderId: displayOrderId !== undefined ? String(displayOrderId) : undefined,
        rushOrder: supportsRushOrder && naplRushOrder,
        items: orderItems.map((item, index) => ({
          id: items[index].id,
          label: items[index].label,
          options: item.options,
        })),
      });
      setNaplNotice(`${t("naplOrderSubmitted")}${orderId}`);
      setNaplDialogOpen(false);
      setNaplRushOrder(false);
      setNaplCartItems([]);
      if (items.some(item => selectedFootprints.has(item.itemId))) onClearCart();
    } catch (error) {
      if (sessionVersion === naplSession.current.version) reportNaplError(error, t("errorOrderSubmitFailed"));
    } finally {
      if (sessionVersion === naplSession.current.version) setNaplSubmitting(false);
    }
  };

  /** Applies each item's Prepare download rules: open a ready download, or submit one DDS order per item. */
  const handleCartDownload = async () => {
    if (isNaplExperience && !cartItems[0]?.assets.product) {
      await openNaplOrder([]);
      return;
    }

    let handled = 0;
    const toOrder: STACItem[] = [];
    setCartBusy(true);
    try {
      for (const item of cartItems) {
        if (!isOrderingSupported || !item.assets.product) continue;
        if (!needsLogin(item)) {
          window.open(item.assets.product.href, "_blank", "noopener,noreferrer");
          handled++;
          continue;
        }
        if (!userId) continue;
        const order = orders.find(o => o?.itemIds?.includes(item.id));
        if (order?.status === "Available") {
          await handleOrderLink(order.orderId, order.downloadUrl ?? null);
          handled++;
        } else if (!order || order.status === "Failed") {
          toOrder.push(item);
        }
      }

      handled += toOrder.length;
      // Flag every result as requesting at once, then let the per-item handler clear each as it finishes.
      setItemsLoading(prev => ({ ...prev, ...Object.fromEntries(toOrder.map(i => [i.id, true])) }));
      await Promise.all(toOrder.map(item =>
        handleCreateOrder(item.id, item.properties?.order_key ? String(item.properties.order_key) : "", item.collection)));

      if (handled === 0) alert(t("cartNothingToDownload"));
      else onClearCart();
    } finally {
      setCartBusy(false);
    }
  };

  /**
   * Determine if order link is still valid.
   * 
   * @param orderId the orderId associated with the link
   * @param downloadUrl the download url associated with the order.
   */
  const handleOrderLink = async (orderId: string, downloadUrl: string|null) => {
    
    if(downloadUrl) {
      const url = new URL(downloadUrl);
      const expiresStr = url.searchParams.get("Expires")
      if(expiresStr) {
        const expiryDate = new Date(parseInt(expiresStr) * 1000);
        if(new Date() < expiryDate) {
          window.open(downloadUrl, '_blank')?.focus();
          setDownloadedOrders(prev => new Set(prev).add(orderId));
          return;
        }
      }
    }

    expireOrder(orderId);

  };

  /**
   * Extract filesize from url and convert it to the best 4 digit fit unit.
   * 
   * @param downloadUrl the download url associated with the order.
   * @returns filesize string or empty string if not found/invalid.
   */
  const getFilesizeFromUrl = (downloadUrl: string|null) => {

    if(downloadUrl) {
      const url = new URL(downloadUrl);
      const sizeStr = url.searchParams.get('size');
      if(sizeStr) {
        try{
          const sizeValue = parseInt(sizeStr);
          
          // A zero or unparsable size means the size is unknown, so show nothing.
          if (!sizeValue || sizeValue < 0) return '';
    
          const units = [t('bAbbr'), t('kbAbbr'), t('mbAbbr'), t('gbAbbr'), t('tbAbbr'), t('pbAbbr')];
          const i = Math.min(
            Math.floor(Math.log(sizeValue) / Math.log(1024)),
            units.length - 1
          );
          
          const value = sizeValue / Math.pow(1024, i);
          
          const formatted = value >= 100 
            ? value.toFixed(0) 
            : value >= 10 
            ? value.toFixed(1) 
            : value.toFixed(2);
            
          return ` ${parseFloat(formatted)} ${units[i]}`;
              
        } catch {
          // size invalid
        }
      }
    }

    return '';

  };

  // Keep the focused result visible without scrolling a closed drawer into view.
  useEffect(() => {
    if (open && focusedItem) {
      const element = document.getElementById(`result-card-${focusedItem}`)
        ?? document.getElementById(`result-row-${focusedItem}`);
      if (element)
        element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedItem, view, open, tableDialogOpen]);

  const changeView = (next: ResultsView | null) => {
    if (!next) return;
    setView(next);
    localStorage.setItem(VIEW_STORAGE_KEY, next);
  };

  const toggleSort = (key: SortKey) =>
    setSort(prev => ({ key, dir: prev.key === key && prev.dir === "asc" ? "desc" : "asc" }));

  const sortedRows = useMemo(() => {
    const rows = results.map(item => ({
      item,
      label: getNaplItemLabel(item),
    }));
    const sortKey = sort.key;
    if (sortKey === null) return rows;

    const factor = sort.dir === "asc" ? 1 : -1;
    return rows.sort((a, b) => {
      if (sortKey === "id") return a.label.localeCompare(b.label, undefined, { numeric: true }) * factor;
      const va: unknown = a.item.properties?.[sortKey];
      const vb: unknown = b.item.properties?.[sortKey];
      const missingA = va === null || va === undefined || va === "";
      const missingB = vb === null || vb === undefined || vb === "";
      // Items without a value always sort last.
      if (missingA !== missingB) return missingA ? 1 : -1;
      if (missingA) return 0;
      const cmp = typeof va === "number" && typeof vb === "number"
        ? va - vb
        : formatCell(sortKey, va).localeCompare(formatCell(sortKey, vb), undefined, { numeric: true });
      return cmp * factor;
    });
  }, [results, sort]);

  // Property columns offered by the current results, so any mission's fields are available.
  const candidateKeys = useMemo(() => {
    const found = new Set<string>();
    for (const item of results) {
      // Check item.properties first
      for (const key of Object.keys(item.properties ?? {})) {
        if (key !== DATE_KEY && key !== "schemas" && key !== "auth:schemes") found.add(key);
      }
      // Also check top-level item fields (excluding standard STAC fields and metadata)
      for (const key of Object.keys(item)) {
        if (!["id", "type", "collection", "geometry", "bbox", "properties", "assets", "links", "schemas", "stac_version", "stac_extensions"].includes(key)) {
          found.add(key);
        }
      }
    }
    const preferred = PREFERRED_COLUMNS.filter(k => found.has(k));
    return [...preferred, ...[...found].filter(k => !preferred.includes(k)).sort()];
  }, [results]);

  const visibleKeys = useMemo(() => {
    const saved = columnPrefs?.filter(k => candidateKeys.includes(k) && k !== "schemas" && k !== "auth:schemes");
    // Saved favourites that this collection lacks fall back to the defaults.
    const selected = saved && saved.length > 0 ? saved : candidateKeys.filter(k => k !== "schemas" && k !== "auth:schemes");
    if (!isNaplExperience) return selected;
    const naplFirst = ["roll_number", "photo_number"].filter(key => candidateKeys.includes(key));
    return [...naplFirst, ...selected.filter(key => !naplFirst.includes(key))];
  }, [columnPrefs, candidateKeys, isNaplExperience]);

  const saveColumns = (next: string[] | null) => {
    setColumnPrefs(next);
    if (next) localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(COLUMNS_STORAGE_KEY);
  };

  const toggleColumn = (key: string) =>
    saveColumns(visibleKeys.includes(key) ? visibleKeys.filter(k => k !== key) : [...visibleKeys, key]);

  const buildThumbUrl = (item: STACItem) => {
    return getThumbnailUrl(item, stacEndpoint);
  };

  const getNaplCartThumbnailUrl = (entry: NaplCartEntry) => {
    if (entry.thumbnailUrl) return entry.thumbnailUrl;
    const result = results.find(item => item.id === entry.itemId);
    return result ? buildThumbUrl(result) : undefined;
  };

  const toggleThumbnailAndZoom = (item: STACItem, thumbUrl: string | undefined) => {
    if (!activeThumbnails[item.id]) onZoom(item);
    onToggleThumbnail(item.id, thumbUrl);
  };

  const metadataThumbUrl = activeMetadata ? buildThumbUrl(activeMetadata) : undefined;
  const showMetadataOrderActions = !!activeMetadata && (isNaplExperience
    ? !activeMetadata.assets.product
    : isOrderingSupported && !!activeMetadata.assets.product);

  const getCollectionName = () => {
    const collections = [...new Set(loadedResults.map(item => item.collection))];
    return (collections.length === 1 ? collections[0] : "multiple-collections")
      .replace(/[<>:"/\\|?*]/g, "_");
  };

  const getTimestamp = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  };

  const handleExportAsGeoJSON = () => {
    if (isSearching || loadedResults.length === 0) return;
    setExportError(false);
    try {
      const collection = getCollectionName();
      const timestamp = getTimestamp();
      const content = JSON.stringify({ type: "FeatureCollection", features: loadedResults }, null, 2);
      const filename = `eodms-${collection}-${loadedResults.length}-${timestamp}.json`;
      downloadFile(content, filename, "application/geo+json;charset=utf-8");
    } catch {
      setExportError(true);
    }
  };

  const handleExportAsCSV = () => {
    if (isSearching || loadedResults.length === 0) return;
    setExportError(false);
    try {
      const collection = getCollectionName();
      const timestamp = getTimestamp();

      // Collect all unique property keys from all items
      const allKeys = new Set<string>();
      loadedResults.forEach(item => {
        Object.keys(item.properties || {}).forEach(key => allKeys.add(key));
      });
      const headers = ["id", "collection", "geometry_type", ...Array.from(allKeys).sort()];

      // Build CSV rows
      const rows: string[] = [];
      rows.push(headers.map(h => `"${h.replace(/"/g, '""')}"`).join(","));

      loadedResults.forEach(item => {
        const values: string[] = [
          item.id,
          item.collection,
          item.geometry?.type || "",
          ...Array.from(allKeys).map(key => {
            const value = item.properties?.[key];
            if (value === null || value === undefined) return "";
            const strValue = String(value);
            return `"${strValue.replace(/"/g, '""')}"`;
          })
        ];
        rows.push(values.join(","));
      });

      const content = rows.join("\n");
      const filename = `eodms-${collection}-${loadedResults.length}-${timestamp}.csv`;
      downloadFile(content, filename, "text/csv;charset=utf-8");
    } catch {
      setExportError(true);
    }
  };

  const copyItemSource = async (item: STACItem) => {
    const json = JSON.stringify(item, null, 2);
    try {
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        const textArea = document.createElement("textarea");
        textArea.value = json;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textArea);
        if (!copied) throw new Error("Clipboard copy failed");
      }
      setSourceCopyNotice("success");
    } catch {
      setSourceCopyNotice("error");
    }
  }

  /** Download/order controls for one item, shared by the card and table views. */
  const renderOrderActions = (item: STACItem, compact = false, tooltipSlotProps?: TooltipProps["slotProps"]) => {
    const associatedOrder = orders.find(o => o?.itemIds?.includes(item.id));
    const isItemLoading = !!itemsLoading[item.id];
    const canOrderItem: boolean = !!item.assets.product;
    const loginRequired: boolean = !!item.assets.product?.["auth:refs"];
    const directDownload: string | null = item.assets.product?.href ?? null;
    const orderKey: string | null = item.properties?.order_key ? String(item.properties.order_key) : null;
    const filesize = associatedOrder ? getFilesizeFromUrl(associatedOrder.downloadUrl ?? null) : '';
    const directAssets = canOrderItem ? [] : getDirectAssets(item);
    const naplCartActionLabel = `${t("naplCartAdd")} (${t("naplCartCount").replace("{count}", String(naplCartPhotoCounts.get(item.id) ?? 0))})`;

    if (compact) {
      const order = () => handleCreateOrder(item.id, orderKey ?? '', item.collection);
      const openOrder = (o: NonNullable<typeof associatedOrder>) => handleOrderLink(o.orderId, o.downloadUrl ?? null);
      let action = null;

      if (isNaplExperience && !canOrderItem) {
        action = (
          <Tooltip title={userId && authToken ? naplCartActionLabel : t("loginToOrder")} slotProps={tooltipSlotProps}>
            <span><IconButton size="small" color="primary" disabled={!userId || !authToken || naplSubmitting || naplOptionsLoading} aria-label={naplCartActionLabel} onClick={() => void openNaplOrder([item])}>
              {renderNaplCartCount(item.id)}
            </IconButton></span>
          </Tooltip>
        );
      } else if (isOrderingSupported && canOrderItem) {
        if (directDownload && !loginRequired) {
          action = (
            <Tooltip title={t("download")} slotProps={tooltipSlotProps}>
              <IconButton size="small" color="success" aria-label={t("download")} href={directDownload} target="_blank" rel="noopener noreferrer">
                <DownloadIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          );
        } else if (!userId) {
          action = (
            <Tooltip title={t("loginToOrder")} slotProps={tooltipSlotProps}>
              <span><IconButton size="small" disabled aria-label={t("orderZip")}>{isNaplExperience ? <AddCardSharpIcon fontSize="small" /> : <DownloadingSharpIcon fontSize="small" />}</IconButton></span>
            </Tooltip>
          );
        } else if (!associatedOrder) {
          action = (
            <Tooltip title={isItemLoading ? t("requesting") : `${t("orderZip")} - ${t("downloadZipArchive")}`} slotProps={tooltipSlotProps}>
              <span>
                <IconButton size="small" color="primary" disabled={isItemLoading} aria-label={t("orderZip")} onClick={order}>
                  {isItemLoading ? <CircularProgress size={18} /> : isNaplExperience ? <AddCardSharpIcon fontSize="small" /> : <DownloadingSharpIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
          );
        } else if (associatedOrder.status === "Available") {
          const done = downloadedOrders.has(associatedOrder.orderId);
          action = (
            <Tooltip title={(done ? t("downloadAgain") : t("download")) + filesize} slotProps={tooltipSlotProps}>
              <IconButton
                size="small"
                color="success"
                aria-label={t("download")}
                onClick={() => openOrder(associatedOrder)}
                onAnimationEnd={() => setJustReady(prev => { const next = new Set(prev); next.delete(associatedOrder.orderId); return next; })}
                sx={{
                  animation: !done && justReady.has(associatedOrder.orderId) ? `${readyPulse} 1.2s ease-out 3` : "none",
                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                }}
              >
                {done ? <DownloadDoneIcon fontSize="small" /> : <DownloadIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          );
        } else if (associatedOrder.status === "Failed") {
          action = (
            <Tooltip title={`${t("retryOrder")} - ${associatedOrder.error || associatedOrder.message || `${t("currentStatus")}: ${associatedOrder.serverStatus ?? associatedOrder.status}`}`} slotProps={tooltipSlotProps}>
              <span>
                <IconButton size="small" color="error" disabled={isItemLoading} aria-label={t("retryOrder")} onClick={order}>
                  <ReplayIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          );
        } else {
          action = (
            <>
              <Tooltip title={`${t("preparingHover")} ${t("currentStatus")}: ${associatedOrder.serverStatus ?? associatedOrder.status}.${associatedOrder.nextCheckAt ? ` ${t("nextCheck")} ${new Date(associatedOrder.nextCheckAt).toLocaleTimeString()}.` : ''}`} slotProps={tooltipSlotProps}>
                <Box component="span" role="img" aria-label={t("preparing")} sx={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 30, height: 30 }}>
                  <CircularProgress
                    size={28}
                    thickness={3}
                    color="warning"
                    variant="determinate"
                    value={estimateOrderProgress(associatedOrder.status, associatedOrder.orderDate, now)}
                    sx={{ position: "absolute" }}
                  />
                  <HourglassEmptyIcon color="warning" sx={{ fontSize: 16 }} />
                </Box>
              </Tooltip>
              <Tooltip title={t("cancelPreparing")} slotProps={tooltipSlotProps}>
                <IconButton size="small" aria-label={t("cancelPreparing")} onClick={() => expireOrder(associatedOrder.orderId)}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          );
        }
      }

      return (
        <>
          {directAssets.length > 0 && <AssetDownloadButton assets={directAssets} compact bulkActions tooltipSlotProps={tooltipSlotProps} />}
          {action}
        </>
      );
    }

    return (
      <>
        {directAssets.length > 0 && <AssetDownloadButton assets={directAssets} bulkActions />}
        {isNaplExperience && !canOrderItem ? (
            <Button size="small" variant="outlined" startIcon={renderNaplCartCount(item.id)} aria-label={naplCartActionLabel} disabled={!userId || !authToken || naplSubmitting || naplOptionsLoading} onClick={() => void openNaplOrder([item])}>
              {t("naplCartAdd")}
            </Button>
        ) : isOrderingSupported && (
          <>
            {!canOrderItem ? (
              null
            ) : directDownload && !loginRequired ? (
              <Tooltip title={t("download")}>
                <span>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    startIcon={<DownloadIcon />}
                    href={directDownload}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("download")}
                  </Button>
                </span>
              </Tooltip>
            ) : !userId ? (
              <Tooltip title={t("loginToOrder")}>
                <span>
                  <Button size="small" variant="outlined" disabled startIcon={isNaplExperience ? <AddCardSharpIcon /> : <DownloadingSharpIcon />}>
                    {t("orderZip")}
                  </Button>
                </span>
              </Tooltip>
            ) : !associatedOrder ? (
              <Tooltip title={t("downloadZipArchive")}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={isNaplExperience ? <AddCardSharpIcon /> : <DownloadingSharpIcon />}
                  disabled={isItemLoading}
                  onClick={() => handleCreateOrder(item.id, (orderKey ? orderKey : ''), item.collection)}
                  sx={inButtonProgressSx}
                >
                  {isItemLoading ? t("requesting") : t("orderZip")}
                  {isItemLoading && <ButtonProgress color="primary" />}
                </Button>
              </Tooltip>
            ) : associatedOrder.status === "Available" ? (
              downloadedOrders.has(associatedOrder.orderId) ? (
                <Tooltip title={t("downloadAgain") + filesize}>
                  <Button
                    size="small"
                    color="success"
                    startIcon={<DownloadDoneIcon />}
                    onClick={() => handleOrderLink(associatedOrder.orderId, (associatedOrder.downloadUrl ? associatedOrder.downloadUrl : null))}
                  >
                    {t("downloaded")}
                  </Button>
                </Tooltip>
              ) : (
                <Tooltip title={t("download") + filesize}>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    startIcon={<DownloadIcon />}
                    onClick={() => handleOrderLink(associatedOrder.orderId, (associatedOrder.downloadUrl ? associatedOrder.downloadUrl : null))}
                    onAnimationEnd={() => setJustReady(prev => { const next = new Set(prev); next.delete(associatedOrder.orderId); return next; })}
                    sx={{
                      ...inButtonProgressSx,
                      animation: justReady.has(associatedOrder.orderId) ? `${readyPulse} 1.2s ease-out 3` : "none",
                      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }}
                  >
                    {t("download") + filesize}
                    {justReady.has(associatedOrder.orderId) && <ButtonProgress value={100} color="success" />}
                  </Button>
                </Tooltip>
              )
            ) : associatedOrder.status === "Failed" ? (
              <Tooltip
                title={associatedOrder.error || associatedOrder.message || `${t("currentStatus")}: ${associatedOrder.serverStatus ?? associatedOrder.status}`}
              >
                <span>
                  <Button
                    size="small"
                    color="error"
                    startIcon={<ReplayIcon />}
                    disabled={isItemLoading}
                    onClick={() => handleCreateOrder(item.id, (orderKey ? orderKey : ''), item.collection)}
                    sx={inButtonProgressSx}
                  >
                    {isItemLoading ? t("requesting") : t("retryOrder")}
                    <ButtonProgress value={isItemLoading ? undefined : 100} color={isItemLoading ? "primary" : "error"} />
                  </Button>
                </span>
              </Tooltip>
            ) : (
              <>
                <Tooltip
                  title={`${t("preparingHover")} ${t("currentStatus")}: ${associatedOrder.serverStatus ?? associatedOrder.status}.${associatedOrder.nextCheckAt ? ` ${t("nextCheck")} ${new Date(associatedOrder.nextCheckAt).toLocaleTimeString()}.` : ''}`}
                >
                  <span>
                    <Button
                      size="small"
                      color="warning"
                      disabled
                      startIcon={<HourglassEmptyIcon />}
                      sx={inButtonProgressSx}
                    >
                      {t("preparing")}
                      {associatedOrder.orderDate && ` ${formatElapsed(now - Date.parse(associatedOrder.orderDate))}`}
                      <ButtonProgress color="warning" value={estimateOrderProgress(associatedOrder.status, associatedOrder.orderDate, now)} />
                    </Button>
                  </span>
                </Tooltip>
                <Tooltip title={t("cancelPreparing")}>
                  <IconButton
                    size="small"
                    aria-label={t("cancelPreparing")}
                    onClick={() => expireOrder(associatedOrder.orderId)}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </>
            )}
          </>
        )}
      </>
    );
  };

  const renderTable = () => {
    const sortCell = (key: SortKey, label: string, tooltip?: string) => (
      <TableCell key={key} sortDirection={sort.key === key ? sort.dir : false} sx={{ whiteSpace: "nowrap", textTransform: "capitalize" }}>
        <Tooltip title={tooltip ?? ""}>
          <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : "asc"} onClick={() => toggleSort(key)}>
            {label}
          </TableSortLabel>
        </Tooltip>
      </TableCell>
    );

    const dateKey = results.some(i => Object.hasOwn(i.properties ?? {}, DATE_KEY)) ? DATE_KEY : undefined;
    const otherKeys = [...visibleKeys.filter(k => !isTemporalKey(k)), ...visibleKeys.filter(isTemporalKey)];

    return (
      <>
      <Menu anchorEl={columnMenuEl} open={!!columnMenuEl} onClose={() => setColumnMenuEl(null)} slotProps={{ paper: { sx: { maxHeight: 360 } } }}>
          {dateKey && (
            <MenuItem dense disabled>
              <Checkbox size="small" edge="start" checked tabIndex={-1} disableRipple />
              <ListItemText primary={columnLabel(dateKey, language === 'fr')} sx={{ textTransform: "capitalize" }} />
            </MenuItem>
          )}
          {candidateKeys.map(key => (
            <MenuItem key={key} dense onClick={() => toggleColumn(key)}>
              <Checkbox size="small" edge="start" checked={visibleKeys.includes(key)} tabIndex={-1} disableRipple />
              <ListItemText primary={columnLabel(key, language === 'fr')} secondary={columnLabel(key, language === 'fr') === key ? undefined : key} sx={{ textTransform: "capitalize", "& .MuiListItemText-secondary": { textTransform: "none" } }} />
            </MenuItem>
          ))}
          <MenuItem dense divider={false} onClick={() => { saveColumns(null); setColumnMenuEl(null); }}>
            <ListItemText primary={t("resetColumns")} />
          </MenuItem>
      </Menu>
      <Table size="small" stickyHeader sx={{
        "& td, & th": { whiteSpace: "nowrap", py: 0.25, px: 0.75 },
        "& th:nth-of-type(-n+4), & td:nth-of-type(-n+4)": { width: "1%", px: 0.25 },
        "& .MuiTableCell-paddingCheckbox": { width: "1%", px: 0.25 },
        "& th:nth-of-type(-n+2), & td:nth-of-type(-n+2)": { position: "sticky" },
        "& th:first-of-type, & td:first-of-type": { left: 0 },
        "& th:nth-of-type(2), & td:nth-of-type(2)": { left: "var(--selection-column-width, 0px)" },
        "& thead th:nth-of-type(-n+2)": { zIndex: 3 },
        "& tbody td:nth-of-type(-n+2)": { zIndex: 1 },
      }}>
        <TableHead>
          <TableRow>
            <TableCell ref={setSelectionHeader} padding="checkbox" sx={{ borderLeft: "4px solid transparent" }}>
              <Tooltip title={t("selectAllOnPage")}>
                <Checkbox
                  size="small"
                  checked={allPageItemsSelected}
                  indeterminate={selectedPageItemCount > 0 && !allPageItemsSelected}
                  onChange={(_, checked) => handlePageSelection(results, checked)}
                  slotProps={{ input: { "aria-label": t("selectAllOnPage") } }}
                  sx={{ p: 0.25, "&.Mui-checked": { color: highlightColor } }}
                />
              </Tooltip>
            </TableCell>
            <TableCell padding="checkbox">
              <Tooltip title={t("removePageThumbnails")}>
                <span>
                  <IconButton
                    size="small"
                    disabled={!hasPageThumbnails}
                    aria-label={t("removePageThumbnails")}
                    onClick={() => onRemovePageThumbnails(results)}
                  >
                    <HideImageIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </TableCell>
            <TableCell padding="checkbox" aria-label={t("actions")} />
            {dateKey && sortCell(dateKey, columnLabel(dateKey, language === 'fr'), dateKey)}
            {sortCell("id", columnLabel("order_key", language === 'fr'), "id")}
            {otherKeys.map(key => sortCell(key, key === "order_key" ? columnLabel("order_key_value", language === 'fr') : columnLabel(key, language === 'fr'), key))}
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedRows.map(({ item, label }, index) => {
            const isSelected = selectedFootprints.has(item.id);
            const itemColor = isSelected ? highlightColor : brandColor;
            const isHovered = item.id === hoveredItem;
            const isThumbnailActive = !!activeThumbnails[item.id];
            const isFocused = item.id === focusedItem;
            const isHighlighted = isSelected || isFocused;
            const rowTint = isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12) : isHovered ? alpha(itemColor, 0.12) : undefined;
            const thumbUrl = buildThumbUrl(item);

            return (
              <TableRow
                key={JSON.stringify([item.collection, item.id, index])}
                id={`result-row-${item.id}`}
                {...resultActivationHandlers(item, onZoom)}
                aria-label={`${t("zoomHover")} - ${label}`}
                onMouseEnter={() => onHoverItem(item.id)}
                onMouseLeave={() => onHoverItem(null)}
                sx={{
                  cursor: "pointer",
                  "&:focus-visible": { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
                  bgcolor: rowTint,
                  "& > td": isHighlighted ? { borderTop: `2px solid ${brandColor}`, borderBottom: `2px solid ${brandColor}` } : undefined,
                  "& > td:nth-of-type(-n+2)": {
                    bgcolor: "background.paper",
                    backgroundImage: rowTint ? `linear-gradient(${rowTint}, ${rowTint})` : "none",
                  },
                  "& > td:first-of-type": { borderLeft: `4px solid ${isHighlighted ? brandColor : "transparent"}` },
                  "& > td:last-of-type": isHighlighted ? { borderRight: `2px solid ${brandColor}` } : undefined,
                }}
              >
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={isSelected}
                    onChange={() => handleCartToggle(item)}
                    slotProps={{ input: { "aria-label": label } }}
                    sx={{ p: 0.25, "&.Mui-checked": { color: highlightColor } }}
                  />
                </TableCell>
                <TableCell padding="checkbox">
                  <Tooltip title={isThumbnailActive ? t("hideMapHover") : t("showMapHover")}>
                    <span>
                      <IconButton
                        size="small"
                        disabled={!thumbUrl}
                        color={isThumbnailActive ? "success" : "default"}
                        aria-label={isThumbnailActive ? t("hideMapHover") : t("showMapHover")}
                        onClick={() => toggleThumbnailAndZoom(item, thumbUrl)}
                      >
                        {isThumbnailActive ? <ImageIcon fontSize="small" /> : <ImageOutlinedIcon fontSize="small" />}
                      </IconButton>
                    </span>
                  </Tooltip>
                </TableCell>
                <TableCell padding="checkbox">
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    {renderOrderActions(item, true)}
                  </Box>
                </TableCell>
                {dateKey && <TableCell>{formatCell(dateKey, item.properties?.[dateKey], isNaplExperience)}</TableCell>}
                <TableCell sx={{ width: 160, maxWidth: 160, overflow: "hidden" }}>
                  <Tooltip title={`${collectionDisplayName(item.collection)} - ${label} - ${t("metadataHover")}`}>
                    <Link
                      component="button"
                      variant="body2"
                      onClick={() => setActiveMetadata(item)}
                      sx={{ display: "block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", ...(isSelected && { color: highlightColor, textDecorationColor: highlightColor }) }}
                    >
                      {label}
                    </Link>
                  </Tooltip>
                </TableCell>
                {otherKeys.map(key => (
                  <TableCell key={key}>{formatCell(key, item.properties?.[key], isNaplExperience)}</TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      </>
    );
  };

  const resultsFooter = (tableActive: boolean) => (totalDiscoveredPages > 1 || hasNext || results.length > 0) && (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5, mt: 1, mb: 1, minWidth: 0 }}>
      {(totalDiscoveredPages > 1 || hasNext) && <Box sx={{ display: "flex", flex: "1 0 max-content", justifyContent: "center", minWidth: 0, maxWidth: "100%" }}>
        <Pagination
          count={totalDiscoveredPages}
          page={currentPage}
          siblingCount={0}
          boundaryCount={1}
          onChange={(_, page) => onGoToPage(page)}
          size="small"
          color="primary"
          getItemAriaLabel={(type, page) => type === "previous" ? t("previousHover")
            : type === "next" ? t("nextHover") : `${t("pageHover")} ${page}`}
          renderItem={item => <PaginationItem {...item}
            {...(item.type === "previous" && { disabled: !hasPrevious, onClick: onPreviousPage })}
            {...(item.type === "next" && { disabled: !hasNext, onClick: onNextPage })} />}
          sx={{ "& .MuiPagination-ul": { justifyContent: "center" } }}
        />
      </Box>}
      <Box sx={{ ml: "auto", mr: 1, display: "flex", flexShrink: 0, alignItems: "center" }}>
        <ButtonGroup size="small" variant="outlined" aria-label={`${t("exportResults")}, ${t("columns")}`}
          sx={{ "& .MuiButtonGroup-grouped": { minWidth: appDesign.controlSize, p: 0.5 } }}>
          <Tooltip title={`${t("exportResults")} (${loadedResults.length.toLocaleString()})`}>
            <span>
              <Button aria-label={`${t("exportResults")} (${loadedResults.length.toLocaleString()})`}
                disabled={isSearching || loadedResults.length === 0} onClick={event => setExportMenuEl(event.currentTarget)}
                aria-haspopup="menu" aria-expanded={!!exportMenuEl}>
                <Badge badgeContent={loadedResults.length.toLocaleString()} max={Number.MAX_SAFE_INTEGER} color="secondary"
                  sx={{ mr: loadedResults.length >= 1000 ? 1.5 : 0.5, "& .MuiBadge-badge": { fontSize: 10, height: 16, minWidth: 16, px: 0.5 } }}>
                  <DownloadIcon fontSize="small" />
                </Badge>
              </Button>
            </span>
          </Tooltip>
          {tableActive && !isSearching && results.length > 0 && (
            <Tooltip title={t("columns")}>
              <Button aria-label={t("columns")} aria-haspopup="menu" aria-expanded={!!columnMenuEl}
                onClick={event => setColumnMenuEl(event.currentTarget)}>
                <ViewColumnIcon fontSize="small" />
              </Button>
            </Tooltip>
          )}
        </ButtonGroup>
      </Box>
    </Box>
  );

  const closeTableDialog = () => {
    setColumnMenuEl(null);
    setExportMenuEl(null);
    setTableDialogOpen(false);
  };

  return (
    <Box id="results-panel" sx={{
      height: "100%", display: "flex", flexDirection: "column",
      ...(compactMobileDrawer && { "@media (max-height: 500px)": { overflowY: "auto", "& > *": { flexShrink: 0 } } }),
    }} data-tour="results-panel">
      <PanelHeader compactMobileDrawer={compactMobileDrawer}>
        <Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Typography variant="h6">{t("results")}</Typography>
            <Tooltip title={t("clearResultsHover")}>
              <Button
                onClick={onClear}
                sx={{
                  color: "inherit",
                  textTransform: "none",
                  textDecoration: "underline",
                  fontSize: appDesign.interfaceText,
                }}
              >
                {t("clear")}
              </Button>
            </Tooltip>
          </Box>
          {numberMatched !== null && numberMatched > 0 && (
            <Typography variant="caption" sx={{ opacity: 0.85 }}>
              {numberMatched} {t("recordsMatched")}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={view}
            onChange={(_, next: ResultsView | null) => changeView(next)}
            sx={{
              "& .MuiToggleButton-root": { color: "inherit", borderColor: alpha(theme.palette.primary.contrastText, 0.5), py: 0.25 },
              "& .Mui-selected": { bgcolor: `${alpha(theme.palette.primary.contrastText, 0.25)} !important` },
            }}
            data-tour="view-toggle"
          >
            <ToggleButton value="cards" aria-label={t("cardView")}>
              <Tooltip title={t("cardView")}><ViewAgendaIcon fontSize="small" /></Tooltip>
            </ToggleButton>
            <ToggleButton value="table" aria-label={t("tableView")}>
              <Tooltip title={t("tableView")}><TableRowsIcon fontSize="small" /></Tooltip>
            </ToggleButton>
            <ToggleButton value="expand" aria-label={t("expandResultsTable")} aria-pressed={undefined}
              disabled={isSearching || results.length === 0}
              onClick={event => { event.preventDefault(); setTableDialogOpen(true); }}
              sx={{ "&.Mui-disabled": { color: "inherit", opacity: 0.45 } }}>
              <Tooltip title={t("expandResultsTable")}><OpenInFullIcon fontSize="small" /></Tooltip>
            </ToggleButton>
          </ToggleButtonGroup>
          <IconButton aria-label={t("close")} onClick={onClose} size="small" sx={{ color: "inherit" }}>
            <CloseIcon />
          </IconButton>
        </Box>
      </PanelHeader>

      {isNaplExperience && (
        <Box sx={{ px: 2, py: 0.5, borderBottom: 1, borderColor: "divider" }}>
          <Button startIcon={<AddCardSharpIcon />} onClick={() => void openNaplOrder([])} disabled={naplSubmitting || naplOptionsLoading}>
            {t("naplCart")} ({naplCartItems.length})
          </Button>
          {naplStorageError && <Alert severity="warning">{t("naplCartStorageError")}</Alert>}
        </Box>
      )}
      {cartItems.length > 0 && (
        <Box sx={{ px: 2, py: 0.5, display: "flex", alignItems: "center", gap: 1, bgcolor: alpha(brandColor, 0.08), borderBottom: 1, borderColor: "divider" }} data-tour="cart">
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Tooltip title={`${t("cart")} (${cartItems.length})`}>
              <Badge badgeContent={cartItems.length} color="secondary" max={99} role="img" aria-label={`${t("cart")} (${cartItems.length})`}
                sx={{ ml: 0.5, '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16, px: 0.5 } }}>
                <ShoppingCartIcon fontSize="small" color="primary" />
              </Badge>
            </Tooltip>
            <ButtonGroup size="small" variant="outlined" aria-label={`${t('cart')} ${t('actions')}`}
              sx={{ '& .MuiButtonGroup-grouped': { minWidth: appDesign.controlSize, px: 0.5, py: 0.5 } }}>
              <Tooltip title={cartLoginBlocked ? t("loginToOrder") : isNaplExperience && !cartItems[0]?.assets.product ? t("naplCart") : t("downloadCartHover")}>
                <span>
                  <Button aria-label={isNaplExperience && !cartItems[0]?.assets.product ? t("naplCart") : t("download")} disabled={cartBusy || cartLoginBlocked || naplSubmitting || naplOptionsLoading} onClick={handleCartDownload}>
                    {cartBusy ? <CircularProgress size={20} /> : isNaplExperience && !cartItems[0]?.assets.product ? <LuggageIcon fontSize="small" /> : <DownloadIcon fontSize="small" />}
                  </Button>
                </span>
              </Tooltip>
              {!isNaplExperience && <Tooltip title={cartItems.some(isProcessingItem) ? t('processingCartHover') : t('processingSelectCandidate')}>
                <span>
                  <Button aria-label={t('processingPrepare')} disabled={!userId || !cartItems.some(isProcessingItem)} onClick={onProcessCart}>
                    <ScienceIcon fontSize="small" />
                  </Button>
                </span>
              </Tooltip>}
            </ButtonGroup>
          </Box>
          <Tooltip title={t("emptyCartHover")}>
            <Button size="small" onClick={onClearCart} sx={{ ml: 'auto' }}>{t("clear")}</Button>
          </Tooltip>
        </Box>
      )}

      {view === "cards" && !isSearching && results.length > 0 && (
        <Box sx={{ px: 1.5, py: 0.25, display: "flex", alignItems: "center", borderBottom: 1, borderColor: "divider" }}>
          <FormControlLabel
            sx={{ mr: "auto", "& .MuiFormControlLabel-label": { fontSize: 12 } }}
            control={(
              <Checkbox
                size="small"
                checked={allPageItemsSelected}
                indeterminate={selectedPageItemCount > 0 && !allPageItemsSelected}
                onChange={(_, checked) => handlePageSelection(results, checked)}
                slotProps={{ input: { "aria-label": t("selectAllOnPage") } }}
              />
            )}
            label={t("selectAllOnPage")}
          />
          {hasPageThumbnails && (
            <Tooltip title={t("removePageThumbnails")}>
              <IconButton size="small" aria-label={t("removePageThumbnails")} onClick={() => onRemovePageThumbnails(results)}>
                <HideImageIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}

      <Box sx={{
        p: view === "table" && !isSearching && results.length > 0 ? 0 : 1, overflowY: "auto", flexGrow: 1,
        ...(compactMobileDrawer && { "@media (max-height: 500px)": { overflowY: "visible", flexGrow: 0 } }),
      }}>
        {tableDialogOpen ? null : isSearching ? (
          Array.from(new Array(5)).map((_, i) => (
            <Card
              key={i}
              sx={{ mb: 2, borderRadius: 0, borderLeft: "4px solid #ccc" }}
            >
              <Skeleton variant="rectangular" height={100} />
              <CardContent>
                <Skeleton />
              </CardContent>
            </Card>
          ))
        ) : results.length === 0 ? (
          <Typography
            variant="body2"
            sx={{ p: 2, textAlign: "center", color: "text.secondary" }}
          >
            {t("noResults")}
          </Typography>
        ) : view === "table" ? (
          renderTable()
        ) : (
          results.map((item, index) => {
            const isSelected = selectedFootprints.has(item.id);
            const itemColor = isSelected ? highlightColor : brandColor;
            const isHovered = item.id === hoveredItem;
            const isThumbnailActive = !!activeThumbnails[item.id];
            const isFocused = item.id === focusedItem;
            const isHighlighted = isSelected || isFocused;
            const thumbUrl = buildThumbUrl(item);
            const itemLabel = getNaplItemLabel(item);
            const datetime = formatCell(DATE_KEY, item.properties?.[DATE_KEY], isNaplExperience);
            const collectionName = collectionDisplayName(item.collection);

            return (
              <Card
                key={JSON.stringify([item.collection, item.id, index])}
                id={`result-card-${item.id}`}
                {...resultActivationHandlers(item, onZoom)}
                aria-label={`${t("zoomHover")} - ${itemLabel}`}
                onMouseEnter={() => onHoverItem(item.id)}
                onMouseLeave={() => onHoverItem(null)}
                sx={{
                  mb: 1,
                  cursor: "pointer",
                  "&:focus-visible": { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
                  position: "relative",
                  borderRadius: 0,
                  borderLeft: `4px solid ${itemColor}`,
                  bgcolor: isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12) : "background.paper",
                  outline: isHighlighted ? `2px solid ${brandColor}` : undefined,
                  outlineOffset: isHighlighted ? "-2px" : undefined,
                  boxShadow: isHovered && !isSelected ? `0 0 0 2px ${alpha(itemColor, 0.6)}` : undefined,
                  transition: "box-shadow 150ms ease",
                }}
              >
                <Checkbox
                  size="small"
                  checked={isSelected}
                  onChange={() => handleCartToggle(item)}
                  slotProps={{ input: { "aria-label": `${t("cart")} - ${collectionName} - ${itemLabel}` } }}
                  sx={{
                    position: "absolute", top: 6, right: 6, zIndex: 2,
                    width: 32, height: 32, p: 0.5, borderRadius: 1,
                    bgcolor: alpha(theme.palette.background.paper, 0.94),
                    "&:hover": { bgcolor: "background.paper" },
                    "&.Mui-checked": { color: highlightColor },
                  }}
                />
                <Tooltip title={isThumbnailActive ? t("hideMapHover") : t("showMapHover")}>
                  <CardActionArea
                    disabled={!thumbUrl}
                    onClick={() => toggleThumbnailAndZoom(item, thumbUrl)}
                    sx={{
                      outline: isThumbnailActive ? "3px solid" : "none",
                      outlineColor: "success.main",
                      outlineOffset: "-3px",
                    }}
                  >
                    <CardMedia
                      component="img"
                      height="100"
                      image={thumbUrl}
                      sx={{ bgcolor: "black" }}
                    />
                  </CardActionArea>
                </Tooltip>
                <CardContent
                  sx={{
                    p: 1,
                    "&:last-child": { pb: 1 },
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <Box sx={{ flex: "1 1 0", minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" component="div" noWrap title={collectionName}>
                      {collectionName}
                    </Typography>
                    <Tooltip title={`${collectionName} - ${itemLabel} - ${t("metadataHover")}`}>
                      <Link
                        component="button"
                        variant="body2"
                        aria-label={`${collectionName} - ${itemLabel}`}
                        onClick={() => setActiveMetadata(item)}
                        sx={{
                          display: "block", width: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                          textAlign: "left",
                          ...(isSelected && { color: highlightColor, textDecorationColor: highlightColor }),
                        }}
                      >
                        {itemLabel}
                      </Link>
                    </Tooltip>
                    {datetime && (
                      <Typography variant="caption" color="text.secondary" component="div" noWrap
                        title={String(item.properties?.[DATE_KEY])}>
                        {datetime}
                      </Typography>
                    )}
                  </Box>
                  <CardActions disableSpacing sx={{ p: 0, gap: 0.25, flexShrink: 0, maxWidth: "50%", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {renderOrderActions(item, true)}
                  </CardActions>
                </CardContent>
              </Card>
            );
          })
        )}
      </Box>

      {!tableDialogOpen && resultsFooter(view === "table")}

      <Dialog
        open={tableDialogOpen}
        onClose={closeTableDialog}
        fullScreen={compactMobileDrawer}
        maxWidth={false}
        aria-labelledby="results-table-dialog-title"
        slotProps={{ paper: { sx: compactMobileDrawer ? undefined : {
          width: "calc(100% - 32px)", height: "calc(100% - 32px)", maxHeight: "calc(100% - 32px)", m: 2,
        } } }}
      >
        <DialogPanelHeader id="results-table-dialog-header">
          <Box component="span" id="results-table-dialog-title">{t("expandedResultsTable")}</Box>
          <IconButton aria-label={t("close")} onClick={closeTableDialog}
            sx={{ color: "inherit", width: 44, height: 44 }}>
            <CloseIcon />
          </IconButton>
        </DialogPanelHeader>
        <DialogContent dividers role="region" aria-label={t("expandedResultsTable")} tabIndex={0}
          sx={{ p: 0, minHeight: 0, overflow: "auto" }}>
          {tableDialogOpen && (isSearching ? <Box sx={{ p: 2 }}><CircularProgress /></Box>
            : results.length === 0 ? <Typography sx={{ p: 2 }}>{t("noResults")}</Typography>
              : renderTable())}
        </DialogContent>
        {tableDialogOpen && resultsFooter(true)}
      </Dialog>

      <Dialog open={naplDialogOpen} onClose={() => {
        if (!naplSubmitting) {
          setNaplCartItemsState(naplCartItemsRef.current);
          setNaplDialogOpen(false);
        }
      }} maxWidth="md" fullWidth aria-labelledby="napl-cart-dialog-title"
        slotProps={{ paper: { sx: { maxWidth: 640 } } }}>
        <DialogPanelHeader id="napl-cart-dialog-heading">
          <Box component="span" id="napl-cart-dialog-title">{t("naplCart")}</Box>
          <IconButton aria-label={t("close")} disabled={naplSubmitting} onClick={() => {
            setNaplCartItemsState(naplCartItemsRef.current);
            setNaplDialogOpen(false);
          }}
            sx={{ color: "inherit", width: 44, height: 44, "&.Mui-disabled": { color: alpha(theme.palette.primary.contrastText, 0.5) } }}>
            <CloseIcon />
          </IconButton>
        </DialogPanelHeader>
        <DialogContent dividers sx={{ display: "grid", gap: 3, py: 3, px: { xs: 2, sm: 3 } }}>
          <Typography variant="body2" aria-live="polite" sx={{ bgcolor: "action.hover", borderRadius: 1, px: 1.5, py: 1 }}>
            {naplCartCounts.entries === 1
              ? t("naplOrderEntryOne")
              : t("naplOrderEntryCount").replace("{count}", String(naplCartCounts.entries))}
          </Typography>
          <Link href={NAPL_PRICE_LIST_URL} target="_blank" rel="noopener noreferrer" variant="body2">
            {t("naplPriceList")}
          </Link>
          {naplError && (
            <Alert severity="error" action={naplError.details && <CopyErrorDetailsButton details={naplError.details} />}>
              {naplError.message}
            </Alert>
          )}
          {naplStorageError && <Alert severity="warning">{t("naplCartStorageError")}</Alert>}
          {naplOptions?.comment && (
          <NaplCartComment
            key={naplCartItems[0]?.id ?? "empty"}
            initialValue={naplCartItems[0]?.options.comment ?? ""}
            maxLength={naplOptions.comment.maxLength ?? 250}
            label={t("naplComment") || "Comment"}
            placeholder={t("naplCommentPlaceholder") || "Add optional comment to order..."}
            onChange={value => {
              const entries = naplCartItemsRef.current.map((item, index) =>
                index === 0 ? { ...item, options: { ...item.options, comment: value || undefined } } : item);
              naplCartItemsRef.current = entries;
              persistNaplCart(entries);
            }}
            onBlur={() => setNaplCartItemsState(naplCartItemsRef.current)}
            disabled={naplSubmitting || naplCartItems.length === 0}
          />
          )}
          {naplOptionsLoading ? <CircularProgress size={24} /> : naplOptions && naplCartItems.map(item => naplItemOptions[item.id] && (
            <Box key={item.id} component="section" aria-labelledby={`napl-entry-${item.id}`}
              sx={{ minWidth: 0, "& + section": { borderTop: 1, borderColor: "divider", pt: 3 } }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                <Typography id={`napl-entry-${item.id}`} variant="subtitle2" sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                  {item.label}
                </Typography>
                <Tooltip title={t("naplCartDuplicate")}>
                  <span><IconButton size="small" aria-label={t("naplCartDuplicate")} disabled={naplSubmitting || naplCartItems.length >= 100}
                    onClick={() => setNaplCartItems(previous => {
                      const source = previous.find(entry => entry.id === item.id);
                      return source ? [...previous, { ...source, id: crypto.randomUUID(), options: { ...source.options } }] : previous;
                    })}>
                    <ContentCopyIcon fontSize="small" />
                  </IconButton></span>
                </Tooltip>
                <Tooltip title={t("naplCartRemove")}>
                  <span><IconButton size="small" color="error" aria-label={t("naplCartRemove")} disabled={naplSubmitting}
                    onClick={() => { setNaplCartItems(previous => previous.filter(entry => entry.id !== item.id)); setNaplError(null); }}>
                    <DeleteOutlinedIcon fontSize="small" />
                  </IconButton></span>
                </Tooltip>
              </Box>
              <Box sx={{ display: "flex", alignItems: "flex-start", gap: 3 }}>
                <NaplCartThumbnail
                  url={getNaplCartThumbnailUrl(item)}
                  unavailable={t("thumbnailUnavailable")}
                />
                <Box sx={{ display: "grid", gap: 3, flex: 1, minWidth: 0 }}>
                <TextField select size="small" fullWidth label={t("naplMediaType")} disabled={naplSubmitting}
                  value={naplItemOptions[item.id].media_type} onChange={event => updateNaplItemOptions(item.id, { media_type: event.target.value })}>
                  {naplOptions.media_types.map(value => <MenuItem key={value} value={value}>{naplMediaLabels[value] ?? value}</MenuItem>)}
                </TextField>
                {!!naplOptions.media_type_options[item.options.media_type]?.formats.length && (
                <TextField select size="small" fullWidth label={t("naplFileFormat")}
                  disabled={naplSubmitting}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                  value={naplItemOptions[item.id].formats ?? ""} onChange={event => updateNaplItemOptions(item.id, { formats: event.target.value })}>
                  {(naplOptions.media_type_options[item.options.media_type]?.formats ?? []).map(value => <MenuItem key={value} value={value}>{value === "ContactPrint" ? t("naplContactPrint") : value === "Enlargement" ? t("naplEnlargement") : value}</MenuItem>)}
                </TextField>
                )}
                {!!(naplOptions.media_type_options[item.options.media_type]?.image_resolutions?.length) && (
                <>
                <TextField select size="small" fullWidth label={t("naplImageResolution")}
                  disabled={naplSubmitting}
                  slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                  value={naplItemOptions[item.id].image_resolution === undefined ? "" : String(naplItemOptions[item.id].image_resolution)} onChange={event => updateNaplItemOptions(item.id, { image_resolution: Number(event.target.value) })}>
                  {(naplOptions.media_type_options[item.options.media_type]?.image_resolutions ?? []).map(value => (
                    <MenuItem key={value} value={String(value)} disabled={is1943OrEarlierPhoto(item) && value === 2032}>
                      {value}
                      {is1943OrEarlierPhoto(item) && value === 2032 ? ` (${t("naplDpiNotAllowed") || "not allowed"})` : ""}
                    </MenuItem>
                  ))}
                </TextField>
                {is1943OrEarlierPhoto(item) && <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {t("napl1943DpiRestriction") || "2032 DPI is not available for photos from June 30, 1943 or earlier."}
                </Typography>}
                </>
                )}
                {(naplOptions.flight_line_index_map.length > 0 || naplOptions.calibration_report.length > 0 || naplOptions.letter_of_certification.length > 0) && (
                <Box sx={{ display: "flex", minWidth: 0, alignItems: "center" }}>
                  <ButtonGroup fullWidth size="small" disabled={naplSubmitting} sx={{ "& .MuiButton-root": { minWidth: 0, overflowWrap: "anywhere" } }}>
                    {naplOptions.flight_line_index_map.length > 0 && (
                    <Button
                      variant={naplItemOptions[item.id].flight_line_index_map === true ? "contained" : "outlined"}
                      onClick={() => updateNaplItemOptions(item.id, { flight_line_index_map: naplItemOptions[item.id].flight_line_index_map === true ? undefined : true })}
                      sx={{ textTransform: 'none', fontSize: '0.75rem', px: 1.5 }}
                    >
                      {t("naplFlightLineIndexMap")}
                    </Button>
                    )}
                    {naplOptions.calibration_report.length > 0 && (
                    <Button
                      variant={naplItemOptions[item.id].calibration_report === true ? "contained" : "outlined"}
                      onClick={() => updateNaplItemOptions(item.id, { calibration_report: naplItemOptions[item.id].calibration_report === true ? undefined : true })}
                      sx={{ textTransform: 'none', fontSize: '0.75rem', px: 1.5 }}
                    >
                      {t("naplCalibrationReport")}
                    </Button>
                    )}
                    {naplOptions.letter_of_certification.length > 0 && (
                    <Button
                      variant={naplItemOptions[item.id].letter_of_certification === true ? "contained" : "outlined"}
                      onClick={() => updateNaplItemOptions(item.id, { letter_of_certification: naplItemOptions[item.id].letter_of_certification === true ? undefined : true })}
                      sx={{ textTransform: 'none', fontSize: '0.75rem', px: 1.5 }}
                    >
                      {t("naplLetterOfCertification")}
                    </Button>
                    )}
                  </ButtonGroup>
                </Box>
                )}
                </Box>
              </Box>
            </Box>
          ))}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
          {naplOptions?.rush_order.includes(true) && (
            <Box sx={{ flexBasis: "100%", display: "flex", justifyContent: "flex-end" }}>
              <FormControlLabel
                disabled={naplSubmitting}
                control={<Checkbox checked={naplRushOrder} size="small"
                  onChange={event => setNaplRushOrder(event.target.checked)} />}
                label={<Typography variant="body2">{t("naplPriorityService")}</Typography>}
              />
            </Box>
          )}
          <Button color="error" startIcon={<DeleteOutlinedIcon />} sx={{ mr: "auto" }}
              disabled={naplSubmitting || naplOptionsLoading || naplCartItems.length === 0}
              onClick={() => { setNaplCartItems([]); setNaplError(null); }}>
              {t("naplCartEmpty")}
          </Button>
          <Button variant="contained" onClick={() => void handleNaplSubmit()} disabled={naplSubmitting || naplOptionsLoading || !userId || !authToken || !naplSelectionValid}>
            {naplSubmitting ? <CircularProgress size={18} /> : naplCartCounts.entries === 1
              ? t("naplOrderActionOne")
              : t("naplOrderActionCount").replace("{count}", String(naplCartCounts.entries))}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!naplNotice} autoHideDuration={6000} onClose={() => setNaplNotice(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" onClose={() => setNaplNotice(null)}>{naplNotice}</Alert>
      </Snackbar>
      <Dialog open={!!naplConfirmation} onClose={() => setNaplConfirmation(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{t("naplOrderSubmitted")}</DialogTitle>
        <DialogContent dividers sx={{ display: "grid", gap: 1.5 }}>
          <Alert severity="success">{t("naplCheckEmail")}</Alert>
          <Typography variant="body2">{t("naplOrderFollowup")}</Typography>
          {naplConfirmation && <>
            <Typography variant="subtitle2">{t("naplOrderSummary")}</Typography>
            {naplConfirmation.orderId && <Typography variant="body2">{t("orderId")}: {naplConfirmation.orderId} ({naplConfirmation.items.length} {t("itemId")}{naplConfirmation.items.length === 1 ? "" : "s"})</Typography>}
            {naplConfirmation.rushOrder && <Typography variant="body2">{t("naplPriorityService")}</Typography>}
            {naplConfirmation.items[0]?.options.comment && <Typography variant="body2">{t("naplComment")}: {naplConfirmation.items[0].options.comment}</Typography>}
            <Box sx={{ display: "grid", gap: 1.5 }}>
              {naplConfirmation.items.map(item => (
                <Box key={item.id} sx={{ borderTop: 1, borderColor: "divider", pt: 1, overflowWrap: "anywhere" }}>
                  <Typography variant="subtitle2">{item.label}</Typography>
                  <Typography variant="body2">{t("naplMediaType")}: {naplMediaLabels[item.options.media_type] ?? item.options.media_type}</Typography>
                  {item.options.formats !== undefined && <Typography variant="body2">{t("naplFileFormat")}: {item.options.formats}</Typography>}
                  {item.options.image_resolution !== undefined && <Typography variant="body2">{t("naplImageResolution")}: {item.options.image_resolution}</Typography>}
                  {item.options.flight_line_index_map !== undefined && <Typography variant="body2">{t("naplFlightLineIndexMap")}: {item.options.flight_line_index_map ? t("naplMapYes") ?? "Yes" : t("naplMapNo") ?? "No"}</Typography>}
                  {item.options.calibration_report !== undefined && <Typography variant="body2">{t("naplCalibrationReport")}: {item.options.calibration_report ? t("naplMapYes") ?? "Yes" : t("naplMapNo") ?? "No"}</Typography>}
                  {item.options.letter_of_certification !== undefined && <Typography variant="body2">{t("naplLetterOfCertification")}: {item.options.letter_of_certification ? t("naplMapYes") ?? "Yes" : t("naplMapNo") ?? "No"}</Typography>}
                </Box>
              ))}
            </Box>
            <Box sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: "divider" }}>
              <NaplContactInfo />
            </Box>
          </>}
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={() => setNaplConfirmation(null)}>{t("close")}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!cartError} autoHideDuration={5000} onClose={() => setCartError(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="warning" onClose={() => setCartError(null)}>{cartError}</Alert>
      </Snackbar>

      <Dialog
        open={!!activeMetadata}
        onClose={() => setActiveMetadata(null)}
        maxWidth="md"
        fullWidth
        aria-labelledby="metadata-dialog-title"
        slotProps={compactMobileDrawer ? {
          paper: { sx: { m: 1, width: "calc(100% - 16px)", maxHeight: "calc(100% - 16px)" } },
        } : undefined}
      >
        <DialogPanelHeader id="metadata-dialog-heading">
          <Box component="span" id="metadata-dialog-title">{t("itemMetadata")}</Box>
          <Box sx={{ display: "flex", flexShrink: 0 }}>
            {activeMetadata && <Tooltip title={t("copyStacJsonTooltip")}>
              <IconButton aria-label={t("copyStacJsonAction")} onClick={() => void copyItemSource(activeMetadata)} sx={{ color: "inherit", width: 44, height: 44 }}>
                <ContentCopyIcon />
              </IconButton>
            </Tooltip>}
            <IconButton aria-label={t("close")} onClick={() => setActiveMetadata(null)} sx={{ color: "inherit", width: 44, height: 44 }}>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogPanelHeader>
        <DialogContent dividers sx={compactMobileDrawer ? { px: 2, minHeight: 0 } : undefined}>
          {metadataThumbUrl && activeMetadata && (
            <Box
              component="img"
              src={metadataThumbUrl}
              alt={`${collectionDisplayName(activeMetadata.collection)} - ${activeMetadata.id}`}
              sx={{ display: "block", width: "100%", height: compactMobileDrawer ? 120 : { xs: 180, sm: 240 }, objectFit: "contain", bgcolor: "action.hover", mb: 2 }}
            />
          )}
          <Table size="small" sx={compactMobileDrawer ? {
            display: "block",
            "& .MuiTableBody-root, & .MuiTableRow-root, & .MuiTableCell-root": { display: "block", width: "100%", boxSizing: "border-box" },
            "& .MuiTableRow-root": { borderBottom: 1, borderColor: "divider", py: 0.75 },
            "& .MuiTableCell-root": { border: 0, px: 0, py: 0, overflowWrap: "anywhere" },
            "& .MuiTableCell-root:first-of-type": { color: "text.secondary", fontSize: "0.75rem" },
          } : undefined}>
            <TableBody>
              {activeMetadata && <>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ fontWeight: "bold" }}>{t("uuid")}</TableCell>
                  <TableCell>{activeMetadata.id}</TableCell>
                </TableRow>
                {activeMetadata.links.find(link => link.rel === "self") && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: "bold" }}>{t("stacPage")}</TableCell>
                    <TableCell>
                      <Link
                        href={activeMetadata.links.find(link => link.rel === "self")?.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("stacPage")}
                      </Link>
                    </TableCell>
                  </TableRow>
                )}
                {Object.entries(activeMetadata.properties).map(([k, v]) => (
                  <TableRow key={k}>
                    <TableCell component="th" scope="row" sx={{ fontWeight: "bold" }}>{getMetadataLabel(k, language === 'fr')}</TableCell>
                    <TableCell>{String(v)}</TableCell>
                  </TableRow>
                ))}
              </>}
            </TableBody>
          </Table>
        </DialogContent>
        {showMetadataOrderActions && <DialogActions sx={compactMobileDrawer ? {
          display: "flex", flexDirection: "column", alignItems: "stretch", gap: 1, p: 1.5,
          "& > :not(style) ~ :not(style)": { ml: 0 },
        } : { justifyContent: "center" }}>
          {activeMetadata && showMetadataOrderActions && (compactMobileDrawer
            ? <Box sx={{
              display: "flex", flexWrap: "wrap", gap: 1,
              "& > .MuiButton-root, & > span": { flex: "1 1 120px", minWidth: 0 },
              "& > span > .MuiButton-root": { width: "100%" },
              "& .MuiButton-root": { minHeight: 44, textTransform: "none" },
              "& > .MuiIconButton-root": { width: 44, height: 44 },
            }}>{renderOrderActions(activeMetadata)}</Box>
            : renderOrderActions(activeMetadata))}
        </DialogActions>}
      </Dialog>
      <Menu open={!!exportMenuEl} anchorEl={exportMenuEl} onClose={() => setExportMenuEl(null)}>
        <MenuItem onClick={() => {
          handleExportAsGeoJSON();
          setExportMenuEl(null);
        }}>
          <ListItemText>{t("exportAsGeoJSON")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => {
          handleExportAsCSV();
          setExportMenuEl(null);
        }}>
          <ListItemText>{t("exportAsCSV")}</ListItemText>
        </MenuItem>
      </Menu>
      <Snackbar open={exportError} autoHideDuration={5000} onClose={() => setExportError(false)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" onClose={() => setExportError(false)}>{t("errorExportResults")}</Alert>
      </Snackbar>
      <Snackbar open={!!sourceCopyNotice} autoHideDuration={4000} onClose={() => setSourceCopyNotice(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={sourceCopyNotice === "success" ? "success" : "error"} onClose={() => setSourceCopyNotice(null)}>
          {sourceCopyNotice === "success" ? t("stacJsonCopied") : t("stacJsonCopyFailed")}
        </Alert>
      </Snackbar>
      {mapActionTarget && mapActionTarget.id === focusedItem && (() => {
        const item = results.find(result => result.id === mapActionTarget.id);
        if (!item) return null;
        const thumbUrl = buildThumbUrl(item);
        const isThumbnailActive = Boolean(activeThumbnails[item.id]);
        const thumbnailLabel = t(isThumbnailActive ? "hideMapHover" : "showMapHover");
        const mapContainer = mapActionTarget.element.closest<HTMLElement>(".leaflet-container");
        const tooltipSlotProps = mapContainer ? mapTooltipSlotProps(mapContainer) : undefined;
        return createPortal(
          <Box onMouseDown={event => event.stopPropagation()} onTouchStart={event => event.stopPropagation()}
            onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
            sx={{ display: "flex", alignItems: "center" }}>
            <Tooltip title={t("metadataHover")} slotProps={tooltipSlotProps}>
              <IconButton size="small" aria-label={t("metadataHover")} onClick={() => setActiveMetadata(item)}>
                <InfoOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {renderOrderActions(item, true, tooltipSlotProps)}
            <Tooltip title={thumbnailLabel} slotProps={tooltipSlotProps}>
              <span>
                <IconButton size="small" disabled={!thumbUrl} color={isThumbnailActive ? "success" : "default"}
                  aria-label={thumbnailLabel} aria-pressed={isThumbnailActive}
                  onClick={() => toggleThumbnailAndZoom(item, thumbUrl)}>
                  {isThumbnailActive ? <ImageIcon fontSize="small" /> : <ImageOutlinedIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
          </Box>, mapActionTarget.element,
        );
      })()}
    </Box>
  );
}
