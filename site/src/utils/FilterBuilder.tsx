import type { FilterValue, STACQueryable} from "../types";
import { createDateRange } from "./DateUtils";
import { customDateRange, DateSearchError } from "./PartialDates";
import { buildQueryableFilterClauses, formatCqlPropertyName, isFilterAllowedByQueryables, NumericRangeError } from "./QueryableFilterUtils";

const TEMPORAL_FILTER_FIELDS = new Set(["datetime", "start_datetime", "end_datetime"]);

export const isTemporalFilterField = (fieldKey: string): boolean =>
    TEMPORAL_FILTER_FIELDS.has(fieldKey.toLowerCase());

export const isCountedFilter = (filter: FilterValue): boolean =>
    Boolean(filter.operation && filter.value !== undefined && filter.value !== '' && !isTemporalFilterField(filter.fieldKey));

/**
 * Builds a CQL2 filter query parameter based on the supplied filters
 * @param filters The filters to be added to the 
 * @returns a CQL2 filter query parameter to be added to STAC search requests
 */
export const buildFilter = (
    filters: FilterValue[] = [],
    queryables?: Record<string, STACQueryable>,
): string => {
    const clauses = buildQueryableFilterClauses(filters, queryables);

    for (const filterValue of filters) {
        const { fieldKey, operation, type, value } = filterValue;
        if (isTemporalFilterField(fieldKey)) continue;
        if (!isFilterAllowedByQueryables(filterValue, queryables)) continue;

        if (!operation || value === undefined || value === '') continue;
        const propertyName = formatCqlPropertyName(fieldKey);

        if (type === 'duration' && value !== null) {
            if (value !== 'anytime') {
                const [start, end] = createDateRange(value.toString());
                if (start && end) {
                    clauses.push(`${propertyName} >= TIMESTAMP('${start}') AND ${propertyName} <= TIMESTAMP('${end}')`);
                }
            }
        } else if (type === 'date-range') {
            if (!Array.isArray(value) || value.length !== 2 ||
                value.some(date => date !== null && typeof date !== 'string')) {
                throw new DateSearchError('invalidDateParts');
            }
            const range = customDateRange(String(value[0] ?? ''), String(value[1] ?? ''));
            if (range) {
                const [start, end] = range.split('/');
                const dateClauses: string[] = [];
                if (start !== '..') dateClauses.push(`${propertyName} >= TIMESTAMP('${start}')`);
                if (end !== '..') dateClauses.push(`${propertyName} <= TIMESTAMP('${end}')`);
                if (dateClauses.length) clauses.push(dateClauses.join(' AND '));
            }
        }
    }

    return clauses.join(' AND ');
};

export const isQueryableFilterSet = (
    filter: FilterValue,
    queryables: Record<string, STACQueryable>,
): boolean => {
    if (filter.type === 'duration' && filter.value !== null && filter.value !== undefined &&
        filter.value !== '' && filter.value !== 'anytime') {
        const days = Number.parseInt(filter.value.toString(), 10);
        if (!Number.isFinite(new Date(Date.now() - days * 86400000).getTime())) return false;
    }
    try {
        return Boolean(buildFilter([filter], queryables));
    } catch (error) {
        if (error instanceof DateSearchError || error instanceof NumericRangeError) return false;
        throw error;
    }
};