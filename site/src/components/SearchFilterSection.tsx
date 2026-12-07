import { useContext, useState } from 'react';
import { AppContext } from '../AppContext';
import type { STACCollection, STACQueryable } from '../types';
import { isCountedFilter } from '../utils/FilterBuilder';
import { NAPL_THUMBNAIL_FILTER_FIELD, getNaplFilterLabel } from '../utils/QueryableFilterUtils';
import FilterPanel from './filters/FilterPanel';
import SearchSection from './SearchSection';

export default function SearchFilterSection({ selectedCollections, loading, filterCount, clearFilters,
  customAndAnytimeOnly = false, prioritizeNaplQueryables = false, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  loading: boolean;
  filterCount: number;
  clearFilters: () => void;
  customAndAnytimeOnly?: boolean;
  prioritizeNaplQueryables?: boolean;
  defaultOpen?: boolean;
}) {
  const { t, filters } = useContext(AppContext)!;
  const [queryables, setQueryables] = useState(new Map<string, Record<string, STACQueryable>>());
  const canFilter = !loading && selectedCollections.length === 1;
  const collectionId = selectedCollections.length === 1 ? selectedCollections[0].id : null;
  
  const preview = collectionId ? (filters[collectionId] ?? []).filter(isCountedFilter).map(filter => {
    const queryable = queryables.get(collectionId)?.[filter.fieldKey];
    const label = filter.fieldKey === NAPL_THUMBNAIL_FILTER_FIELD
      ? t('thumbnailAvailable')
      : queryable
      ? getNaplFilterLabel(collectionId, filter.fieldKey, queryable, (key: string) => t(key as any))
      : filter.fieldKey;
    const value = filter.value;
    const displayValue = typeof value === 'boolean' ? t(value ? 'trueValue' : 'falseValue')
      : value === null ? t('nullValue')
      : Array.isArray(value) ? value.map(bound => bound ?? '…').join(' – ')
      : typeof value === 'object' ? value.duration : String(value);
    return `${label} ${filter.operation} ${displayValue}`;
  }).join(', ') : '';

  const filterSummary = filterCount === 1 ? t('activeFilterOne') : t('activeFilterCount').replace('{count}', String(filterCount));

  return (
    <SearchSection
      title={t('filters')}
      badge={filterCount}
      summary={filterSummary}
      detailSummary={preview || undefined}
      hasValue={filterCount > 0}
      onReset={clearFilters}
      disabled={!canFilter}
      defaultOpen={defaultOpen}
    >
      {canFilter && (
        <FilterPanel
          inline
          prioritizeNaplQueryables={prioritizeNaplQueryables}
          customAndAnytimeOnly={customAndAnytimeOnly}
          selectedCollections={selectedCollections}
          countFilters={() => filterCount}
          clearFilters={clearFilters}
          onClose={() => {}}
          onQueryablesLoaded={setQueryables}
        />
      )}
    </SearchSection>
  );
}
