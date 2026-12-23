import { useContext, useState, type ReactNode } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogContent, IconButton, Pagination, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { AppContext } from '../AppContext';
import type { STACItem } from '../types';
import type { InsarResults as InsarResultData } from '../utils/InsarPairs';
import { DialogPanelHeader } from './PanelHeader';
import { InsarCards, InsarTable, type InsarViewProps } from './InsarResultViews';

const PAIRS_PER_PAGE = 20;

export default function InsarResults({ results, busy, progress, error, view, expanded, onCloseExpanded, ...viewProps }: {
  results: InsarResultData | null;
  busy: boolean;
  progress: number;
  error: string | null;
  view: 'cards' | 'table';
  expanded: boolean;
  onCloseExpanded: () => void;
  onCancel: () => void;
  onExport: (element: HTMLElement) => void;
  renderActions: (item: STACItem) => ReactNode;
} & Omit<InsarViewProps, 'pairs'>) {
  const { t } = useContext(AppContext)!;
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: string | null; dir: 'asc' | 'desc' }>({ key: null, dir: 'asc' });
  const allPairs = results?.pairs ?? [];
  const sortedPairs = [...allPairs];
  if (sort.key) {
    const key = sort.key;
    const value = (item: STACItem) => key === 'id' ? String(item.properties.order_key ?? item.id) : item.properties[key];
    sortedPairs.sort((a, b) => {
      const left = value(a.first);
      const right = value(b.first);
      const missingLeft = left === null || left === undefined || left === '';
      const missingRight = right === null || right === undefined || right === '';
      if (missingLeft !== missingRight) return missingLeft ? 1 : -1;
      if (missingLeft) return 0;
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });
      return comparison * (sort.dir === 'asc' ? 1 : -1);
    });
  }
  const pageCount = Math.max(1, Math.ceil(sortedPairs.length / PAIRS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pairs = sortedPairs.slice((currentPage - 1) * PAIRS_PER_PAGE, currentPage * PAIRS_PER_PAGE);
  const toggleSort = (key: string) => {
    setSort(previous => ({ key, dir: previous.key === key && previous.dir === 'asc' ? 'desc' : 'asc' }));
    setPage(1);
  };
  const table = <InsarTable {...viewProps} pairs={pairs} allPairs={allPairs} sort={sort} onSort={toggleSort} />;
  const footer = <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 1 }}>
    {pageCount > 1 ? <Pagination page={currentPage} count={pageCount} size="small" color="primary"
      onChange={(_, value) => setPage(value)} /> : <Box />}
    <Button size="small" variant="outlined" onClick={event => viewProps.onExport(event.currentTarget)}>
      {t('exportResults')}
    </Button>
  </Box>;

  return <Box sx={{ p: 1.5 }}>
    {busy && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} role="status">
      <CircularProgress size={18} />
      {t('insarProgress').replace('{count}', String(progress))}
      <Button onClick={viewProps.onCancel}>{t('cancel')}</Button>
    </Box>}
    {error && <Alert severity="error">{error}</Alert>}
    {results && !busy && <>
      <Alert severity={results.incomplete ? 'warning' : 'info'}>
        {t(results.incomplete ? 'insarIncomplete' : 'insarComplete').replace('{count}', String(results.examined))}
        {' '}{t('insarExcluded').replace('{count}', String(results.excluded))}
      </Alert>
      <Typography variant="subtitle1" sx={{ my: 1 }}>
        {t(results.pairs.length === 1 ? 'insarPairCountOne' : 'insarPairCountMany').replace('{count}', String(results.pairs.length))}
      </Typography>
      {!expanded && (view === 'cards' ? <InsarCards {...viewProps} pairs={pairs} /> : table)}
      {!expanded && pairs.length > 0 && footer}
    </>}
    {!busy && !error && !results && <Typography variant="body2" color="text.secondary">{t('noResults')}</Typography>}
    <Dialog open={expanded && !!results && !busy} onClose={onCloseExpanded} fullScreen={viewProps.compactMobileDrawer}
      maxWidth={false} aria-labelledby="insar-table-dialog-title"
      slotProps={{ paper: { sx: viewProps.compactMobileDrawer ? undefined : {
        width: 'calc(100% - 32px)', height: 'calc(100% - 32px)', maxHeight: 'calc(100% - 32px)', m: 2,
      } } }}>
      <DialogPanelHeader id="insar-table-dialog-header">
        <Box component="span" id="insar-table-dialog-title">{t('expandedResultsTable')}</Box>
        <IconButton aria-label={t('close')} onClick={onCloseExpanded} size="small" sx={{ color: 'inherit' }}><CloseIcon /></IconButton>
      </DialogPanelHeader>
      <DialogContent dividers sx={{ p: 1.5, overflow: 'auto' }}>{expanded && table}{pairs.length > 0 && footer}</DialogContent>
    </Dialog>
  </Box>;
}
