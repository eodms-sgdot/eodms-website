import { Link, TableCell, TableRow } from "@mui/material";
import type { STACItem } from "../types";

type MetadataRow = { path: (string | number)[]; label: string; value: string };

const isScalarArray = (values: unknown[]): boolean =>
  values.every(value => value === null || typeof value !== "object"
    || (Array.isArray(value) && isScalarArray(value)));

function appendRows(rows: MetadataRow[], value: unknown, path: (string | number)[], label: string) {
  if (Array.isArray(value)) {
    if (isScalarArray(value)) {
      rows.push({ path, label, value: JSON.stringify(value) });
    } else {
      value.forEach((entry, index) => appendRows(rows, entry, [...path, index], `${label}[${index}]`));
    }
  } else if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) rows.push({ path, label, value: "{}" });
    else entries.forEach(([key, entry]) => appendRows(rows, entry, [...path, key], `${label}.${key}`));
  } else {
    rows.push({ path, label, value: String(value) });
  }
}

export default function ItemMetadataRows({ item, getLabel, originalMetadataLabel }: {
  item: STACItem;
  getLabel: (key: string) => string;
  originalMetadataLabel: string;
}) {
  const rows: MetadataRow[] = [];
  Object.entries(item.properties).forEach(([key, value]) => {
    if (key !== "auth:schemes") appendRows(rows, value, ["properties", key], getLabel(key));
  });
  Object.entries(item.assets).forEach(([key, asset]) => {
    if ("raster:bands" in asset) {
      appendRows(rows, asset["raster:bands"], ["assets", key, "raster:bands"], `assets.${key}.raster:bands`);
    }
  });

  return <>
    {item.assets.metafile?.href && (
      <TableRow>
        <TableCell component="th" scope="row" sx={{ fontWeight: "bold" }}>{originalMetadataLabel}</TableCell>
        <TableCell>
          <Link href={item.assets.metafile.href} target="_blank" rel="noopener noreferrer">
            {originalMetadataLabel}
          </Link>
        </TableCell>
      </TableRow>
    )}
    {rows.map(({ path, label, value }) => (
      <TableRow key={JSON.stringify(path)}>
        <TableCell component="th" scope="row" sx={{ fontWeight: "bold", overflowWrap: "anywhere" }}>{label}</TableCell>
        <TableCell sx={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{value}</TableCell>
      </TableRow>
    ))}
  </>;
}
