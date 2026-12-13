import { useContext, useSyncExternalStore } from 'react';
import { FormControlLabel, Radio, RadioGroup } from '@mui/material';
import { AppContext } from '../AppContext';
import SearchSection from './SearchSection';
import type { ValueStore } from '../utils/ValueStore';

export function SearchSortControl({ sortStore, setSortby, disabled = false }: {
  sortStore: ValueStore<string>;
  setSortby: (value: string) => void;
  disabled?: boolean;
}) {
  const sortby = useSyncExternalStore(sortStore.subscribe, sortStore.getSnapshot, sortStore.getSnapshot);
  return <SearchSortMenu sortby={sortby} setSortby={setSortby} disabled={disabled} />;
}

export default function SearchSortMenu({ sortby, setSortby, disabled = false, defaultOpen = false }: {
  sortby: string;
  setSortby: (value: string) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const options = [
    { value: '', label: t('noSort') },
    { value: '-datetime', label: t('newestFirst') },
    { value: '+datetime', label: t('oldestFirst') },
  ];

  const sortLabel = disabled ? t('noSort') : options.find(option => option.value === sortby)?.label ?? sortby;

  return (
    <SearchSection
      title={t('sortBy')}
      summary={sortLabel}
      detailSummary={undefined}
      hasValue={!!sortby && !disabled}
      onReset={() => setSortby('')}
      disabled={disabled}
      defaultOpen={defaultOpen}
    >
      <RadioGroup aria-label={t('sortBy')} value={sortby} onChange={event => setSortby(event.target.value)}>
        {options.map(option => (
          <FormControlLabel
            key={option.value}
            value={option.value}
            control={<Radio size="small" />}
            label={option.label}
          />
        ))}
      </RadioGroup>
    </SearchSection>
  );
}
