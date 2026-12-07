import { useContext } from 'react';
import { AppContext } from '../../AppContext';
import type { STACCollection } from '../../types';
import { getSearchDateSummaryShallow, getSearchDateSummaryDetailed } from '../../utils/SearchDateSummary';
import CollectionTimelinePicker from './CollectionTimelinePicker';
import DatePicker from './DatePicker';
import SearchSection from '../SearchSection';

export default function SearchDateSection({ selectedCollections, searchTemporal, setSearchTemporal,
  startDate, setStartDate, endDate, setEndDate, customAndAnytimeOnly = false, getCollectionDisplayName, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  customAndAnytimeOnly?: boolean;
  getCollectionDisplayName?: (collection: STACCollection) => string;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const shallowSummary = getSearchDateSummaryShallow(searchTemporal, t);
  const detailSummary = getSearchDateSummaryDetailed(searchTemporal, startDate, endDate, t);

  return (
    <SearchSection
      title={t('time')}
      summary={shallowSummary}
      detailSummary={detailSummary}
      hasValue={searchTemporal !== 'anytime'}
      onReset={() => {
        setStartDate('');
        setEndDate('');
        setSearchTemporal('anytime');
      }}
      defaultOpen={defaultOpen}
    >
      <DatePicker
        customAndAnytimeOnly={customAndAnytimeOnly}
        searchTemporal={searchTemporal}
        setSearchTemporal={setSearchTemporal}
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        customContent={
          <CollectionTimelinePicker
            collections={selectedCollections}
            startDate={startDate}
            endDate={endDate}
            setStartDate={setStartDate}
            setEndDate={setEndDate}
            getCollectionDisplayName={getCollectionDisplayName}
          />
        }
        onChange={() => {}}
      />
    </SearchSection>
  );
}
