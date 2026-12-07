import type { TranslationKey } from '../i18n';
import { dateRangeError } from './PartialDates';

const relativeLabels: Record<string, TranslationKey> = {
  anytime: 'anytime', '1': 'last24Hours', '2': 'last48Hours', '30': 'last30',
  '90': 'last90', '365': 'last1Year', custom: 'customDate',
};

export function getSearchDateSummary(searchTemporal: string, startDate: string, endDate: string, t: (key: TranslationKey) => string) {
  const isOpenBound = (value: string) => !value || value === '..';
  return searchTemporal === 'custom'
    ? dateRangeError(startDate, endDate)
      ? t('invalidDates')
      : isOpenBound(startDate) && isOpenBound(endDate)
        ? t('anytime')
        : `${isOpenBound(startDate) ? '…' : startDate} – ${isOpenBound(endDate) ? '…' : endDate}`
    : relativeLabels[searchTemporal] ? t(relativeLabels[searchTemporal]) : searchTemporal;
}

export function getSearchDateSummaryShallow(searchTemporal: string, t: (key: TranslationKey) => string) {
  return relativeLabels[searchTemporal] ? t(relativeLabels[searchTemporal]) : searchTemporal;
}

export function getSearchDateSummaryDetailed(searchTemporal: string, startDate: string, endDate: string, t: (key: TranslationKey) => string) {
  const isOpenBound = (value: string) => !value || value === '..';
  if (searchTemporal !== 'custom' || dateRangeError(startDate, endDate) || (isOpenBound(startDate) && isOpenBound(endDate))) {
    return undefined;
  }
  const start = isOpenBound(startDate) ? '…' : startDate;
  const end = isOpenBound(endDate) ? '…' : endDate;
  return `${t('startDate')}: ${start}, ${t('endDate')}: ${end}`;
}
