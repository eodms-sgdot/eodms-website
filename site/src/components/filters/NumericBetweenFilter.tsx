import { useContext } from 'react';
import { Box, FormHelperText, TextField, Typography } from '@mui/material';
import { AppContext } from '../../AppContext';
import type { FilterValue, STACQueryable } from '../../types';
import { parseNumericRange } from '../../utils/QueryableFilterUtils';
import FilterOperatorControl from './FilterOperatorControl';
import { numericFilterOptions } from './numericFilterOptions';

interface NumericBetweenFilterProps {
  inline?: boolean;
  collectionName: string;
  filterData: FilterValue;
  queryable: STACQueryable;
  updateFilterHandler: (collectionName: string, filterData: FilterValue) => void;
}

export default function NumericBetweenFilter({
  inline = false, collectionName, filterData, queryable, updateFilterHandler,
}: NumericBetweenFilterProps) {
  const { t } = useContext(AppContext)!;
  const title = queryable.title || filterData.fieldKey;
  const values = Array.isArray(filterData.value) ? filterData.value : ['', ''];
  const lower = values[0] == null ? '' : String(values[0]);
  const upper = values[1] == null ? '' : String(values[1]);
  const invalid = (lower !== '' || upper !== '') && !parseNumericRange(filterData.value, queryable);
  const errorId = `${filterData.id}-range-error`;

  const updateBound = (index: number, value: string) => {
    const bounds: [string, string] = [lower, upper];
    bounds[index] = value;
    updateFilterHandler(collectionName, { ...filterData, type: 'number', operation: 'between', value: bounds });
  };

  return (
    <Box sx={{ width: inline ? '100%' : '75vw', maxWidth: inline ? '100%' : 566 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
        <Typography variant="body2">{title}</Typography>
        <Box sx={{ height: 32, border: inline ? 1 : 0, borderColor: 'divider', borderRadius: 1 }}>
          <FilterOperatorControl
            id={filterData.id}
            inline={inline}
            value="between"
            options={numericFilterOptions(t('between'))}
            onChange={operation => {
              const singleValue = parseNumericRange([lower, lower], queryable)?.[0];
              updateFilterHandler(collectionName, {
                ...filterData, type: 'number', operation,
                value: singleValue,
              });
            }}
          />
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
        {[lower, upper].map((value, index) => {
          const label = t(index === 0 ? 'lowerBound' : 'upperBound');
          return (
            <TextField
              key={index}
              size="small"
              label={label}
              value={value}
              error={invalid}
              onChange={event => updateBound(index, event.target.value)}
              slotProps={{ htmlInput: { 'aria-label': `${title}: ${label}`, 'aria-describedby': invalid ? errorId : undefined, inputMode: 'decimal' } }}
              sx={{ flex: 1, minWidth: 0 }}
            />
          );
        })}
      </Box>
      {invalid && <FormHelperText id={errorId} error>{t('invalidNumericRange')}</FormHelperText>}
    </Box>
  );
}
