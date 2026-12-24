import { useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { Box, Button, Chip, Link, Popover, Typography } from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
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
  renderCollections: (collections: STACCollection[], onToggle: (collection: STACCollection) => void, category: CollectionCategory) => ReactNode;
}) {
  const { t, language } = useContext(AppContext)!;
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const descriptionId = useId();
  const dialogId = useId();
  const groups = useMemo(() => {
    const selectable = collections.filter(collection => !/^(?:NAPL|Radarsat-1-FRED)$/i.test(collection.id));
    return groupCollectionsByCategory(selectable, getEodmsCollectionDisplayName);
  }, [collections]);
  const categories: { id: CollectionCategory; label: string }[] = [
    { id: 'sar', label: 'SAR' },
    { id: 'optical', label: t('collectionOptical') },
    { id: 'aerial', label: t('collectionAerial') },
    { id: 'other', label: t('collectionOther') },
  ];
  const visibleCategories = categories.filter(({ id }) => groups[id].length > 0);
  const selectedNames = selectedCollections.map(getEodmsCollectionDisplayName);
  const close = () => setAnchor(null);

  return (
    <>
      <Button fullWidth variant="outlined"       aria-label={anchor ? t('closeCollections') : `${t('selectCollections')}${selectedNames.length ? ` (${selectedNames.length})` : ''}`}
        aria-haspopup="dialog" aria-expanded={!!anchor} aria-controls={anchor ? dialogId : undefined}
        aria-describedby={selectedNames.length ? descriptionId : undefined}
      onClick={event => setAnchor(current => current ? null : event.currentTarget)}
        sx={{ mt: 1, minHeight: appDesign.controlSize, justifyContent: 'space-between', fontSize: appDesign.interfaceText, textAlign: 'left' }}>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {t('selectCollections')}
          {selectedNames.length > 0 && <Chip component="span" size="small" color="primary" label={selectedNames.length}
            aria-hidden="true" sx={{ height: 20, '& .MuiChip-label': { px: 0.75 } }} />}
        </Box>
        {anchor ? <CloseIcon sx={{ flexShrink: 0 }} /> : <ArrowDropDownIcon sx={{ flexShrink: 0 }} />}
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
        <Box sx={{ minHeight: 0, overflowY: 'auto', px: 1, pb: 1 }}>
          {visibleCategories.length === 0 && <Typography sx={{ p: 1 }}>{t('noCollectionsFound')}</Typography>}
          {visibleCategories.map(({ id, label }) => (
            <Box component="section" aria-label={label} key={id}>
              <Typography component="h3" color="text.secondary" sx={{ fontSize: '0.875rem', fontWeight: 600, px: 0.5, py: 0.5 }}>
                {label}
              </Typography>
              {renderCollections(groups[id].flatMap(group => group.items.map(item => item.collection)), collection => {
                onToggle(collection);
                close();
              }, id)}
            </Box>
          ))}
        </Box>
        <Box sx={{ flexShrink: 0, borderTop: 1, borderColor: 'divider', px: 1.5, py: 1 }}>
          <Link href={`https://eodms-sgdot.nrcan-rncan.gc.ca/site/napl-pna.html?lang=${language}`}
            target="_blank" rel="noopener noreferrer"
            aria-label={`${t('naplWelcomeTitle')} (${t('resourcesNewTab')})`}
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: appDesign.interfaceText }}>
            {t('naplWelcomeTitle')}
            <OpenInNewIcon fontSize="small" aria-hidden="true" />
          </Link>
        </Box>
      </Popover>
    </>
  );
}
