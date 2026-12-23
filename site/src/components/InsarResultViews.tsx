import { Fragment, useContext, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import {
  Box, Card, CardActionArea, CardActions, CardContent, CardMedia, Checkbox, FormControlLabel, IconButton,
  Link, ListItemText, Menu, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel,
  Tooltip, Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import HideImageIcon from '@mui/icons-material/HideImage';
import ImageIcon from '@mui/icons-material/Image';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import { AppContext } from '../AppContext';
import { getHighlightColor } from '../theme';
import type { STACItem } from '../types';
import type { InsarPair } from '../utils/InsarPairs';
import { getNaplItemLabel } from '../utils/NaplCart';
import { getNaplMetadataLabel } from '../utils/QueryableFilterUtils';

export interface InsarViewProps {
  pairs: InsarPair[];
  selected: ReadonlySet<string>;
  onSelect: (pair: InsarPair, selected: boolean) => void;
  onSelectPage: (items: STACItem[], selected: boolean) => void;
  onMetadata: (item: STACItem) => void;
  onZoom: (item: STACItem) => void;
  hoveredItem: string | null;
  focusedItem: string | null;
  onHoverItem: (id: string | null) => void;
  activeThumbnails: Record<string, string>;
  onToggleThumbnail: (item: STACItem, url: string | undefined) => void;
  onRemovePageThumbnails: (items: STACItem[]) => void;
  thumbnailUrl: (item: STACItem) => string | undefined;
  collectionName: (id: string) => string;
  renderActions: (item: STACItem) => ReactNode;
  compactMobileDrawer: boolean;
}

const pairKey = (pair: InsarPair) => JSON.stringify([pair.first.id, pair.second.id]);
const pageItems = (pairs: InsarPair[]) => [...new Map(
  pairs.flatMap(pair => [pair.first, pair.second]).map(item => [item.id, item]),
).values()];
const formatValue = (key: string, value: unknown) => {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(entry => typeof entry === 'object' ? JSON.stringify(entry) : String(entry)).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  return /datetime$|^created$|^updated$/.test(key) ? text.slice(0, 16).replace('T', ' ') : text;
};

function PairCaption({ pair }: { pair: InsarPair }) {
  const { t } = useContext(AppContext)!;
  return <Typography variant="caption" color="text.secondary">
    {pair.satellite} · {t('insarOrbit')} {pair.orbit} · {pair.beam} · {pair.polarizations.join(', ')}
    {' · '}{t('insarPairDetails').replace('{overlap}', pair.overlap.toFixed(1)).replace('{days}', pair.days.toFixed(1))}
  </Typography>;
}

function PairCheckbox({ pair, item, selected, onSelect, floating = false }: Pick<InsarViewProps, 'selected' | 'onSelect'> & {
  pair: InsarPair; item: STACItem; floating?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const theme = useTheme();
  const checked = selected.has(pair.first.id) && selected.has(pair.second.id);
  const partial = !checked && (selected.has(pair.first.id) || selected.has(pair.second.id));
  return <Checkbox size="small" checked={checked} indeterminate={partial} onChange={() => onSelect(pair, !checked)}
    slotProps={{ input: { 'aria-label': t('insarSelectSibling').replace('{product}', getNaplItemLabel(item)) } }}
    sx={floating ? {
      position: 'absolute', top: 6, right: 6, zIndex: 2, width: 32, height: 32, p: 0.5, borderRadius: 1,
      bgcolor: alpha(theme.palette.background.paper, 0.94), '&:hover': { bgcolor: 'background.paper' },
      '&.Mui-checked': { color: getHighlightColor(theme.palette.mode) },
    } : { p: 0.25, '&.Mui-checked': { color: getHighlightColor(theme.palette.mode) } }} />;
}

function PageControls({ pairs, selected, onSelectPage, activeThumbnails, onRemovePageThumbnails }: InsarViewProps) {
  const { t } = useContext(AppContext)!;
  const items = pageItems(pairs);
  const count = items.filter(item => selected.has(item.id)).length;
  return <Box sx={{ display: 'flex', alignItems: 'center', borderBottom: 1, borderColor: 'divider', mb: 1 }}>
    <FormControlLabel sx={{ mr: 'auto', '& .MuiFormControlLabel-label': { fontSize: 12 } }}
      control={<Checkbox size="small" checked={items.length > 0 && count === items.length}
        indeterminate={count > 0 && count < items.length} onChange={(_, checked) => onSelectPage(items, checked)}
        slotProps={{ input: { 'aria-label': t('selectAllOnPage') } }} />}
      label={t('selectAllOnPage')} />
    {items.some(item => activeThumbnails[item.id]) && <Tooltip title={t('removePageThumbnails')}>
      <IconButton size="small" aria-label={t('removePageThumbnails')} onClick={() => onRemovePageThumbnails(items)}>
        <HideImageIcon fontSize="small" />
      </IconButton>
    </Tooltip>}
  </Box>;
}

const activationHandlers = (item: STACItem, onZoom: InsarViewProps['onZoom']) => ({
  tabIndex: 0,
  onClick: (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element
      && event.target.closest('button, a, input, select, textarea, label, [role="button"], [role="checkbox"], [role="menuitem"]')) return;
    onZoom(item);
  },
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onZoom(item);
  },
});

export function InsarCards(props: InsarViewProps) {
  const { pairs, selected, onSelect, onMetadata, onZoom, hoveredItem, focusedItem, onHoverItem,
    activeThumbnails, onToggleThumbnail, thumbnailUrl, collectionName, renderActions } = props;
  const { t } = useContext(AppContext)!;
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  const seen = new Set<string>();
  return <>
    {pairs.length > 0 && <PageControls {...props} />}
    {pairs.map(pair => <Box key={pairKey(pair)} sx={{ mb: 2 }}>
      <PairCaption pair={pair} />
      <Box sx={{ ml: 0.5, pl: 1, borderLeft: 2, borderColor: 'primary.main', position: 'relative',
        '&::before, &::after': { content: '""', position: 'absolute', left: 0, width: 8, borderTop: 2, borderColor: 'primary.main' },
        '&::before': { top: 0 }, '&::after': { bottom: 0 } }}>
        {[pair.first, pair.second].map(item => {
          const firstOccurrence = !seen.has(item.id);
          seen.add(item.id);
          const isSelected = selected.has(item.id);
          const isFocused = focusedItem === item.id;
          const isHovered = hoveredItem === item.id;
          const isThumbnailActive = !!activeThumbnails[item.id];
          const color = isSelected ? highlightColor : brandColor;
          const url = thumbnailUrl(item);
          const label = getNaplItemLabel(item);
          const collection = collectionName(item.collection);
          const datetime = formatValue('datetime', item.properties.datetime);
          return <Card key={item.id} id={firstOccurrence ? `result-card-${item.id}` : undefined}
            {...activationHandlers(item, onZoom)} aria-label={`${t('zoomHover')} - ${label}`}
            onMouseEnter={() => onHoverItem(item.id)} onMouseLeave={() => onHoverItem(null)}
            sx={{ mb: 1, cursor: 'pointer', position: 'relative', borderRadius: 0, borderLeft: `4px solid ${color}`,
              '&:focus-visible': { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
              bgcolor: isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12) : 'background.paper',
              outline: isSelected || isFocused ? `2px solid ${brandColor}` : undefined, outlineOffset: -2,
              boxShadow: isHovered && !isSelected ? `0 0 0 2px ${alpha(color, 0.6)}` : undefined }}>
            <PairCheckbox pair={pair} item={item} selected={selected} onSelect={onSelect} floating />
            <Tooltip title={isThumbnailActive ? t('hideMapHover') : t('showMapHover')}>
              <CardActionArea disabled={!url} onClick={() => onToggleThumbnail(item, url)}
                sx={{ outline: isThumbnailActive ? '3px solid' : 'none', outlineColor: 'success.main', outlineOffset: '-3px' }}>
                <CardMedia component="img" height="100" image={url} sx={{ bgcolor: 'black' }} />
              </CardActionArea>
            </Tooltip>
            <CardContent sx={{ p: 1, '&:last-child': { pb: 1 }, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flex: '1 1 0', minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" component="div" noWrap title={collection}>{collection}</Typography>
                <Tooltip title={`${collection} - ${label} - ${t('metadataHover')}`}>
                  <Link component="button" variant="body2" aria-label={`${collection} - ${label}`} onClick={() => onMetadata(item)}
                    sx={{ display: 'block', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      textAlign: 'left', ...(isSelected && { color: highlightColor, textDecorationColor: highlightColor }) }}>{label}</Link>
                </Tooltip>
                {datetime && <Typography variant="caption" color="text.secondary" component="div" noWrap
                  title={String(item.properties.datetime)}>{datetime}</Typography>}
              </Box>
              <CardActions disableSpacing sx={{ p: 0, gap: 0.25, flexShrink: 0, maxWidth: '50%', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {renderActions(item)}
              </CardActions>
            </CardContent>
          </Card>;
        })}
      </Box>
    </Box>)}
  </>;
}

export function InsarTable(props: InsarViewProps & {
  allPairs: InsarPair[];
  sort: { key: string | null; dir: 'asc' | 'desc' };
  onSort: (key: string) => void;
}) {
  const { pairs, allPairs, selected, onSelect, onMetadata, onZoom, hoveredItem, focusedItem, onHoverItem,
    activeThumbnails, onToggleThumbnail, thumbnailUrl, collectionName, renderActions, sort, onSort } = props;
  const { t, language } = useContext(AppContext)!;
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const keys = [...new Set(pageItems(allPairs).flatMap(item => Object.keys(item.properties ?? {})))]
    .filter(key => key !== 'datetime' && key !== 'schemas' && key !== 'auth:schemes').sort();
  const visible = keys.filter(key => !hiddenColumns.includes(key));
  const hasDate = pageItems(allPairs).some(item => Object.hasOwn(item.properties ?? {}, 'datetime'));
  const label = (key: string) => getNaplMetadataLabel(key, language === 'fr' ? 'fr' : 'en');
  const sortCell = (key: string, text: string) => <TableCell key={key} sortDirection={sort.key === key ? sort.dir : false}>
    <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : 'asc'} onClick={() => onSort(key)}>
      {text}
    </TableSortLabel>
  </TableCell>;
  const seen = new Set<string>();
  return <>
    {pairs.length > 0 && <PageControls {...props} />}
    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
      <Tooltip title={t('columns')}><IconButton size="small" aria-label={t('columns')} aria-haspopup="menu"
        aria-expanded={!!menu} onClick={event => setMenu(event.currentTarget)}><ViewColumnIcon fontSize="small" /></IconButton></Tooltip>
      <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { maxHeight: 360 } } }}>
        {keys.map(key => <MenuItem key={key} dense onClick={() => setHiddenColumns(previous =>
          previous.includes(key) ? previous.filter(entry => entry !== key) : [...previous, key])}>
          <Checkbox size="small" edge="start" checked={!hiddenColumns.includes(key)} tabIndex={-1} disableRipple />
          <ListItemText primary={label(key)} secondary={label(key) === key ? undefined : key} />
        </MenuItem>)}
        <MenuItem dense onClick={() => { setHiddenColumns([]); setMenu(null); }}>{t('resetColumns')}</MenuItem>
      </Menu>
    </Box>
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small" stickyHeader sx={{ '& td, & th': { whiteSpace: 'nowrap', py: 0.25, px: 0.75 } }}>
        <TableHead><TableRow>
          <TableCell padding="checkbox" /><TableCell padding="checkbox" /><TableCell padding="checkbox" aria-label={t('actions')} />
          {hasDate && sortCell('datetime', label('datetime'))}
          {sortCell('id', label('order_key'))}
          {visible.map(key => sortCell(key, label(key === 'order_key' ? 'order_key_value' : key)))}
        </TableRow></TableHead>
        <TableBody>{pairs.map(pair => <Fragment key={pairKey(pair)}>
          <TableRow><TableCell colSpan={3 + Number(hasDate) + 1 + visible.length}
            sx={{ borderLeft: 4, borderColor: 'primary.main', whiteSpace: 'normal !important' }}>
            <PairCaption pair={pair} />
          </TableCell></TableRow>
          {[pair.first, pair.second].map(item => {
            const firstOccurrence = !seen.has(item.id);
            seen.add(item.id);
            const isSelected = selected.has(item.id);
            const isFocused = focusedItem === item.id;
            const isHovered = hoveredItem === item.id;
            const isThumbnailActive = !!activeThumbnails[item.id];
            const tint = isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12)
              : isHovered ? alpha(brandColor, 0.12) : undefined;
            const url = thumbnailUrl(item);
            const itemLabel = getNaplItemLabel(item);
            return <TableRow key={item.id} id={firstOccurrence ? `result-row-${item.id}` : undefined}
              {...activationHandlers(item, onZoom)} aria-label={`${t('zoomHover')} - ${itemLabel}`}
              onMouseEnter={() => onHoverItem(item.id)} onMouseLeave={() => onHoverItem(null)}
              sx={{ cursor: 'pointer', bgcolor: tint, '&:focus-visible': { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
                '& > td:first-of-type': { borderLeft: `4px solid ${brandColor}` },
                '& > td': isSelected || isFocused ? { borderTop: `2px solid ${brandColor}`, borderBottom: `2px solid ${brandColor}` } : undefined }}>
              <TableCell padding="checkbox"><PairCheckbox pair={pair} item={item} selected={selected} onSelect={onSelect} /></TableCell>
              <TableCell padding="checkbox"><Tooltip title={isThumbnailActive ? t('hideMapHover') : t('showMapHover')}>
                <span><IconButton size="small" disabled={!url} color={isThumbnailActive ? 'success' : 'default'}
                  aria-label={isThumbnailActive ? t('hideMapHover') : t('showMapHover')} onClick={() => onToggleThumbnail(item, url)}>
                  {isThumbnailActive ? <ImageIcon fontSize="small" /> : <ImageOutlinedIcon fontSize="small" />}
                </IconButton></span>
              </Tooltip></TableCell>
              <TableCell padding="checkbox"><Box sx={{ display: 'flex', alignItems: 'center' }}>{renderActions(item)}</Box></TableCell>
              {hasDate && <TableCell>{formatValue('datetime', item.properties.datetime)}</TableCell>}
              <TableCell sx={{ width: 160, maxWidth: 160, overflow: 'hidden' }}>
                <Tooltip title={`${collectionName(item.collection)} - ${itemLabel} - ${t('metadataHover')}`}>
                  <Link component="button" variant="body2" onClick={() => onMetadata(item)}
                    sx={{ display: 'block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      textAlign: 'left', ...(isSelected && { color: highlightColor, textDecorationColor: highlightColor }) }}>{itemLabel}</Link>
                </Tooltip>
              </TableCell>
              {visible.map(key => <TableCell key={key}>{formatValue(key, item.properties[key])}</TableCell>)}
            </TableRow>;
          })}
        </Fragment>)}</TableBody>
      </Table>
    </Box>
  </>;
}
