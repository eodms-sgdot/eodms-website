import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Dialog, DialogContent, IconButton, Pagination, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { AppContext } from '../AppContext';
import type { STACItem } from '../types';
import type { InsarResults as InsarResultData } from '../utils/InsarPairs';
import { DialogPanelHeader } from './PanelHeader';
import { InsarStacksCards, InsarStacksTable, type InsarStacksViewProps } from './InsarStacksResultViews';

const STACKS_PER_PAGE = 20;

export default function InsarStacksResults({ results, busy, progress, error, view, expanded, onCloseExpanded, ...viewProps }: {
  results: InsarResultData | null;
  busy: boolean;
  progress: number;
  error: string | null;
  view: 'cards' | 'table';
  expanded: boolean;
  onCloseExpanded: () => void;
  onCancel: () => void;
  onExport: (element: HTMLElement) => void;
  onExportStacks: () => void;
  renderActions: (item: STACItem) => ReactNode;
} & Omit<InsarStacksViewProps, 'groups' | 'openStacks' | 'onToggleStack'>) {
  const { t } = useContext(AppContext)!;
  const [page, setPage] = useState(1);
  const [openStacks, setOpenStacks] = useState<Set<number>>(() => new Set([0]));
  const [previousFocus, setPreviousFocus] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: string | null; dir: 'asc' | 'desc' }>({ key: null, dir: 'asc' });
  if (previousFocus !== viewProps.focusedItem) {
    setPreviousFocus(viewProps.focusedItem);
    const index = results?.stacks.findIndex(stack => stack.items.some(item => item.id === viewProps.focusedItem)) ?? -1;
    if (index >= 0) {
      setPage(Math.floor(index / STACKS_PER_PAGE) + 1);
      setOpenStacks(previous => new Set([...previous, index]));
    }
  }
  const pageCount = Math.max(1, Math.ceil((results?.stacks.length ?? 0) / STACKS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const groups = (results?.stacks ?? []).map((stack, index) => ({ stack, index }))
    .slice((currentPage - 1) * STACKS_PER_PAGE, currentPage * STACKS_PER_PAGE);
  const allItems = results?.stacks.flatMap(stack => stack.items) ?? [];
  const toggleStack = (index: number) => setOpenStacks(previous => {
    const next = new Set(previous);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
  });
  const toggleSort = (key: string) => {
    setSort(previous => ({ key, dir: previous.key === key && previous.dir === 'asc' ? 'desc' : 'asc' }));
  };
  useEffect(() => {
    if (!viewProps.focusedItem) return;
    const element = document.getElementById(`result-card-${viewProps.focusedItem}`)
      ?? document.getElementById(`result-row-${viewProps.focusedItem}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [viewProps.focusedItem, view, expanded]);

  const commonProps = { ...viewProps, groups, openStacks, onToggleStack: toggleStack };
  const table = <InsarStacksTable {...commonProps} allItems={allItems} sort={sort} onSort={toggleSort} />;
  const content = results && <>
    <Alert severity={results.incomplete ? 'warning' : 'info'}>
      {t(results.incomplete ? 'insarIncomplete' : 'insarComplete').replace('{count}', String(results.examined))}
      {' · '}{t('insarExcluded').replace('{count}', String(results.excluded))}
      {' · '}{t('insarStackCount').replace('{count}', String(results.stacks.length))}
      {' · '}{t('insarUnstacked').replace('{count}', String(results.examined - results.excluded - allItems.length))}
    </Alert>
    {results.stacks.length > 0 && <Button size="small" onClick={viewProps.onExportStacks}>{t('insarExportStacks')}</Button>}
    {results.stacks.length > 0 && <>
      {view === 'cards' && !expanded ? <InsarStacksCards {...commonProps} /> : table}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 1 }}>
        {pageCount > 1 ? <Pagination page={currentPage} count={pageCount} size="small" color="primary"
          onChange={(_, value) => setPage(value)} /> : <Box />}
        <Button size="small" variant="outlined" onClick={event => viewProps.onExport(event.currentTarget)}>
          {t('exportResults')}
        </Button>
      </Box>
    </>}
  </>;

  return <Box sx={{ p: 1.5 }}>
    {busy && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} role="status">
      {t('insarProgress').replace('{count}', String(progress))}
      <Button onClick={viewProps.onCancel}>{t('cancel')}</Button>
    </Box>}
    {error && <Alert severity="error">{error}</Alert>}
    {results && !busy && !expanded && content}
    {!busy && !error && !results && <Typography variant="body2" color="text.secondary">{t('noResults')}</Typography>}
    <Dialog open={expanded && !!results && !busy} onClose={onCloseExpanded} fullScreen={viewProps.compactMobileDrawer}
      maxWidth={false} aria-labelledby="insarstacks-table-dialog-title"
      slotProps={{ paper: { sx: viewProps.compactMobileDrawer ? undefined : {
        width: 'calc(100% - 32px)', height: 'calc(100% - 32px)', maxHeight: 'calc(100% - 32px)', m: 2,
      } } }}>
      <DialogPanelHeader id="insarstacks-table-dialog-header">
        <Box component="span" id="insarstacks-table-dialog-title">{t('expandedResultsTable')}</Box>
        <IconButton aria-label={t('close')} onClick={onCloseExpanded} size="small" sx={{ color: 'inherit' }}><CloseIcon /></IconButton>
      </DialogPanelHeader>
      <DialogContent dividers sx={{ p: 1.5, overflow: 'auto' }}>{expanded && content}</DialogContent>
    </Dialog>
  </Box>;
}
