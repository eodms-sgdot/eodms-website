import { memo, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppContext } from "../../AppContext";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, CircularProgress, Divider, IconButton, Link, TextField, Tooltip, Typography } from "@mui/material";
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { FilterValue, STACCollection, STACQueryable} from "../../types";
import FilterWidget from "./FilterWidget";
import QueryableChoiceFilter from "./QueryableChoiceFilter";
import { getQueryables } from "../../services/StacService";
import { isQueryableFilterSet, isTemporalFilterField } from "../../utils/FilterBuilder";
import { buildNaplGeometryValidityFilter, buildNaplThumbnailAvailableFilter, NAPL_GEOMETRY_VALID_FILTER_FIELD, NAPL_THUMBNAIL_FILTER_FIELD, hasNaplOrderKeyQueryable } from "../../utils/QueryableFilterUtils";
import type { ValueStore } from "../../utils/ValueStore";

function FilterSetIndicator({ active, label, inline, children }: { active: boolean; label: string; inline: boolean; children: ReactNode }) {
    return (
        <Box sx={{ position: 'relative', width: inline ? '100%' : '75vw', maxWidth: inline ? '100%' : 566 }}>
            {children}
            {active && <Box component="span" role="img" aria-label={label}
                sx={{ position: 'absolute', top: 0, right: 0, width: 9, height: 9, borderRadius: '50%',
                    bgcolor: 'primary.main', boxShadow: theme => `0 0 0 2px ${theme.palette.background.paper}`,
                    pointerEvents: 'none' }} />}
        </Box>
    );
}

interface FilterQueryableFieldProps {
    collectionName: string;
    qName: string;
    queryable: STACQueryable;
    queryables: Record<string, STACQueryable>;
    values: FilterValue[] | undefined;
    inline: boolean;
    customAndAnytimeOnly?: boolean;
    updateFilterHandler: (collectionName: string, value: FilterValue) => void;
}

const FilterQueryableField = memo(function FilterQueryableField({
    collectionName, qName, queryable, queryables, values, inline, customAndAnytimeOnly, updateFilterHandler,
}: FilterQueryableFieldProps) {
    const { t } = useContext(AppContext)!;
    return (
        <FilterSetIndicator
            active={values?.some(filter => isQueryableFilterSet(filter, queryables)) ?? false}
            label={`${t('filterSet')}: ${queryable.title || qName}`}
            inline={inline}
        >
            <FilterWidget
                inline={inline}
                customAndAnytimeOnly={customAndAnytimeOnly}
                collectionName={collectionName}
                filterData={values ?? [{ id: `${qName}-0`, fieldKey: qName }]}
                qName={qName}
                queryable={queryable}
                updateFilterHandler={updateFilterHandler}
            />
        </FilterSetIndicator>
    );
}, (previous, next) =>
    previous.collectionName === next.collectionName && previous.qName === next.qName &&
    previous.queryable === next.queryable && previous.queryables === next.queryables &&
    previous.inline === next.inline && previous.customAndAnytimeOnly === next.customAndAnytimeOnly &&
    previous.updateFilterHandler === next.updateFilterHandler &&
    (previous.values === next.values || (
        previous.values !== undefined && next.values !== undefined &&
        previous.values.length === next.values.length &&
        previous.values.every((value, index) => value === next.values?.[index])
    )),
);

/**
 * The properties required to populate the filters panel.
 *
 * @interface FilterPanelProps
 * @typedef {FilterPanelProps}
 */
export interface FilterPanelProps {
    filters: Record<string, FilterValue[]>;
    filterStore: ValueStore<Record<string, FilterValue[]>>;
    setFilters: (filters: Record<string, FilterValue[]>) => void;
    /** Hide relative date presets in date filters. */
    customAndAnytimeOnly?: boolean;
    /** Use compact widths and natural height inside the collections list. */
    inline?: boolean;
    /** Put commonly used NAPL fields first. */
    prioritizeNaplQueryables?: boolean;
    onQueryablesLoaded?: (queryables: Map<string, Record<string, STACQueryable>>) => void;
    /**
     * The currently selected collections.
     *
     * @type {STACCollection[]}
     */     
    selectedCollections: STACCollection[];
    /**
     * Function that recounts the number of currently applied filters
     * 
     * @returns 
     * 
     */
    countFilters: () => number;
    /**
     * Function that clears all filters
     * 
     * @returns 
     * 
     */
    clearFilters: () => void;
    /** The Callback fired when clicking outside the popover to close it */
    onClose: () => void;
}

/**
 * The Panel for displaying filters.
 *
 * @param {STACCollection[]} props.selectedCollections
 * @returns {React.ElementType}
 */
const FilterPanel: React.FC<FilterPanelProps> = ({
        selectedCollections, 
        filters,
        filterStore,
        setFilters,
        customAndAnytimeOnly,
        inline = false,
        prioritizeNaplQueryables = false,
        onQueryablesLoaded,
        countFilters, 
        clearFilters,
        onClose}) => {
    
    const {
        stacEndpoint, 
        authToken,
        getValidAuthToken,
        t
    } = useContext(AppContext)!;

    const [loading, setLoading] = useState(false);
    const [queryablesMap, setQueryablesMap] = useState(new Map<string, Record<string, STACQueryable>>());

    /**
     * Local copy of the filter values
     */
    const [valuesMap] = useMemo(() => {
        const valuesMap = new Map<string, Map<string, FilterValue[]>>();
        Object.keys(filters).forEach((collectionName) => {
            const innerMap = new Map<string, FilterValue[]>();
            
            filters[collectionName].forEach((filterValue) => {
                const list = innerMap.get(filterValue.fieldKey) || [];
                innerMap.set(filterValue.fieldKey, [...list, filterValue]);
            });
            
            valuesMap.set(collectionName, innerMap);
        });

        return [valuesMap];
    }, [filters]);

    /**
     * Stores the new filter info.
     * 
     * @param collectionName 
     * @param updatedFilterValue 
     */
    const updateFilters = useCallback((collectionName: string, updatedFilterValue: FilterValue) => {
        const filters = filterStore.getSnapshot();
        const collectionFilters = filters[collectionName] ?? [];
        const updatedCollectionFilters = collectionFilters.some((field) => field.id === updatedFilterValue.id)
            ? collectionFilters.map((field) => field.id === updatedFilterValue.id ? updatedFilterValue : field)
            : [...collectionFilters, updatedFilterValue];

        const updatedFilters = {
          ...filters,
          [collectionName]: updatedCollectionFilters
        };

        setFilters(updatedFilters);
    }, [filterStore, setFilters]);

    /**
     * Calls the queryables endpoint for each selected collection
     * to get the STACQueryables used to build the panel
     */
    useEffect(() => {
        let cancelled = false;

        const fetchFilters = async () => {
            setLoading(selectedCollections.length > 0);
            setQueryablesMap(new Map());

            if (selectedCollections.length === 0) {
                return;
            }

            try {
                const queryablesToken = authToken ? await getValidAuthToken() : null;
                const entries = await Promise.all(selectedCollections.map(async collection => {
                    const collectionName = collection.id;
                    const queryablesUrl = collection.links.find(link => link.rel.includes('queryables') && link.type.includes('json'))?.href;

                    if (queryablesUrl) {
                        try {
                        const queryables:Record<string, STACQueryable> = await getQueryables(queryablesUrl, queryablesToken);
                            return [collectionName, queryables] as const;
                        } catch (e) {
                            console.warn(`Queryables for ${collectionName} unreachable`, e);
                        }
                    }
                    return [collectionName, {}] as const;
                }));

                if (!cancelled) {
                    const nextQueryables = new Map(entries);
                    setQueryablesMap(nextQueryables);
                    onQueryablesLoaded?.(nextQueryables);
                }
            } 
            catch (e) {
                console.warn("Queryables for collection unreachable", e); 
            }
            finally { 
                if (!cancelled) setLoading(false); 
            }
        };

        fetchFilters();
        return () => { cancelled = true; };
    }, [stacEndpoint, authToken, getValidAuthToken, selectedCollections, onQueryablesLoaded]);

    return (
        <Box
            sx={{
                width: '100%',
                height: inline ? 'auto' : '100%',
                overflowY: inline ? 'visible' : 'auto',
                p: inline ? 0 : 1,
                position: 'relative',
                ...(inline ? {
                    '& .MuiInputBase-input, & .MuiSelect-select, & .MuiInputLabel-root, & .MuiTypography-root': {
                        fontSize: '0.875rem',
                    },
                } : {}),
            }}
        >
            {!inline && <Box sx={{ display: 'flex', flexDirection: 'row', gap: 2, overflow: 'hidden' }}>
                <Typography variant="h6" color="primary" >{t('filters')}</Typography>
                {countFilters() > 0 &&
                    <Tooltip title={t('clearFiltersHover')}>
                        <Link sx={{ 
                            display: 'flex', gap: 1, pb: 1, size:'small', cursor:'pointer', 
                            position: 'absolute', top: 7, right: 40
                        }}  
                        onClick={clearFilters}>
                                {t('clear')} ({countFilters()})
                        </Link>
                    </Tooltip>
                }                
                <IconButton sx={{ position: 'absolute', top: 0, right: 0}}
                    onClick={onClose}> 
                    <CloseIcon />
                </IconButton>
            </Box>}
            {loading ? <Box sx={{ width: inline ? '100%' : '75vw', maxWidth: inline ? '100%' : 576, alignItems: 'center' }}><CircularProgress /></Box> : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, overflow: inline ? 'visible' : 'hidden' }}>
                    {
                        [...queryablesMap.entries()].map(([collectionName, queryables]) => (
                                <Accordion 
                                key={`${collectionName}-search-panel`}
                                defaultExpanded={selectedCollections.length === 1}
                                disableGutters
                                elevation={0}
                                sx={inline
                                    ? { border: 0, boxShadow: 'none', '&:before': { display: 'none' } }
                                    : {
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        overflow: 'hidden',
                                    }}
                            >
                                {!inline && (
                                    <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ border: '1px solid', borderColor: 'divider' }}>
                                        <Typography sx={{fontSize: 'large'}}>{collectionName}</Typography>
                                    </AccordionSummary>
                                )}
                                <AccordionDetails sx={inline ? { p: 0 } : undefined}>
                                    <Box key={collectionName} sx={{ mb: 1 }}>
                                    {collectionName === 'NAPL' && prioritizeNaplQueryables && (
                                        <FilterSetIndicator
                                            active={Boolean(buildNaplGeometryValidityFilter(filters[collectionName] ?? []))}
                                            label={`${t('filterSet')}: ${t('geometryValid')}`}
                                            inline={inline}
                                        >
                                            <QueryableChoiceFilter
                                                inline={inline}
                                                collectionName={collectionName}
                                                filterData={valuesMap.get(collectionName)?.get(NAPL_GEOMETRY_VALID_FILTER_FIELD)?.[0] ?? {
                                                    id: 'geometry_valid-0',
                                                    fieldKey: NAPL_GEOMETRY_VALID_FILTER_FIELD,
                                                }}
                                                queryable={{ type: 'boolean', title: t('geometryValid') }}
                                                updateFilterHandler={updateFilters}
                                            />
                                        </FilterSetIndicator>
                                    )}
                                    {(() => {
                                        const isNapl = collectionName === 'NAPL';
                                        const queryableEntries = Object.entries(queryables).filter(([qName, queryable]) =>
                                            !isTemporalFilterField(qName) &&
                                            !(isNapl && qName === 'geometry_valid') &&
                                            !(isNapl && (qName === 'id' || qName === 'open_data')) &&
                                            (qName === 'geometry_valid' || queryable.type !== 'geometry-any')
                                        );
                                        if (isNapl && prioritizeNaplQueryables) {
                                            const priority = ['roll_number', 'photo_number'];
                                            const rank = (name: string) => {
                                                const index = priority.indexOf(name);
                                                return index < 0 ? priority.length : index;
                                            };
                                            queryableEntries.sort(([first], [second]) => rank(first) - rank(second));
                                        }

                                        return queryableEntries.length === 0 ? (
                                            <Typography sx={{fontSize: 'small'}}>{t('noFilters')}</Typography>
                                        ) : (
                                            queryableEntries.map(([qName, queryable]) =>
                                                !queryable ? (
                                                    <Typography key={`${collectionName}-queryable-${qName}`} sx={{fontSize:'small'}}>{t('noFilters')}</Typography>
                                                ) : qName === 'geometry_valid' ? (
                                                    <Box key={`${collectionName}-queryable-${qName}`} sx={{ mt: 0.5, mb: 0.5, width: inline ? '100%' : '75vw', maxWidth: inline ? '100%' : 576 }}>
                                                        <Box sx={{ display: 'flex', flexDirection: inline ? 'column' : 'row', alignItems: 'center', gap: 1 }}>
                                                            {!inline && <Box sx={{ width: '25vw', maxWidth: 182, flexShrink: 0 }} />}
                                                        <TextField
                                                            disabled
                                                            size="small"
                                                            label={queryable.title || qName}
                                                            value={t('trueValue')}
                                                            sx={{ width: inline ? '100%' : '50vw', maxWidth: inline ? '100%' : 374 }}
                                                        />
                                                        </Box>
                                                    </Box>
                                                ) : (
                                                    <FilterQueryableField
                                                        key={`${collectionName}-queryable-${qName}`}
                                                        collectionName={collectionName}
                                                        qName={qName}
                                                        queryable={queryable}
                                                        queryables={queryables}
                                                        values={valuesMap.get(collectionName)?.get(qName)}
                                                        inline={inline}
                                                        customAndAnytimeOnly={customAndAnytimeOnly}
                                                        updateFilterHandler={updateFilters}
                                                    />
                                                )
                                            )
                                        );
                                    })()}
                                    {collectionName === 'NAPL' && hasNaplOrderKeyQueryable(queryables) && (
                                        <>
                                            <Divider sx={{ my: 2 }} />
                                            <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('naplSpecialFilters')}</Typography>
                                            <FilterSetIndicator
                                                active={Boolean(buildNaplThumbnailAvailableFilter(filters[collectionName] ?? [], queryables))}
                                                label={`${t('filterSet')}: ${t('thumbnailAvailable')}`}
                                                inline={inline}
                                            >
                                                <QueryableChoiceFilter
                                                    inline={inline}
                                                    collectionName={collectionName}
                                                    filterData={valuesMap.get(collectionName)?.get(NAPL_THUMBNAIL_FILTER_FIELD)?.[0] ?? {
                                                        id: NAPL_THUMBNAIL_FILTER_FIELD,
                                                        fieldKey: NAPL_THUMBNAIL_FILTER_FIELD,
                                                    }}
                                                    queryable={{ type: 'boolean', title: t('thumbnailAvailable') }}
                                                    updateFilterHandler={updateFilters}
                                                />
                                            </FilterSetIndicator>
                                        </>
                                    )}
                                    </Box>
                                </AccordionDetails>
                            </Accordion>
                        ))
                    }

                    {!inline && (
                        <Box sx={{display: 'flex', flexDirection: 'row'}}>
                            <Button onClick={onClose} variant="contained">
                                {t('save')}
                            </Button>
                            {countFilters() > 0 &&
                                <Tooltip title={t('clearFiltersHover')}>
                                    <Link sx={{ display: 'flex', gap: 1, pb: 1, size:'small', cursor:'pointer', marginLeft: 'auto' }}  onClick={clearFilters}>
                                            {t('clear')} ({countFilters()})
                                    </Link>
                                </Tooltip>
                            }
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
}

export default FilterPanel;