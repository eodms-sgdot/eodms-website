import { useContext } from "react";
import type { FilterValue, STACQueryable } from "../../types";
import { Box, InputAdornment, TextField } from "@mui/material";
import { AppContext } from "../../AppContext";
import { useSyncFilterData } from './useSyncFilterData';
import FilterOperatorControl from './FilterOperatorControl';

/**
 * The properties required to populate the filter field for an integer type.
 *
 * @interface StringFilterProps
 * @typedef {StringFilterProps}
 */
interface StringFilterProps {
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
 * The Panel to enter filters for a string field.
 *
 * @param {string} props.collectionName
 * @param {FilterValue} props.filterData
 * @param {STACQueryable} props.queryable
 * @param {(collectionName: string, filterData: FilterValue) => void} props.updateFilterHandler
 * @returns {React.ElementType}
 */
const StringFilter: React.FC<StringFilterProps> = ({
    inline = false,
    collectionName, 
    filterData, 
    queryable, 
    updateFilterHandler
}) => {
  const {t} = useContext(AppContext)!;
  const { localValue, setLocalValue, localOperation, setLocalOperation, valid, setValid } = useSyncFilterData(filterData);

  const isValueValid = (value: string, operation: string) => {
    if (value === '') return true;
    if (queryable.minLength != null && value.length < queryable.minLength) return false;
    if (queryable.maxLength != null && value.length > queryable.maxLength) return false;
    if (!queryable.pattern) return true;
    const validationValue = operation === 'LIKE' ? value.replace(/[%_]/g, '') : value;
    return validationValue === '' || new RegExp('^'+queryable.pattern+'$', 'i').test(validationValue);
  };

   /**
   * Handler to handle what happens when a filter value is entered.
   * @param event 
   */
  const handleFilterValueChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value;
    setLocalValue(newValue);

    const isValid = isValueValid(newValue, localOperation);
    setValid(isValid);
    if (isValid) {
      updateFilterHandler(collectionName, {...filterData, type: 'string', operation: localOperation, value: newValue});
    }
  };

  /**
   * Handler to handle what happens when a filter operation is updated.
   * @param event 
   */  
  const handleFilterOperationChange = (newOperation: string) => {
    setLocalOperation(newOperation);

    const isValid = isValueValid(localValue, newOperation);
    setValid(isValid);
    if (isValid) {
      updateFilterHandler(collectionName, {...filterData, type: 'string', operation: newOperation, value: localValue});
    }
  };

  const operationControl = (
    <FilterOperatorControl
      id={filterData.id}
      inline={inline}
      value={localOperation}
      onChange={handleFilterOperationChange}
      options={[
        { value: '=', label: '=' },
        { value: 'LIKE', label: '~', title: t('like') },
      ]}
    />
  );
  const filterInput = (
    <TextField
      size="small"
      label={queryable.title || filterData.fieldKey}
      variant="outlined"
      value={localValue}
      onChange={handleFilterValueChange}
      slotProps={{
        htmlInput: { maxLength: queryable.maxLength ?? undefined },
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
      placeholder={t('stringPlaceholder')}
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
}

export default StringFilter;