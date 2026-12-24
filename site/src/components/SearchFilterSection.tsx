import { useContext, useState, useSyncExternalStore } from 'react';
import { AppContext } from '../AppContext';
import type { TranslationKey } from '../i18n';
import type { FilterValue, STACCollection, STACQueryable } from '../types';
import type { ValueStore } from '../utils/ValueStore';
import { isCountedFilter } from '../utils/FilterBuilder';
import { NAPL_GEOMETRY_VALID_FILTER_FIELD, NAPL_THUMBNAIL_FILTER_FIELD, getNaplFilterLabel } from '../utils/QueryableFilterUtils';
import FilterPanel from './filters/FilterPanel';
import SearchSection from './SearchSection';

export default function SearchFilterSection({ selectedCollections, loading, filterStore, setFilters, fixedCollectionId, clearFilters,
  customAndAnytimeOnly = false, prioritizeNaplQueryables = false, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  loading: boolean;
  filterStore: ValueStore<Record<string, FilterValue[]>>;
  setFilters: (filters: Record<string, FilterValue[]>) => void;
  fixedCollectionId?: string;
  clearFilters: () => void;
  customAndAnytimeOnly?: boolean;
  prioritizeNaplQueryables?: boolean;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const filters = useSyncExternalStore(filterStore.subscribe, filterStore.getSnapshot, filterStore.getSnapshot);
  const [queryables, setQueryables] = useState(new Map<string, Record<string, STACQueryable>>());
  const filterCount = Object.entries(filters)
    .filter(([name]) => !fixedCollectionId || name === fixedCollectionId)
    .reduce((count, [, values]) => count + values.filter(isCountedFilter).length, 0);
  const canFilter = !loading && selectedCollections.length === 1;
  const collectionId = selectedCollections.length === 1 ? selectedCollections[0].id : null;
  
  const preview = collectionId ? (filters[collectionId] ?? []).filter(isCountedFilter).map(filter => {
    const queryable = queryables.get(collectionId)?.[filter.fieldKey];
    const label = prioritizeNaplQueryables && filter.fieldKey === NAPL_GEOMETRY_VALID_FILTER_FIELD
      ? t('geometryValid')
      : filter.fieldKey === NAPL_THUMBNAIL_FILTER_FIELD
      ? t('thumbnailAvailable')
      : queryable
      ? getNaplFilterLabel(collectionId, filter.fieldKey, queryable, (key: string) => t(key as TranslationKey))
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
          filters={filters}
          filterStore={filterStore}
          setFilters={setFilters}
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
