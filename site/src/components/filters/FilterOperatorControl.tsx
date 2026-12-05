import { FormControl, InputLabel, MenuItem, Select, ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';
import { useContext } from 'react';
import { AppContext } from '../../AppContext';

export interface FilterOperatorOption {
  value: string;
  label: string;
  title?: string;
}

interface FilterOperatorControlProps {
  id: string;
  inline?: boolean;
  value: string;
  options: FilterOperatorOption[];
  onChange: (value: string) => void;
}

export default function FilterOperatorControl({
  id,
  inline = false,
  value,
  options,
  onChange,
}: FilterOperatorControlProps) {
  const { t } = useContext(AppContext)!;
  const labelId = `${id}-operation-label`;

  if (inline) {
    return (
      <ToggleButtonGroup
        exclusive
        size="small"
        value={value}
        aria-label={t('operation')}
        onChange={(_, nextValue: string | null) => {
          if (nextValue !== null) onChange(nextValue);
        }}
        sx={{
          flexShrink: 0,
          height: '100%',
          borderRadius: 0,
          '& .MuiToggleButtonGroup-grouped': {
            border: 0,
            borderRadius: 0,
          },
          '& .MuiToggleButtonGroup-grouped + .MuiToggleButtonGroup-grouped': {
            borderLeft: 1,
            borderColor: 'divider',
          },
          '& .MuiToggleButton-root': {
            minWidth: 22,
            height: '100%',
            px: 0.25,
            color: 'text.secondary',
            fontSize: '0.75rem',
            lineHeight: 1,
            textTransform: 'none',
            '&.Mui-selected': { color: 'text.primary', bgcolor: 'action.selected' },
            '&.Mui-selected:hover': { bgcolor: 'action.hover' },
          },
        }}
      >
        {options.map(option => (
          <ToggleButton
            key={option.value}
            value={option.value}
            aria-label={`${t('operation')}: ${option.title ?? option.label}`}
            title={option.title ?? option.label}
          >
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    );
  }

  return (
    <FormControl variant="outlined" size="small" sx={{ width: '25vw', maxWidth: 182 }}>
      <InputLabel shrink id={labelId}>{t('operation')}</InputLabel>
      <Select
        labelId={labelId}
        value={value}
        onChange={(event: SelectChangeEvent) => onChange(event.target.value)}
        label={t('operation')}
      >
        {options.map(option => (
          <MenuItem key={option.value} value={option.value}>{option.title ?? option.label}</MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
