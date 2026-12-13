import { useContext, useState } from 'react';
import { AppContext } from '../../AppContext';
import type { STACCollection } from '../../types';
import { getSearchDateSummaryShallow, getSearchDateSummaryDetailed } from '../../utils/SearchDateSummary';
import CollectionTimelinePicker from './CollectionTimelinePicker';
import DatePicker from './DatePicker';
import SearchSection from '../SearchSection';

export default function SearchDateSection({ selectedCollections, searchTemporal, setSearchTemporal,
  initialStartDate, onStartDateChange, initialEndDate, onEndDateChange, customAndAnytimeOnly = false, getCollectionDisplayName, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  initialStartDate: string;
  onStartDateChange: (value: string) => void;
  initialEndDate: string;
  onEndDateChange: (value: string) => void;
  customAndAnytimeOnly?: boolean;
  getCollectionDisplayName?: (collection: STACCollection) => string;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const [startDate, setLocalStartDate] = useState(initialStartDate);
  const [endDate, setLocalEndDate] = useState(initialEndDate);
  const setStartDate = (value: string) => {
    setLocalStartDate(value);
    onStartDateChange(value);
  };
  const setEndDate = (value: string) => {
    setLocalEndDate(value);
    onEndDateChange(value);
  };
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
