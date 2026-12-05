import { Box, InputAdornment, TextField } from '@mui/material';
import { useContext } from 'react';
import type { STACQueryable, FilterValue } from '../../types';
import { AppContext } from '../../AppContext';
import { useSyncFilterData } from './useSyncFilterData';
import FilterOperatorControl from './FilterOperatorControl';
import { numericFilterOptions } from './numericFilterOptions';

/**
 * The properties required to populate the filter field for a number type.
 *
 * @interface NumberFilterProps
 * @typedef {NumberFilterProps}
 */
interface NumberFilterProps {
    inline?: boolean;
    /**
     * The name of the collection the filter belongs to.
     *
     * @type {string}
     */     
    collectionName: string;
    /**
    * The data for the filter.
    *
    * @type {FilterValue}
    */    
    filterData: FilterValue;
    /**
     * The STAC queryable field.
     *
     * @type {STACQueryable}
     */    
    queryable: STACQueryable;
    /**
     * A handler to handle what happens when a filter is updated.
     *
     * @type {(collectionName: string, filterData: FilterValue) => void}
     */     
    updateFilterHandler: (collectionName: string, filterData: FilterValue) => void;
}

/**
 * The Panel to enter filters for an number field.
 *
 * @param {string} props.collectionName
 * @param {FilterValue} props.filterData
 * @param {STACQueryable} props.queryable
 * @param {(collectionName: string, filterData: FilterValue) => void} props.updateFilterHandler
 * @returns {React.ElementType}
 */
const NumberFilter: React.FC<NumberFilterProps> = ({
    inline = false,
    collectionName,
    filterData,
    queryable,
    updateFilterHandler,
}) => {
    const {t} = useContext(AppContext)!;
    const { localValue, setLocalValue, localOperation, setLocalOperation, valid, setValid } = useSyncFilterData(filterData);
    const minimum = queryable.minimum ?? -Infinity;
    const maximum = queryable.maximum ?? Infinity;

    /**
     * Handler to handle what happens when a filter value is entered.
     * @param event 
     */
    const handleFilterValueChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        let newValue = event.target.value;

        if(newValue === "") {
            setLocalValue(newValue);
            setValid(true);
        }
        else if (/^[+-]?\d*.?\d*$/.test(newValue)) {
            if(+newValue < minimum) {
                newValue = minimum.toString(10);
            }
            else if(+newValue > maximum) {
                newValue = maximum.toString(10);
            }
      
            setLocalValue(newValue);
            setValid(true);
        }
        else {
            setValid(false);
        }
    };

    const commitValue = () => {
        if (!valid) return;
        const newFilter: FilterValue = localValue === ''
            ? {...filterData, type: 'number', operation: undefined, value: undefined}
            : {...filterData, type: 'number', operation: localOperation, value: +localValue};
        updateFilterHandler(collectionName, newFilter);
    };

    /**
    * Handler to handle what happens when a filter operation is updated.
    * @param event 
    */
    const handleFilterOperationChange = (newOperation: string) => {
        setLocalOperation(newOperation);

        const newFilter: FilterValue = newOperation === 'between'
            ? {...filterData, type: 'number', operation: newOperation, value: [String(localValue ?? ''), '']}
            : {...filterData, type: 'number', operation: newOperation};
        updateFilterHandler(collectionName, newFilter);      
    };

    const operationControl = (
        <FilterOperatorControl
            id={filterData.id}
            inline={inline}
            value={localOperation}
            onChange={handleFilterOperationChange}
            options={numericFilterOptions(t('between'))}
        />
    );
    const filterInput = (
        <TextField
            size="small"
            label={queryable.title || filterData.fieldKey}
            variant="outlined"
            value={localValue}
            slotProps={{
                htmlInput: {min: minimum, max: maximum},
                inputLabel: inline ? { shrink: true } : undefined,
                input: {
                    endAdornment: inline ? (
                        <InputAdornment
                            position="end"
                            sx={{ height: '100%', maxHeight: 'none', ml: 0, mr: 0, borderLeft: 1, borderColor: 'divider' }}
                        >
                            {operationControl}
                        </InputAdornment>
                    ) : undefined,
                },
            }}
            onChange={handleFilterValueChange}
            onBlur={commitValue}
            onKeyDown={(e) => { if (e.key === 'Enter') commitValue(); }}
            placeholder={t('numberPlaceholder')}
            color={valid ? 'primary' : 'warning'}
            sx={{
                width: inline ? 0 : '50vw',
                flex: inline ? 1 : undefined,
                minWidth: inline ? 0 : undefined,
                maxWidth: inline ? '100%' : 374,
                '& .MuiOutlinedInput-root': { height: inline ? 40 : undefined, pr: inline ? 0 : undefined },
            }}
        />
    );

    return (
        <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: inline ? 'stretch' : 'flex-end', gap: 0.75, width: inline ? '100%' : '75vw' }}>
        {!inline && operationControl}
        {filterInput}
        </Box>
    );
    };

export default NumberFilter;