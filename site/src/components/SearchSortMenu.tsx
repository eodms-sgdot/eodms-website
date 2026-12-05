import { useContext, useId, useState } from 'react';
import { IconButton, Menu, MenuItem, Tooltip } from '@mui/material';
import SortIcon from '@mui/icons-material/Sort';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import { AppContext } from '../AppContext';

export default function SearchSortMenu({ sortby, setSortby, disabled = false }: {
  sortby: string;
  setSortby: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const options = [
    { value: '', label: t('noSort') },
    { value: '-datetime', label: t('newestFirst') },
    { value: '+datetime', label: t('oldestFirst') },
  ];
  const label = `${t('sortBy')}: ${options.find(option => option.value === sortby)?.label ?? sortby}`;

  return <>
    <Tooltip title={label}>
      <span>
        <IconButton aria-label={label} aria-haspopup="menu" aria-expanded={Boolean(anchor)}
          aria-controls={anchor ? menuId : undefined} disabled={disabled}
          onClick={event => setAnchor(event.currentTarget)}
          sx={{ width: 40, height: 40, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          {sortby === '-datetime' ? <ArrowDownwardIcon fontSize="small" />
            : sortby === '+datetime' ? <ArrowUpwardIcon fontSize="small" />
              : <SortIcon fontSize="small" />}
        </IconButton>
      </span>
    </Tooltip>
    <Menu id={menuId} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
      {options.map(option => <MenuItem key={option.value} role="menuitemradio"
        aria-checked={sortby === option.value} selected={sortby === option.value}
        onClick={() => { setSortby(option.value); setAnchor(null); }}>
        {option.label}
      </MenuItem>)}
    </Menu>
  </>;
}
