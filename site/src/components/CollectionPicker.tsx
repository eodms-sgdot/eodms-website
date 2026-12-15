import { useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { Box, Button, Chip, IconButton, Popover, TextField, Typography } from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CloseIcon from '@mui/icons-material/Close';
import { AppContext } from '../AppContext';
import type { STACCollection } from '../types';
import { getEodmsCollectionDisplayName } from '../utils/CollectionDisplayName';
import { groupCollectionsByCategory, type CollectionCategory } from '../utils/CollectionGroups';
import { appDesign } from '../theme';
import { SearchSectionDetailSummary } from './SearchSection';

export default function CollectionPicker({ collections, selectedCollections, onToggle, renderCollections }: {
  collections: STACCollection[];
  selectedCollections: STACCollection[];
  onToggle: (collection: STACCollection) => void;
  renderCollections: (collections: STACCollection[], onToggle: (collection: STACCollection) => void) => ReactNode;
}) {
  const { t } = useContext(AppContext)!;
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState('');
  const descriptionId = useId();
  const dialogId = useId();
  const groups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const matching = collections.filter(collection =>
      getEodmsCollectionDisplayName(collection).toLocaleLowerCase().includes(query));
    return groupCollectionsByCategory(matching, getEodmsCollectionDisplayName);
  }, [collections, search]);
  const categories: { id: CollectionCategory; label: string }[] = [
    { id: 'sar', label: 'SAR' },
    { id: 'optical', label: t('collectionOptical') },
    { id: 'aerial', label: t('collectionAerial') },
    { id: 'other', label: t('collectionOther') },
  ];
  const visibleCategories = categories.filter(({ id }) => groups[id].length > 0);
  const selectedNames = selectedCollections.map(getEodmsCollectionDisplayName);
  const close = () => {
    setAnchor(null);
    setSearch('');
  };

  return (
    <>
      <Button fullWidth variant="outlined" aria-label={`${t('selectCollections')}${selectedNames.length ? ` (${selectedNames.length})` : ''}`}
        aria-haspopup="dialog" aria-expanded={!!anchor} aria-controls={anchor ? dialogId : undefined}
        aria-describedby={selectedNames.length ? descriptionId : undefined}
        onClick={event => setAnchor(event.currentTarget)}
        sx={{ mt: 1, minHeight: appDesign.controlSize, justifyContent: 'space-between', fontSize: appDesign.interfaceText, textAlign: 'left' }}>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {t('selectCollections')}
          {selectedNames.length > 0 && <Chip component="span" size="small" color="primary" label={selectedNames.length}
            aria-hidden="true" sx={{ height: 20, '& .MuiChip-label': { px: 0.75 } }} />}
        </Box>
        <ArrowDropDownIcon sx={{ flexShrink: 0 }} />
      </Button>
      {selectedNames.length > 0 && <SearchSectionDetailSummary id={descriptionId}>
        {selectedNames.join(', ')}
      </SearchSectionDetailSummary>}
      <Popover open={!!anchor} anchorEl={anchor} onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: {
          id: dialogId, role: 'dialog', 'aria-label': t('selectCollections'), 'aria-modal': true,
          sx: { width: anchor?.getBoundingClientRect().width, maxWidth: 'calc(100vw - 32px)', maxHeight: 'min(70vh, 480px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
        } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, p: 1 }}>
          <TextField autoFocus fullWidth size="small" label={t('searchCollections')} value={search}
            onChange={event => setSearch(event.target.value)} />
          <IconButton aria-label={t('closeCollections')} onClick={close}><CloseIcon /></IconButton>
        </Box>
        <Box sx={{ overflowY: 'auto', px: 1, pb: 1 }}>
          {visibleCategories.length === 0 && <Typography sx={{ p: 1 }}>{t('noCollectionsFound')}</Typography>}
          {visibleCategories.map(({ id, label }) => (
            <Box component="section" aria-label={label} key={id} sx={{ mb: 1 }}>
              <Typography component="h3" color="text.secondary" sx={{ fontSize: '0.875rem', fontWeight: 600, px: 0.5, py: 0.5 }}>
                {label}
              </Typography>
              {renderCollections(groups[id].flatMap(group => group.items.map(item => item.collection)), collection => {
                onToggle(collection);
                close();
              })}
            </Box>
          ))}
        </Box>
      </Popover>
    </>
  );
}
