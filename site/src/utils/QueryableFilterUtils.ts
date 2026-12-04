import type { FilterValue, STACQueryable } from "../types";

export const NAPL_THUMBNAIL_FILTER_FIELD = "thumbnail_available";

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
    if (!operation || value === undefined || value === "") continue;

    if (value === null) {
      if (operation === "IS NULL" || operation === "=") clauses.push(`${fieldKey} IS NULL`);
    } else if (type === "string") {
      clauses.push(`${fieldKey} ${operation} '${value.toString().replace(/'/g, "''")}'`);
    } else if (type === "number") {
      clauses.push(`${fieldKey} ${operation} ${value.toString()}`);
    } else if (type === "boolean") {
      clauses.push(`${fieldKey} ${operation} ${value ? "TRUE" : "FALSE"}`);
    }
  }

  return clauses;
};