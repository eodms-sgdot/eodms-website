import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Alert, Badge, Box, Button, ButtonGroup, CircularProgress, Dialog, DialogContent, DialogActions,
  IconButton, Link, Menu, MenuItem, Snackbar, Table, TableBody, TableCell, TableRow,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import DownloadDoneIcon from '@mui/icons-material/DownloadDone';
import DownloadingSharpIcon from '@mui/icons-material/DownloadingSharp';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import ImageIcon from '@mui/icons-material/Image';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import ReplayIcon from '@mui/icons-material/Replay';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import TableRowsIcon from '@mui/icons-material/TableRows';
import ViewAgendaIcon from '@mui/icons-material/ViewAgenda';
import type { TooltipProps } from '@mui/material';
import { AppContext } from '../AppContext';
import { appDesign } from '../theme';
import type { STACCollection, STACItem } from '../types';
import { getEodmsCollectionNameOverride } from '../utils/CollectionDisplayName';
import { getThumbnailUrl } from '../utils/ItemLink';
import { getDirectAssets } from '../utils/DirectAssets';
import { mapTooltipSlotProps } from '../utils/MapTooltip';
import { getNaplMetadataLabel } from '../utils/QueryableFilterUtils';
import { stackBeamModes, type InsarResults as InsarResultData } from '../utils/InsarPairs';
import AssetDownloadButton from './AssetDownloadButton';
import InsarStacksResults from './InsarStacksResults';
import ItemMetadataRows from './ItemMetadataRows';
import PanelHeader, { DialogPanelHeader } from './PanelHeader';

interface InsarStacksResultsPanelProps {
  results: STACItem[];
  collections: STACCollection[];
  pairResults: InsarResultData | null;
  busy: boolean;
  progress: number;
  error: string | null;
  open: boolean;
  compactMobileDrawer: boolean;
  selected: ReadonlySet<string>;
  focusedItem: string | null;
  hoveredItem: string | null;
  mapActionTarget?: { id: string; element: HTMLElement } | null;
  activeThumbnails: Record<string, string>;
  onClose: () => void;
  onClear: () => void;
  onCancel: () => void;
  onSelect: (item: STACItem) => void;
  onSelectPage: (items: STACItem[], selected: boolean) => void;
  onClearCart: () => void;
  onZoom: (item: STACItem) => void;
  onHoverItem: (id: string | null) => void;
  onToggleThumbnail: (id: string, url: string | undefined) => void;
  onRemovePageThumbnails: (items: STACItem[]) => void;
}

function downloadFile(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function openAvailableDownload(downloadUrl: string | undefined) {
  const expires = downloadUrl ? new URL(downloadUrl).searchParams.get('Expires') : null;
  const expiresAt = Number(expires) * 1000;
  if (!downloadUrl || !expires || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) return false;
  window.open(downloadUrl, '_blank', 'noopener,noreferrer');
  return true;
}

export default function InsarStacksResultsPanel({
  results, collections, pairResults, busy, progress, error, open, compactMobileDrawer, selected,
  focusedItem, hoveredItem, mapActionTarget, activeThumbnails, onClose, onClear, onCancel, onSelect,
  onSelectPage, onClearCart, onZoom, onHoverItem, onToggleThumbnail, onRemovePageThumbnails,
}: InsarStacksResultsPanelProps) {
  const { t, language, stacEndpoint, username, orders, isOrderingSupported, triggerNewOrder, expireOrder } = useContext(AppContext)!;
  const theme = useTheme();
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [expandedResult, setExpandedResult] = useState<InsarResultData | null>(null);
  const expanded = !!pairResults && !busy && expandedResult === pairResults;
  const [metadata, setMetadata] = useState<STACItem | null>(null);
  const [exportMenu, setExportMenu] = useState<HTMLElement | null>(null);
  const [notice, setNotice] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [downloadedOrders, setDownloadedOrders] = useState<Set<string>>(() => new Set());
  const [cartBusy, setCartBusy] = useState(false);
  const cartItems = results.filter(item => selected.has(item.id));
  const collectionName = (id: string) => {
    const collection = collections.find(entry => entry.id === id);
    return getEodmsCollectionNameOverride(collection ?? { id }) ?? id;
  };
  const thumbnailUrl = (item: STACItem) => getThumbnailUrl(item, stacEndpoint);
  const toggleThumbnail = (item: STACItem, url: string | undefined) => {
    if (!activeThumbnails[item.id]) onZoom(item);
    onToggleThumbnail(item.id, url);
  };
  const showError = (message: string) => setNotice({ severity: 'error', message });

  useEffect(() => {
    if (!open || !focusedItem) return;
    const element = document.getElementById(`result-card-${focusedItem}`) ?? document.getElementById(`result-row-${focusedItem}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [open, focusedItem, view, expanded]);

  const createOrder = async (item: STACItem) => {
    setLoading(previous => ({ ...previous, [item.id]: true }));
    try {
      const order = await triggerNewOrder([item.id], [String(item.properties.order_key ?? '')], item.collection);
      if (!order || order.status === 'Failed') {
        showError(t('errorOrderSubmitFailed'));
        return false;
      }
      return true;
    } catch (orderError) {
      console.error('Order submission error:', orderError);
      showError(t('errorOrderSubmitFailed'));
      return false;
    } finally {
      setLoading(previous => ({ ...previous, [item.id]: false }));
    }
  };
  const openOrder = async (orderId: string, downloadUrl?: string) => {
    try {
      if (openAvailableDownload(downloadUrl)) {
        setDownloadedOrders(previous => new Set([...previous, orderId]));
        return true;
      }
      await expireOrder(orderId);
      showError(t('insarDownloadExpired'));
      return false;
    } catch (orderError) {
      console.error('Order download error:', orderError);
      showError(t('errorOrderSubmitFailed'));
      return false;
    }
  };
  const cancelOrder = async (orderId: string) => {
    try {
      await expireOrder(orderId);
    } catch (orderError) {
      console.error('Order cancellation error:', orderError);
      showError(t('errorOrderSubmitFailed'));
    }
  };
  const renderActions = (item: STACItem, tooltipSlotProps?: TooltipProps['slotProps']) => {
    const assets = item.assets.product ? [] : getDirectAssets(item);
    const product = item.assets.product;
    const order = orders.find(entry => entry.itemIds?.includes(item.id));
    let action = null;
    if (isOrderingSupported && product) {
      if (product.href && !product['auth:refs']?.length) {
        action = <Tooltip title={t('download')} slotProps={tooltipSlotProps}>
          <IconButton size="small" color="success" aria-label={t('download')} href={product.href} target="_blank" rel="noopener noreferrer">
            <DownloadIcon fontSize="small" />
          </IconButton>
        </Tooltip>;
      } else if (!username) {
        action = <Tooltip title={t('loginToOrder')} slotProps={tooltipSlotProps}>
          <span><IconButton size="small" disabled aria-label={t('orderZip')}><DownloadingSharpIcon fontSize="small" /></IconButton></span>
        </Tooltip>;
      } else if (!order || order.status === 'Failed') {
        const label = order ? t('retryOrder') : t('orderZip');
        const tooltip = order ? `${label} - ${order.error || order.message || order.serverStatus || order.status}` : label;
        action = <Tooltip title={tooltip} slotProps={tooltipSlotProps}>
          <span><IconButton size="small" disabled={loading[item.id]} aria-label={label}
            color={order ? 'error' : 'primary'} onClick={() => void createOrder(item)}>
            {loading[item.id] ? <CircularProgress size={18} /> : order ? <ReplayIcon fontSize="small" /> : <DownloadingSharpIcon fontSize="small" />}
          </IconButton></span>
        </Tooltip>;
      } else if (order.status === 'Available') {
        action = <Tooltip title={t(downloadedOrders.has(order.orderId) ? 'downloadAgain' : 'download')} slotProps={tooltipSlotProps}>
          <IconButton size="small" color="success" aria-label={t('download')} onClick={() => void openOrder(order.orderId, order.downloadUrl)}>
            {downloadedOrders.has(order.orderId) ? <DownloadDoneIcon fontSize="small" /> : <DownloadIcon fontSize="small" />}
          </IconButton>
        </Tooltip>;
      } else {
        action = <>
          <Tooltip title={`${t('preparingHover')} ${t('currentStatus')}: ${order.serverStatus ?? order.status}`} slotProps={tooltipSlotProps}>
            <Box component="span" role="img" aria-label={t('preparing')}
              sx={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30 }}>
              <CircularProgress size={28} thickness={3} color="warning" sx={{ position: 'absolute' }} />
              <HourglassEmptyIcon color="warning" sx={{ fontSize: 16 }} />
            </Box>
          </Tooltip>
          <Tooltip title={t('cancelPreparing')} slotProps={tooltipSlotProps}>
            <IconButton size="small" aria-label={t('cancelPreparing')} onClick={() => void cancelOrder(order.orderId)}><CloseIcon fontSize="small" /></IconButton>
          </Tooltip>
        </>;
      }
    }
    return <>
      {assets.length > 0 && <AssetDownloadButton assets={assets} compact bulkActions tooltipSlotProps={tooltipSlotProps} />}
      {action}
    </>;
  };
  const downloadCart = async () => {
    setCartBusy(true);
    let handled = 0;
    let failed = false;
    try {
      for (const item of cartItems) {
        const product = item.assets.product;
        if (!isOrderingSupported || !product) continue;
        if (product.href && !product['auth:refs']?.length) {
          window.open(product.href, '_blank', 'noopener,noreferrer');
          handled += 1;
          continue;
        }
        if (!username) continue;
        const order = orders.find(entry => entry.itemIds?.includes(item.id));
        if (order?.status === 'Available') {
          if (await openOrder(order.orderId, order.downloadUrl)) handled += 1;
          else failed = true;
        } else if (!order || order.status === 'Failed') {
          if (await createOrder(item)) handled += 1;
          else failed = true;
        }
      }
      if (handled === 0 && !failed) showError(t('cartNothingToDownload'));
      else if (!failed) onClearCart();
    } finally {
      setCartBusy(false);
    }
  };
  const exportResults = (format: 'json' | 'csv') => {
    setExportMenu(null);
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      if (format === 'json') {
        downloadFile(JSON.stringify({ type: 'FeatureCollection', features: results }, null, 2),
          `eodms-RCMImageProducts-${results.length}-${timestamp}.json`, 'application/geo+json;charset=utf-8');
      } else {
        const keys = [...new Set(results.flatMap(item => Object.keys(item.properties)))].sort();
        const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const rows = [
          ['id', 'collection', 'geometry_type', ...keys],
          ...results.map(item => [item.id, item.collection, item.geometry?.type ?? '', ...keys.map(key => item.properties[key])]),
        ];
        downloadFile(rows.map(row => row.map(quote).join(',')).join('\n'),
          `eodms-RCMImageProducts-${results.length}-${timestamp}.csv`, 'text/csv;charset=utf-8');
      }
    } catch (exportError) {
      console.error('Export failed:', exportError);
      showError(t('errorExportResults'));
    }
  };
  const exportStacks = () => {
    if (!pairResults) return;
    try {
      const quote = (value: string | number) => {
        const text = String(value);
        const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const rows = [
        ['stack', 'image_count', 'first_date', 'last_date', 'beam_mode', 'beam_mnemonic', 'polarizations', 'relative_orbit', 'orbit_direction', 'satellite', 'product_ids'],
        ...pairResults.stacks.map((stack, index) => [
          index + 1, stack.items.length, String(stack.items[0].properties.datetime),
          String(stack.items[stack.items.length - 1].properties.datetime), stackBeamModes(stack).join('; '), stack.beam,
          stack.polarizations.join('; '), stack.orbit, String(stack.items[0].properties['sat:orbit_state']),
          stack.satellite, stack.items.map(item => item.id).join('; '),
        ]),
      ];
      downloadFile(rows.map(row => row.map(quote).join(',')).join('\n'), 'insarstacks.csv', 'text/csv;charset=utf-8');
    } catch (exportError) {
      console.error('Stack export failed:', exportError);
      showError(t('errorExportResults'));
    }
  };
  const copyMetadata = async (item: STACItem) => {
    try {
      const json = JSON.stringify(item, null, 2);
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        const textArea = document.createElement('textarea');
        textArea.value = json;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        try {
          textArea.focus();
          textArea.select();
          if (!document.execCommand('copy')) throw new Error('Clipboard copy failed');
        } finally {
          textArea.remove();
        }
      }
      setNotice({ severity: 'success', message: t('stacJsonCopied') });
    } catch (copyError) {
      console.error('Copy failed:', copyError);
      showError(t('stacJsonCopyFailed'));
    }
  };
  const cartLoginBlocked = !username && cartItems.some(item => item.assets.product
    && (!item.assets.product.href || !!item.assets.product['auth:refs']?.length));
  const mapItem = mapActionTarget?.id === focusedItem ? results.find(item => item.id === focusedItem) : undefined;
  const mapContainer = mapActionTarget?.element.closest<HTMLElement>('.leaflet-container');
  const tooltipProps = mapContainer ? mapTooltipSlotProps(mapContainer) : undefined;

  return <Box id="results-panel" sx={{ height: '100%', display: 'flex', flexDirection: 'column',
    ...(compactMobileDrawer && { '@media (max-height: 500px)': { overflowY: 'auto', '& > *': { flexShrink: 0 } } }) }}>
    <PanelHeader compactMobileDrawer={compactMobileDrawer}>
      <Typography variant="h6">{t('results')}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <ToggleButtonGroup exclusive size="small" value={view} disabled={busy || !pairResults?.stacks.length}
          onChange={(_, next: 'cards' | 'table' | null) => { if (next === 'cards' || next === 'table') setView(next); }}
          sx={{ '& .MuiToggleButton-root': { color: 'inherit', borderColor: alpha(theme.palette.primary.contrastText, 0.5), py: 0.25 },
            '& .Mui-selected': { bgcolor: `${alpha(theme.palette.primary.contrastText, 0.25)} !important` },
            '& .MuiToggleButton-root.Mui-disabled': { color: 'inherit', opacity: 0.45 } }}>
          <ToggleButton value="cards" aria-label={t('cardView')}><Tooltip title={t('cardView')}><ViewAgendaIcon fontSize="small" /></Tooltip></ToggleButton>
          <ToggleButton value="table" aria-label={t('tableView')}><Tooltip title={t('tableView')}><TableRowsIcon fontSize="small" /></Tooltip></ToggleButton>
          <ToggleButton value="expand" aria-label={t('expandResultsTable')} aria-pressed={undefined}
            onClick={event => { event.preventDefault(); if (pairResults) setExpandedResult(pairResults); }}>
            <Tooltip title={t('expandResultsTable')}><OpenInFullIcon fontSize="small" /></Tooltip>
          </ToggleButton>
          <ToggleButton value="clear" aria-label={t('clearResultsHover')} aria-pressed={undefined}
            onClick={event => { event.preventDefault(); onClear(); }}><Tooltip title={t('clearResultsHover')}><DeleteOutlinedIcon fontSize="small" /></Tooltip></ToggleButton>
        </ToggleButtonGroup>
        <IconButton aria-label={t('close')} onClick={onClose} size="small" sx={{ color: 'inherit' }}><CloseIcon /></IconButton>
      </Box>
    </PanelHeader>
    {cartItems.length > 0 && <Box sx={{ px: 2, py: 0.5, display: 'flex', alignItems: 'center', gap: 1,
      bgcolor: alpha(theme.palette.primary.main, 0.08), borderBottom: 1, borderColor: 'divider' }}>
      <Tooltip title={`${t('cart')} (${cartItems.length})`}><Badge badgeContent={cartItems.length} color="secondary" max={99} sx={{ mr: 1 }}>
        <ShoppingCartIcon fontSize="small" color="primary" />
      </Badge></Tooltip>
      <ButtonGroup size="small" variant="outlined" sx={{ '& .MuiButtonGroup-grouped': { minWidth: appDesign.controlSize, px: 0.5, py: 0.5 } }}>
        <Tooltip title={cartLoginBlocked ? t('loginToOrder') : t('downloadCartHover')}><span>
          <Button aria-label={t('download')} disabled={cartBusy || cartLoginBlocked} onClick={() => void downloadCart()}>
            {cartBusy ? <CircularProgress size={20} /> : <DownloadIcon fontSize="small" />}
          </Button>
        </span></Tooltip>
      </ButtonGroup>
      <Button size="small" onClick={onClearCart} sx={{ ml: 'auto' }}>{t('clear')}</Button>
    </Box>}
    <Box sx={{ overflowY: 'auto', flexGrow: 1,
      ...(compactMobileDrawer && { '@media (max-height: 500px)': { overflowY: 'visible', flexGrow: 0 } }) }}>
      <InsarStacksResults key={pairResults ? 'complete' : 'pending'} results={pairResults} busy={busy} progress={progress} error={error}
        view={view} expanded={expanded} onCloseExpanded={() => setExpandedResult(null)} selected={selected}
        onSelect={onSelect} onSelectPage={onSelectPage} onMetadata={setMetadata} onCancel={onCancel} onZoom={onZoom}
        hoveredItem={hoveredItem} focusedItem={focusedItem} onHoverItem={onHoverItem} activeThumbnails={activeThumbnails}
        onToggleThumbnail={toggleThumbnail} onRemovePageThumbnails={onRemovePageThumbnails} thumbnailUrl={thumbnailUrl}
        collectionName={collectionName} renderActions={item => renderActions(item)} compactMobileDrawer={compactMobileDrawer}
        onExport={setExportMenu} onExportStacks={exportStacks} />
    </Box>
    <Dialog open={!!metadata} onClose={() => setMetadata(null)} maxWidth="md" fullWidth aria-labelledby="insarstacks-metadata-title">
      <DialogPanelHeader id="insarstacks-metadata-heading">
        <Box component="span" id="insarstacks-metadata-title">{t('itemMetadata')}</Box>
        <Box sx={{ display: 'flex' }}>
          {metadata && <Tooltip title={t('copyStacJsonTooltip')}><IconButton aria-label={t('copyStacJsonAction')}
            onClick={() => void copyMetadata(metadata)} sx={{ color: 'inherit', width: 44, height: 44 }}><ContentCopyIcon /></IconButton></Tooltip>}
          <IconButton aria-label={t('close')} onClick={() => setMetadata(null)} sx={{ color: 'inherit', width: 44, height: 44 }}><CloseIcon /></IconButton>
        </Box>
      </DialogPanelHeader>
      <DialogContent dividers sx={compactMobileDrawer ? { px: 2, minHeight: 0 } : undefined}>
        {metadata && <>
          {thumbnailUrl(metadata) && <Box component="img" src={thumbnailUrl(metadata)} alt={`${collectionName(metadata.collection)} - ${metadata.id}`}
            sx={{ display: 'block', width: '100%', height: compactMobileDrawer ? 120 : { xs: 180, sm: 240 }, objectFit: 'contain', bgcolor: 'action.hover', mb: 2 }} />}
          <Table size="small" sx={compactMobileDrawer ? {
            display: 'block',
            '& .MuiTableBody-root, & .MuiTableRow-root, & .MuiTableCell-root': { display: 'block', width: '100%', boxSizing: 'border-box' },
            '& .MuiTableRow-root': { borderBottom: 1, borderColor: 'divider', py: 0.75 },
            '& .MuiTableCell-root': { border: 0, px: 0, py: 0, overflowWrap: 'anywhere' },
            '& .MuiTableCell-root:first-of-type': { color: 'text.secondary', fontSize: '0.75rem' },
          } : undefined}><TableBody>
            <TableRow><TableCell component="th" scope="row">{t('uuid')}</TableCell><TableCell>{metadata.id}</TableCell></TableRow>
            {metadata.links.find(link => link.rel === 'self') && <TableRow>
              <TableCell component="th" scope="row">{t('stacPage')}</TableCell>
              <TableCell><Link href={metadata.links.find(link => link.rel === 'self')?.href} target="_blank" rel="noopener noreferrer">{t('stacPage')}</Link></TableCell>
            </TableRow>}
            <ItemMetadataRows item={metadata} getLabel={key => getNaplMetadataLabel(key, language === 'fr' ? 'fr' : 'en')} originalMetadataLabel={t('originalMetadata')} />
          </TableBody></Table>
        </>}
      </DialogContent>
      {metadata && <DialogActions>{renderActions(metadata)}</DialogActions>}
    </Dialog>
    <Menu open={!!exportMenu} anchorEl={exportMenu} onClose={() => setExportMenu(null)}>
      <MenuItem onClick={() => exportResults('json')}>{t('exportAsGeoJSON')}</MenuItem>
      <MenuItem onClick={() => exportResults('csv')}>{t('exportAsCSV')}</MenuItem>
    </Menu>
    <Snackbar open={!!notice} autoHideDuration={5000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      {notice ? <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert> : undefined}
    </Snackbar>
    {mapItem && mapActionTarget && createPortal(
      <Box onMouseDown={event => event.stopPropagation()} onTouchStart={event => event.stopPropagation()}
        onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} sx={{ display: 'flex', alignItems: 'center' }}>
        <Tooltip title={t('metadataHover')} slotProps={tooltipProps}><IconButton size="small" aria-label={t('metadataHover')}
          onClick={() => setMetadata(mapItem)}><InfoOutlinedIcon fontSize="small" /></IconButton></Tooltip>
        {renderActions(mapItem, tooltipProps)}
        <Tooltip title={t(activeThumbnails[mapItem.id] ? 'hideMapHover' : 'showMapHover')} slotProps={tooltipProps}><span>
          <IconButton size="small" disabled={!thumbnailUrl(mapItem)} color={activeThumbnails[mapItem.id] ? 'success' : 'default'}
            aria-label={t(activeThumbnails[mapItem.id] ? 'hideMapHover' : 'showMapHover')} aria-pressed={!!activeThumbnails[mapItem.id]}
            onClick={() => toggleThumbnail(mapItem, thumbnailUrl(mapItem))}>
            {activeThumbnails[mapItem.id] ? <ImageIcon fontSize="small" /> : <ImageOutlinedIcon fontSize="small" />}
          </IconButton>
        </span></Tooltip>
      </Box>, mapActionTarget.element)}
  </Box>;
}
