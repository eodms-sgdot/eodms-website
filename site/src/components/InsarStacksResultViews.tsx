import { Fragment, useContext, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import {
  Box, Button, Card, CardActionArea, CardActions, CardContent, CardMedia, Checkbox, FormControlLabel, IconButton,
  Link, ListItemText, Menu, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel,
  Tooltip, Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HideImageIcon from '@mui/icons-material/HideImage';
import ImageIcon from '@mui/icons-material/Image';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import { AppContext } from '../AppContext';
import { getHighlightColor } from '../theme';
import type { STACItem } from '../types';
import { stackBeamModes, type InsarStack } from '../utils/InsarPairs';
import { getNaplItemLabel } from '../utils/NaplCart';
import { getNaplMetadataLabel } from '../utils/QueryableFilterUtils';

export interface StackGroup {
  stack: InsarStack;
  index: number;
}

export interface InsarStacksViewProps {
  groups: StackGroup[];
  openStacks: ReadonlySet<number>;
  onToggleStack: (index: number) => void;
  selected: ReadonlySet<string>;
  onSelect: (item: STACItem) => void;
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

const formatValue = (key: string, value: unknown) => {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(entry => typeof entry === 'object' ? JSON.stringify(entry) : String(entry)).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  return /datetime$|^created$|^updated$/.test(key) ? text.slice(0, 16).replace('T', ' ') : text;
};

function PageControls({ groups, selected, onSelectPage, activeThumbnails, onRemovePageThumbnails }: InsarStacksViewProps) {
  const { t } = useContext(AppContext)!;
  const items = groups.flatMap(({ stack }) => stack.items);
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

function StackHeader({ group, open, onToggle, selected, onSelectPage }: {
  group: StackGroup; open: boolean; onToggle: () => void;
  selected: ReadonlySet<string>; onSelectPage: InsarStacksViewProps['onSelectPage'];
}) {
  const { t } = useContext(AppContext)!;
  const { stack, index } = group;
  const selectedCount = stack.items.filter(item => selected.has(item.id)).length;
  const minimumOverlap = stack.pairs.reduce((minimum, pair) => Math.min(minimum, pair.overlap), 100);
  return <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, flexWrap: 'wrap' }}>
    <Checkbox size="small" checked={selectedCount === stack.items.length}
      indeterminate={selectedCount > 0 && selectedCount < stack.items.length}
      onChange={(_, checked) => onSelectPage(stack.items, checked)}
      slotProps={{ input: { 'aria-label': t('insarSelectStackNumber').replace('{number}', String(index + 1)) } }} />
    <Box sx={{ flex: '1 1 200px', minWidth: 0 }}>
      <Button size="small" aria-expanded={open} onClick={onToggle}
        endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}>
        {t('insarStack')} {index + 1} ({stack.items.length} {t('insarImages')})
      </Button>
      <Typography variant="caption" component="div" color="text.secondary" sx={{ whiteSpace: 'normal' }}>
        {String(stack.items[0].properties.datetime).slice(0, 10)} – {String(stack.items[stack.items.length - 1].properties.datetime).slice(0, 10)}
        {' · '}{stackBeamModes(stack).join(', ') || t('insarUnknownBeam')} · {stack.beam} · {stack.polarizations.join(', ')}
        {' · '}{t('insarOrbit')} {stack.orbit} ({String(stack.items[0].properties['sat:orbit_state'])}) · {stack.satellite}
        {' · '}{t('insarMinimumOverlap').replace('{overlap}', minimumOverlap.toFixed(1))}
      </Typography>
    </Box>
  </Box>;
}

const activationHandlers = (item: STACItem, onZoom: InsarStacksViewProps['onZoom']) => ({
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

export function InsarStacksCards(props: InsarStacksViewProps) {
  const { groups, openStacks, onToggleStack, selected, onSelect, onSelectPage, onMetadata, onZoom, hoveredItem, focusedItem, onHoverItem,
    activeThumbnails, onToggleThumbnail, thumbnailUrl, collectionName, renderActions } = props;
  const { t } = useContext(AppContext)!;
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  return <>
    {groups.length > 0 && <PageControls {...props} />}
    {groups.map(group => <Box key={group.index} sx={{ mb: 2 }}>
      <StackHeader group={group} open={openStacks.has(group.index)} onToggle={() => onToggleStack(group.index)}
        selected={selected} onSelectPage={onSelectPage} />
      {openStacks.has(group.index) && <Box sx={{ ml: 0.5, pl: 1, borderLeft: 2, borderColor: 'primary.main' }}>
        {group.stack.items.map(item => {
          const isSelected = selected.has(item.id);
          const isFocused = focusedItem === item.id;
          const isHovered = hoveredItem === item.id;
          const isThumbnailActive = !!activeThumbnails[item.id];
          const color = isSelected ? highlightColor : brandColor;
          const url = thumbnailUrl(item);
          const label = getNaplItemLabel(item);
          const collection = collectionName(item.collection);
          const datetime = formatValue('datetime', item.properties.datetime);
          return <Card key={item.id} id={`result-card-${item.id}`}
            {...activationHandlers(item, onZoom)} aria-label={`${t('zoomHover')} - ${label}`}
            onMouseEnter={() => onHoverItem(item.id)} onMouseLeave={() => onHoverItem(null)}
            sx={{ mb: 1, cursor: 'pointer', position: 'relative', borderRadius: 0, borderLeft: `4px solid ${color}`,
              '&:focus-visible': { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
              bgcolor: isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12) : 'background.paper',
              outline: isSelected || isFocused ? `2px solid ${brandColor}` : undefined, outlineOffset: -2,
              boxShadow: isHovered && !isSelected ? `0 0 0 2px ${alpha(color, 0.6)}` : undefined }}>
            <Checkbox size="small" checked={isSelected} onChange={() => onSelect(item)}
              slotProps={{ input: { 'aria-label': t('insarSelectImage').replace('{product}', label) } }}
              sx={{ position: 'absolute', top: 6, right: 6, zIndex: 2, width: 32, height: 32, p: 0.5, borderRadius: 1,
                bgcolor: alpha(theme.palette.background.paper, 0.94), '&:hover': { bgcolor: 'background.paper' },
                '&.Mui-checked': { color: highlightColor } }} />
            <Tooltip title={isThumbnailActive ? t('hideMapHover') : t('showMapHover')}>
              <Box component="span" sx={{ display: 'block' }}>
                <CardActionArea disabled={!url} onClick={() => onToggleThumbnail(item, url)}
                  sx={{ outline: isThumbnailActive ? '3px solid' : 'none', outlineColor: 'success.main', outlineOffset: '-3px' }}>
                  <CardMedia component="img" height="100" image={url} sx={{ bgcolor: 'black' }} />
                </CardActionArea>
              </Box>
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
      </Box>}
    </Box>)}
  </>;
}

export function InsarStacksTable(props: InsarStacksViewProps & {
  allItems: STACItem[];
  sort: { key: string | null; dir: 'asc' | 'desc' };
  onSort: (key: string) => void;
}) {
  const { groups, openStacks, onToggleStack, allItems, selected, onSelect, onSelectPage, onMetadata, onZoom, hoveredItem, focusedItem, onHoverItem,
    activeThumbnails, onToggleThumbnail, thumbnailUrl, collectionName, renderActions, sort, onSort } = props;
  const { t, language } = useContext(AppContext)!;
  const theme = useTheme();
  const brandColor = theme.palette.primary.main;
  const highlightColor = getHighlightColor(theme.palette.mode);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const keys = [...new Set(allItems.flatMap(item => Object.keys(item.properties ?? {})))]
    .filter(key => key !== 'datetime' && key !== 'schemas' && key !== 'auth:schemes').sort();
  const visible = keys.filter(key => !hiddenColumns.includes(key));
  const hasDate = allItems.some(item => Object.hasOwn(item.properties ?? {}, 'datetime'));
  const label = (key: string) => getNaplMetadataLabel(key, language === 'fr' ? 'fr' : 'en');
  const sortCell = (key: string, text: string) => <TableCell key={key} sortDirection={sort.key === key ? sort.dir : false}>
    <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : 'asc'} onClick={() => onSort(key)}>
      {text}
    </TableSortLabel>
  </TableCell>;
  const sortedItems = (items: STACItem[]) => {
    if (!sort.key) return items;
    const key = sort.key;
    const value = (item: STACItem) => key === 'id' ? String(item.properties.order_key ?? item.id) : item.properties[key];
    return [...items].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      const missingLeft = left === null || left === undefined || left === '';
      const missingRight = right === null || right === undefined || right === '';
      if (missingLeft !== missingRight) return missingLeft ? 1 : -1;
      if (missingLeft) return 0;
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });
      return comparison * (sort.dir === 'asc' ? 1 : -1);
    });
  };
  return <>
    {groups.length > 0 && <PageControls {...props} />}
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
        <TableBody>{groups.map(group => <Fragment key={group.index}>
          <TableRow><TableCell colSpan={3 + Number(hasDate) + 1 + visible.length}
            sx={{ borderLeft: 4, borderColor: 'primary.main', whiteSpace: 'normal !important' }}>
            <StackHeader group={group} open={openStacks.has(group.index)} onToggle={() => onToggleStack(group.index)}
              selected={selected} onSelectPage={onSelectPage} />
          </TableCell></TableRow>
          {openStacks.has(group.index) && sortedItems(group.stack.items).map(item => {
            const isSelected = selected.has(item.id);
            const isFocused = focusedItem === item.id;
            const isHovered = hoveredItem === item.id;
            const isThumbnailActive = !!activeThumbnails[item.id];
            const tint = isFocused ? alpha(brandColor, 0.1) : isSelected ? alpha(highlightColor, 0.12)
              : isHovered ? alpha(brandColor, 0.12) : undefined;
            const url = thumbnailUrl(item);
            const itemLabel = getNaplItemLabel(item);
            return <TableRow key={item.id} id={`result-row-${item.id}`}
              {...activationHandlers(item, onZoom)} aria-label={`${t('zoomHover')} - ${itemLabel}`}
              onMouseEnter={() => onHoverItem(item.id)} onMouseLeave={() => onHoverItem(null)}
              sx={{ cursor: 'pointer', bgcolor: tint, '&:focus-visible': { outline: `2px solid ${brandColor}`, outlineOffset: -2 },
                '& > td:first-of-type': { borderLeft: `4px solid ${brandColor}` },
                '& > td': isSelected || isFocused ? { borderTop: `2px solid ${brandColor}`, borderBottom: `2px solid ${brandColor}` } : undefined }}>
              <TableCell padding="checkbox"><Checkbox size="small" checked={isSelected} onChange={() => onSelect(item)}
                slotProps={{ input: { 'aria-label': t('insarSelectImage').replace('{product}', itemLabel) } }}
                sx={{ p: 0.25, '&.Mui-checked': { color: highlightColor } }} /></TableCell>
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
