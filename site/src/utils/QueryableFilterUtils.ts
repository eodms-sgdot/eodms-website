import type { FilterValue, STACQueryable } from "../types";

export const NAPL_THUMBNAIL_FILTER_FIELD = "thumbnail_available";
export const NAPL_GEOMETRY_VALID_FILTER_FIELD = "geometry_valid";

export const DEFAULT_NAPL_GEOMETRY_VALID_FILTER: FilterValue = {
  id: "geometry_valid-0",
  fieldKey: NAPL_GEOMETRY_VALID_FILTER_FIELD,
  type: "boolean",
  operation: "=",
  value: true,
};

// NAPL queryable field name to translation key mapping
const NAPL_FILTER_LABEL_OVERRIDES: Record<string, string> = {
  "roll_number": "naplFilterRollNumber",
  "photo_number": "naplFilterPhotoNumber",
  "aerial-photo:altitude": "naplFilterAltitude",
  "aerial-photo:scale": "naplFilterScale",
  "area": "naplFilterArea",
};

// NAPL metadata/properties field name to translation key mapping
// Used for display labels in results table, metadata panel, and other UI elements
export const NAPL_METADATA_FIELD_LABELS: Record<string, { en: string; fr: string }> = {
  "order_key": { en: "Product", fr: "Produit" },
  "order_key_value": { en: "Order Key", fr: "Clé de commande" },
  "datetime": { en: "Date", fr: "Date" },
  "roll_number": { en: "Roll", fr: "Rouleau" },
  "photo_number": { en: "Photo", fr: "Photo" },
  "aerial-photo:altitude": { en: "Altitude", fr: "Altitude" },
  "aerial-photo:scale": { en: "Scale", fr: "Échelle" },
  "area": { en: "Area", fr: "Région" },
  "camera_name": { en: "Camera Name", fr: "Nom de la caméra" },
  "camera_filter": { en: "Camera Filter", fr: "Filtre d'appareil photo" },
  "code": { en: "Code", fr: "Code" },
  "film_colour": { en: "Film Colour", fr: "Couleur du pellicule" },
  "film_size": { en: "Film Size", fr: "Taille de la pellicule" },
  "film_type": { en: "Film Type", fr: "Type de pellicule" },
  "focal_length_mm": { en: "Focal Length (mm)", fr: "Longueur focale (mm)" },
  "format": { en: "Format", fr: "Format" },
  "geometry_valid": { en: "Georeferenced", fr: "Géoréférencé" },
  "lens_name": { en: "Lens", fr: "Lentille" },
  "nts_map": { en: "NTS Map", fr: "Carte du SNRC" },
  "open_data": { en: "Open Data", fr: "Données ouvertes" },
  "spatial_resolution": { en: "Spatial Resolution", fr: "Résolution spatiale" },
  "start_datetime": { en: "Start Date", fr: "Date de début" },
  "end_datetime": { en: "End Date", fr: "Date de fin" },
};

/**
 * Get the display label for a NAPL metadata field.
 * Supports localization (en/fr) with fallback to default formatting.
 */
export const getNaplMetadataLabel = (
  fieldKey: string,
  language: "en" | "fr" = "en"
): string => {
  const mapping = NAPL_METADATA_FIELD_LABELS[fieldKey];
  if (mapping) {
    return mapping[language];
  }

  // Fallback: format the field key with capitalization
  const formatted = fieldKey.split(":").pop()!.replace(/_/g, " ");
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

/**
 * Get the display label for a NAPL filter field, with client-side overrides and translations.
 * Falls back to queryable.title or qName if no override exists.
 */
export const getNaplFilterLabel = (
  collectionName: string,
  qName: string,
  queryable: STACQueryable,
  t: (key: string) => string
): string => {
  if (collectionName !== "NAPL") {
    return queryable.title || qName;
  }

  const overrideKey = NAPL_FILTER_LABEL_OVERRIDES[qName];
  if (overrideKey) {
    return t(overrideKey);
  }

  return queryable.title || qName;
};

export const formatCqlPropertyName = (fieldKey: string): string =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(fieldKey)
    ? fieldKey
    : `"${fieldKey.replace(/"/g, '""')}"`;

export class NumericRangeError extends Error {
  readonly translationKey = 'invalidNumericRange' as const;

  constructor() {
    super('invalidNumericRange');
  }
}

export const parseNumericRange = (
  value: FilterValue['value'],
  queryable?: STACQueryable,
): [number, number] | null => {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const isInteger = queryable && getQueryableType(queryable) === 'integer';
  const pattern = isInteger ? /^[+-]?\d+$/ : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const numbers = value.map(bound => {
    if ((typeof bound !== 'string' && typeof bound !== 'number') || !pattern.test(String(bound))) return NaN;
    return Number(bound);
  });
  const [lower, upper] = numbers;
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower > upper ||
      (queryable?.minimum != null && lower < queryable.minimum) ||
      (queryable?.maximum != null && upper > queryable.maximum)) return null;
  return [lower, upper];
};

export const buildNaplOpenDataFilter = (openData: boolean): string =>
  openData ? "open_data = TRUE" : "";

const getQueryableType = (queryable: STACQueryable): string | undefined =>
  Array.isArray(queryable.type)
    ? queryable.type.find(typeName => typeName !== "null")
    : queryable.type ?? undefined;

export const getQueryableChoices = (queryable: STACQueryable) =>
  queryable.enum?.length ? queryable.enum : queryable.items?.enum;

export const hasGeometryValidityQueryable = (
  queryables: Record<string, STACQueryable>,
): boolean => {
  const queryable = queryables.geometry_valid;
  return Boolean(queryable && getQueryableType(queryable) === "boolean");
};

export const hasNaplOrderKeyQueryable = (
  queryables: Record<string, STACQueryable>,
): boolean => {
  const queryable = queryables.order_key;
  const type = queryable && (Array.isArray(queryable.type)
    ? queryable.type.find(typeName => typeName !== "null")
    : queryable.type);
  return type === "string";
};

export const buildNaplThumbnailAvailableFilter = (
  filters: FilterValue[],
  queryables: Record<string, STACQueryable>,
): string => {
  if (!hasNaplOrderKeyQueryable(queryables)) return "";
  const selection = filters.find(filter => filter.fieldKey === NAPL_THUMBNAIL_FILTER_FIELD);
  if (selection?.operation !== "=" || typeof selection.value !== "boolean") return "";
  return selection.value ? "order_key IS NOT NULL" : "order_key IS NULL";
};

export const buildNaplGeometryValidityFilter = (filters: FilterValue[]): string => {
  const selection = filters.find(filter => filter.fieldKey === NAPL_GEOMETRY_VALID_FILTER_FIELD);
  if (selection?.operation !== "=" || typeof selection.value !== "boolean") return "";
  return `geometry_valid = ${selection.value ? "TRUE" : "FALSE"}`;
};

export const buildGeometryValidityFilter = (
  queryablesByCollection: Array<Record<string, STACQueryable>>,
  skipGeometryValidityConstraint = false,
): string => {
  return !skipGeometryValidityConstraint
    && queryablesByCollection.length > 0
    && queryablesByCollection.every(hasGeometryValidityQueryable)
    ? "geometry_valid = TRUE"
    : "";
};

export const isFilterAllowedByQueryables = (
  filterValue: FilterValue,
  queryables?: Record<string, STACQueryable>,
): boolean => {
  if (filterValue.fieldKey === "geometry_valid") return false;
  if (!queryables) return true;

  const queryable = queryables[filterValue.fieldKey];
  if (!queryable) return false;

  const choices = getQueryableChoices(queryable);
  if (choices?.length) {
    const expectedOperation = filterValue.value === null ? "IS NULL" : "=";
    return choices.some(choice => Object.is(choice, filterValue.value)) &&
      filterValue.operation === expectedOperation;
  }

  const queryableType = getQueryableType(queryable);
  if (queryableType === "integer" || queryableType === "number") return filterValue.type === "number";
  if (queryableType === "boolean") return filterValue.type === "boolean";
  if (queryableType === "string") {
    return filterValue.type === "string" || filterValue.type === "duration" || filterValue.type === "date-range";
  }
  return false;
};

export const buildQueryableFilterClauses = (
  filters: FilterValue[] = [],
  queryables?: Record<string, STACQueryable>,
): string[] => {
  const clauses: string[] = [];


  for (const filterValue of filters) {
    const { fieldKey, operation, type, value } = filterValue;
    if (!isFilterAllowedByQueryables(filterValue, queryables)) continue;
    if (type === "number" && operation?.toLowerCase() === "between") {
      const bounds = parseNumericRange(value, queryables?.[fieldKey]);
      if (!bounds) throw new NumericRangeError();
      clauses.push(`${formatCqlPropertyName(fieldKey)} BETWEEN ${bounds[0]} AND ${bounds[1]}`);
      continue;
    }
    if (!operation || value === undefined || value === "") continue;
    const propertyName = formatCqlPropertyName(fieldKey);

    if (value === null) {
      if (operation === "IS NULL" || operation === "=") clauses.push(`${propertyName} IS NULL`);
    } else if (type === "string") {
      let text = value.toString();
      if (operation.toUpperCase() === "LIKE") {
        if (!text.startsWith("%")) text = `%${text}`;
        if (!text.endsWith("%")) text = `${text}%`;
      }
      clauses.push(`${propertyName} ${operation} '${text.replace(/'/g, "''")}'`);
    } else if (type === "number") {
      clauses.push(`${propertyName} ${operation} ${value.toString()}`);
    } else if (type === "boolean") {
      clauses.push(`${propertyName} ${operation} ${value ? "TRUE" : "FALSE"}`);
    }
  }

  return clauses;
};