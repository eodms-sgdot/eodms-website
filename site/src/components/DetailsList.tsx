import { Fragment } from 'react';
import { Box } from '@mui/material';

export default function DetailsList({ id, rows }: { id: string; rows: [string, string][] }) {
  return (
    <Box id={id} component="dl" sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, max-content) minmax(0, 1fr)', columnGap: 2, rowGap: 0.5, m: 0, pb: 1.5, typography: 'caption' }}>
      {rows.map(([label, value], index) => (
        <Fragment key={`${label}-${index}`}>
          <Box component="dt" sx={{ fontWeight: 'bold', color: 'text.secondary', overflowWrap: 'anywhere' }}>{label}</Box>
          <Box component="dd" sx={{ m: 0, wordBreak: 'break-all' }}>{value}</Box>
        </Fragment>
      ))}
    </Box>
  );
}
