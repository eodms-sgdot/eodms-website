import type { FilterValue, STACQueryable } from "../types";

export const NAPL_THUMBNAIL_FILTER_FIELD = "thumbnail_available";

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
  `open_data = ${openData ? "TRUE" : "FALSE"}`;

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