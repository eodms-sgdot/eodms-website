import { useContext, useState } from 'react';
import { Box, Button, Slider, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { AppContext } from '../../AppContext';
import type { STACCollection } from '../../types';
import { dateRangeEndpoint, dateRangeError } from '../../utils/PartialDates';
import { getCollectionTimelineScale, getCollectionTimelineSegments, getTimelineHighlightSegments, timelineDayFromDate, timelineDayToDate, type CollectionTimelineScale } from '../../utils/CollectionTimeline';

interface CollectionTimelinePickerProps {
  collections: STACCollection[];
  startDate: string;
  endDate: string;
  setStartDate: (value: string) => void;
  setEndDate: (value: string) => void;
}

export default function CollectionTimelinePicker({
  collections, startDate, endDate, setStartDate, setEndDate,
}: CollectionTimelinePickerProps) {
  const { t } = useContext(AppContext)!;
  const [dragScale, setDragScale] = useState<CollectionTimelineScale | null>(null);
  const dateError = dateRangeError(startDate, endDate);
  const toDay = (value: string, boundary: 'start' | 'end') =>
    value && value !== '..' && !dateError ? timelineDayFromDate(new Date(dateRangeEndpoint(value, boundary))) : undefined;
  const startDay = toDay(startDate, 'start');
  const endDay = toDay(endDate, 'end');
  const startOpen = !startDate || startDate === '..';
  const endOpen = !endDate || endDate === '..';
  const scale = dragScale ?? getCollectionTimelineScale(collections,
    [startDay, endDay].filter((day): day is number => day !== undefined));

  if (!collections.length) return <Typography variant="caption" color="text.secondary">{t('timelineSelectCollection')}</Typography>;
  if (!scale) return <Typography variant="caption" color="text.secondary">{t('timelineUnavailable')}</Typography>;

  const clamp = (day: number) => Math.max(scale.start, Math.min(scale.end, day));
  const values = [clamp(startDay ?? scale.start), clamp(endDay ?? scale.end)];
  const formatRange = (collection: STACCollection) => (collection.extent?.temporal?.interval ?? []).flatMap(([start, end]) => {
    const startTime = start === null ? null : Date.parse(start);
    const endTime = end === null ? null : Date.parse(end);
    if ((startTime !== null && !Number.isFinite(startTime)) || (endTime !== null && !Number.isFinite(endTime)) ||
        (startTime !== null && endTime !== null && Math.min(startTime, Date.now()) > Math.min(endTime, Date.now()))) return [];
    const year = (date: string, time: number) => time > Date.now() ? t('present') : date.slice(0, 4);
    if (startTime === null && endTime === null) return [t('anytime')];
    return [`${startTime === null || start === null ? '…' : year(start, startTime)} - ${endTime === null || end === null ? t('present') : year(end, endTime)}`];
  }).join('; ');

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
        <Typography variant="body2">{t('timelineRange')}</Typography>
        <Button size="small" aria-label={t('resetTimeRange')} title={t('resetTimeRange')}
          onClick={() => { setDragScale(null); setStartDate(''); setEndDate(''); }}
          sx={{ minWidth: 0, p: 0, textTransform: 'none', textDecoration: 'underline' }}>
          {t('reset')}
        </Button>
      </Box>
      <Box>
        <Slider
          min={scale.start}
          max={scale.end}
          step={1}
          value={values}
          disabled={!!dateError}
          disableSwap
          valueLabelDisplay="auto"
          valueLabelFormat={(day, index) => (index === 0 ? startOpen : endOpen) ? '…' : timelineDayToDate(day)}
          getAriaLabel={index => t(index === 0 ? 'startDate' : 'endDate')}
          getAriaValueText={(day, index) => (index === 0 ? startOpen : endOpen) ? t('dateOpenEndpoint') : timelineDayToDate(day)}
          onChange={(_, next, activeThumb) => {
            if (!Array.isArray(next)) return;
            if (!dragScale) setDragScale(scale);
            if (activeThumb === 0) setStartDate(timelineDayToDate(next[0]));
            else setEndDate(timelineDayToDate(next[1]));
          }}
          onChangeCommitted={() => setDragScale(null)}
        />
      </Box>
      {collections.map(collection => {
        const segments = getCollectionTimelineSegments(collection, scale);
        const highlights = dateError ? [] : getTimelineHighlightSegments(segments, scale, values[0], values[1]);
        const range = segments.length ? formatRange(collection) : '';
        return (
          <Box key={collection.id} sx={{ mb: 0.75 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 1 }}>
              <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>{collection.title || collection.id}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{range || t('timelineUnavailable')}</Typography>
            </Box>
            <Box role="img" aria-label={`${collection.title || collection.id}: ${range || t('timelineUnavailable')}${segments.length && !dateError ? `; ${t(highlights.length ? 'timelineCoverageSelected' : 'timelineNoCoverageSelected')}` : ''}`}
              sx={{ position: 'relative', height: 7, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
              {segments.map((segment, index) => (
                <Box key={index} sx={{
                  position: 'absolute', left: `${segment.left}%`, width: `${segment.width}%`, top: 0, bottom: 0,
                  backgroundImage: 'repeating-linear-gradient(135deg, rgba(96,125,139,0.85) 0px, rgba(96,125,139,0.85) 2px, transparent 2px, transparent 5px)',
                }} />
              ))}
              {highlights.map((segment, index) => (
                <Box key={index} sx={{
                  position: 'absolute', left: `${segment.left}%`, width: `${segment.width}%`, top: 0, bottom: 0,
                  bgcolor: theme => alpha(theme.palette.primary.main, 0.25),
                  backgroundImage: theme => `repeating-linear-gradient(135deg, ${theme.palette.primary.main} 0px, ${theme.palette.primary.main} 2px, transparent 2px, transparent 5px)`,
                }} />
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
