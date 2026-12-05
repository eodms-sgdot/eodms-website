import type { FilterOperatorOption } from './FilterOperatorControl';

export const numericFilterOptions = (betweenLabel: string): FilterOperatorOption[] => [
  { value: '=', label: '=' },
  { value: '<', label: '<' },
  { value: '>', label: '>' },
  { value: '<=', label: '≤', title: '<=' },
  { value: '>=', label: '≥', title: '>=' },
  { value: '<>', label: '≠', title: '<>' },
  { value: 'between', label: '↔', title: betweenLabel },
];
