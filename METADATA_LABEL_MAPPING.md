# NAPL Metadata Field Label Mapping

## Overview
Created a centralized mapping for NAPL metadata and properties field labels with support for bilingual translations (English and French).

## Changes

### 1. Added Centralized Mapping in `QueryableFilterUtils.ts`

**File:** `site/src/utils/QueryableFilterUtils.ts`

Added a new exported constant `NAPL_METADATA_FIELD_LABELS` that maps field keys to their display labels in English and French:

```typescript
export const NAPL_METADATA_FIELD_LABELS: Record<string, { en: string; fr: string }> = {
  "order_key": { en: "Product", fr: "Produit" },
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
```

Also added a helper function `getNaplMetadataLabel()` that:
- Returns the appropriate language label for mapped field keys
- Falls back to auto-formatted field names for unmapped keys
- Auto-formats by: removing namespace (after `:`) + replacing `_` with spaces + capitalizing first letter

### 2. Updated `ResultsPanel.tsx`

**File:** `site/src/components/ResultsPanel.tsx`

#### Removed:
- `NAPL_COLUMN_LABEL_OVERRIDES` constant (English labels)
- `NAPL_COLUMN_LABEL_OVERRIDES_FR` constant (French labels)

#### Updated:
- Added import: `import { getNaplMetadataLabel } from "../utils/QueryableFilterUtils"`
- Modified `columnLabel()` function to use centralized mapping
- Modified `getMetadataLabel()` function to use centralized mapping

Both functions now delegate to `getNaplMetadataLabel()` for consistent label handling across the application.

## Benefits

1. **Single Source of Truth:** All NAPL metadata field labels are defined in one place
2. **DRY Principle:** No duplicate definitions between filter labels and metadata labels
3. **Easy Maintenance:** To add or update a field label, only one place needs to be changed
4. **Consistent Behavior:** Results table, metadata panel, and future UI components all use the same labels
5. **Extensible:** Easy to add new language support by adding more language keys to the mapping

## Usage

### In Components:
```typescript
import { getNaplMetadataLabel } from "../utils/QueryableFilterUtils";

// English
const label = getNaplMetadataLabel("order_key", "en"); // "Order Key"

// French
const label = getNaplMetadataLabel("order_key", "fr"); // "Clé de commande"

// Auto-format unmapped fields
const label = getNaplMetadataLabel("some_new_field", "en"); // "Some new field"
```

### Applied In:
- Results table column headers
- Metadata panel property labels
- Any future UI that displays NAPL metadata fields
