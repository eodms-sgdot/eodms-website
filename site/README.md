# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

## Design foundations

The shared theme in `src/theme.ts` uses the GC Design System's Noto Sans body
font, Lato heading font, and light text colours. The shared body-text scale is
1rem, link text uses the same size, and common buttons use a 40px target. Dense or custom controls can have
explicit exceptions. These sizes are application choices, not WCAG 2.1 AA
minimums. Existing MUI spacing uses an 8px base; prefer the GC spacing
scale (4, 8, 12, 16, 24 and 32px equivalents) for new styles.
The map drawing toolbar is hidden while a mobile drawer is open, except while
a drawing, edit or delete operation is active.

The application theme uses GC semantic light colours and GC blue-700 for
actions, with a separate dark palette using GC colour scales. Both themes use
distinct focus indicators. Check colour contrast, keyboard focus, text resizing,
and compact layouts when adding custom controls.
GC token guidance: https://design-system.canada.ca/en/foundations/design-tokens/using-tokens/

## Local Development

Development linting uses ESLint 10.17.x and TypeScript ESLint 8.75.x, with
patched minimatch dependencies. The lockfile includes ESLint's compatible,
patched `cross-spawn` 7.1.2 dependency; cross-spawn 8 changes the API ESLint uses.
Run `npm ci` in this directory to reproduce the audited dependency versions,
including patched React Router, follow-redirects, and Zod releases.

Install dependencies once:

```cmd
cd site
npm install
cd server
npm install
```

From the repository root, start the AAA proxy and frontend in separate
terminals with:

```cmd
site\dev.cmd
```

Or, from this directory:

```cmd
dev.cmd
```

The launcher runs `npm run start` in `site\server` and `npm run dev` in `site`.
To stop each process, close its terminal window or press `Ctrl+C` there.

### Container build

The root `Containerfile` runs `npm ci` and builds the frontend into `/site/dist`.
Copy the output to the host before deploying with the existing AWS CLI command:

```cmd
docker build -f Containerfile -t eodms-build .
docker create --name eodms-build-output eodms-build
docker cp eodms-build-output:/site/dist .\dist
docker rm eodms-build-output
aws s3 cp dist s3://<bucket>/<prefix>/ --recursive
```

Vite proxies `/aaa` through the local API proxy and routes `/search`, `/dds`,
and `/processing` to the selected target. In `proxy` mode, all four API families
use the same `EODMS_PROXY_PORT`. Production builds retain the relative paths;
the production host is responsible for serving them.

For local development, copy `.env.example` to `.env.local`:

```cmd
cd site
copy .env.example .env.local
```

`EODMS_TARGET_ENV=staging` selects the upstream for local AAA, search, DDS, and
processing requests. Change it to `production` to switch those routes to the
production domain. Set it to `proxy` with `EODMS_PROXY_PORT` to route all four
through one local port-forwarded endpoint that serves the same API paths.
The local NAPL API proxy (`/napl/...`) uses the same configured upstream:
staging, production, or the shared proxy endpoint. Restart Vite and the local
API proxy after changing the setting.
Local environment files are ignored by Git; update `.env.example` when adding
configuration variables. Built deployments use the relative `/napl/v1` URL and
are routed by their hosting environment; they do not need the local Vite proxy
or domain variables.

The NAPL experience is served from `napl-pna.html` and the InSAR candidate
search from `insar.html`; the normal app remains at `index.html`. One
`npm run build` emits all three HTML entry points and their shared assets in
`dist`, so deployments can publish the build output as a single unit.

### InSAR Stacks

Open `insar.html` directly for InSAR Stacks. It searches only RCM Image
Products, using the existing AOI, dates and collection filters, and requires
SLC products. Set the minimum footprint overlap (default 50%); definitive
orbits are required by default and can be turned off. The overlap is intersection area divided by the
larger product footprint's area, not AOI coverage.
During searches, an illustrative deformation animation appears with a cancel button.

The results summarize candidate stacks for the current search area, including
image counts, date ranges, reported beam modes, beam mnemonic, polarization,
relative orbit and satellite. Spotlight is included when its products meet
the same criteria as other modes. A stack requires the same satellite, relative
orbit, orbit direction, beam mnemonic and set of polarizations; every pair must
have different acquisition times and satisfy the overlap threshold.

Products are processed in chronological order (with ID as a tie-breaker) and
assigned to the first stack whose members all match, or to a new group. Only
groups of at least two images are shown. Each product belongs to at most one
stack, so alternative valid combinations can be omitted. The unassigned count
includes eligible products without a partner and products left in singleton
groups. Stack numbers are local to the search and may change with its results.
Stack summaries can show multiple reported beam modes when their records differ;
missing modes are not inferred.

Stacks appear as collapsible groups in the card and table views. Each image
appears once within its stack and can be individually selected, inspected or
shown on the map; the stack checkbox selects or clears the entire group.
Stack headers include the minimum pairwise overlap. Pagination and select-all
operate on whole stacks on the current page; table sorting orders images within
each stack. The stack summary can be exported as CSV with product IDs; the
existing GeoJSON and CSV product exports remain available. Search uses the
existing single AOI, including GeoJSON import, rather than independent named
sites. The InSAR results panel is separate from the EODMS results panel. These
are candidates, not a guarantee of interferometric compatibility. ScanSAR
acquisition-grid matching is not implemented.

The browser examines at most five pages and 250 products. It reports when more
products may exist, and counts unique records excluded because required fields
or usable polygon footprints are missing or unsupported (including footprints
crossing the antimeridian). Records filtered out by the search service are not
counted. Access permissions can restrict which products are returned; an
authorized account may be needed for SLC products. Relative-orbit semantics and
metadata completeness should be validated with representative RCM products.

The Collections section has a searchable picker that groups its checkbox list by
sensor type and shows all selected collection names. Reopen it to select or deselect more.
Collections without a recognized type appear under Other.

When a search request fails, its error notification includes a link to the
underlying HTTP or network error details. The notification stays visible until
dismissed so the details can be opened.

Signed-in EODMS users can track prepared downloads in the Downloads panel.
The `thumbnail` and `metafile` assets alone do not enable a direct download.
When another downloadable asset is available, both are included in the download
menu as well as being accessible from the result thumbnail and metadata views.
For results with multiple public assets, the download menu can save all listed
files to a chosen folder in browsers supporting the File System Access API.
Files are streamed one at a time; the operation stops rather than replacing an
existing file. The progress panel shows the current file and supports
cancellation; completed files remain in the folder, and an incomplete file may
remain after cancellation. The asset host must allow the site's origin through CORS.
Individual file links and Copy all links remain available as alternatives.

The EODMS header's Resources panel groups alternate access options, external data, tools, help, and SAR Toolbox
links, plus contact and feedback actions. On mobile it is available from the
overflow menu. It links to NAPL, retaining the selected language. External
links open in a new tab.

### Item links

Both experiences accept a collection ID and STAC item UUID in the page query
string, before any `#` route, for example:

```
index.html?collection=Radarsat-1-Raw&uuid=ITEM-UUID
napl-pna.html?collection=NAPL&uuid=ITEM-UUID&lang=fr
```

The app selects the collection and loads that item into the results, independent
of date, area, and filter settings. URL-encode parameter values when needed.
NAPL links must use `collection=NAPL`. Both parameters are required; unavailable
collections, missing items, and request failures are reported in the interface.

After login or token refresh, local storage's `auth-token-aaa-source` records
the AAA URL and environment reported by the local AAA proxy. Restart the proxy
to enable reporting; older sessions have no source until the next successful
login or refresh. For deployed sites the URL is the browser-facing AAA endpoint
and the upstream environment is unknown unless separately verified.

The NAPL experience is available whenever the app shows the `STAGING` badge,
always on the local Vite development server, and on production-target builds.
The staging check is determined at runtime from the active STAC endpoint, so the
same build can be deployed to staging and production.

The app automatically shows the `PROXY` badge when running through the local
Vite development server. No environment setting is needed.

## Basemaps

Vector basemaps use `esri-leaflet-vector` 5.x, including
[MapLibre 6 support (PR #249)](https://github.com/Esri/esri-leaflet-vector/pull/249),
with its required MapLibre GL JS 6.4.1-or-newer peer dependency.
Vite bundles the MapLibre module worker and its imports; the vector layer sets
that worker URL before initialization, for both development and production builds.

Coordinate entry and address/place search display a standard Leaflet pin with a
permanent two-line caption (address, then `(latitude, longitude)`), rather than a rectangle.
Address search uses the provider selected in Preferences. Coordinate entry and
right-click "Search here" use
OpenStreetMap Nominatim reverse geocoding for both provider settings, in the
current interface language. Lookup failures are reported while retaining the
point. Search extents are unchanged: coordinate entry keeps its 5-metre buffer
and address search uses the provider's bounds (or a 5-metre buffer if absent).
Pins and captions are retained when switching basemaps.
Right-clicking empty map space adds the same teardrop pin and address caption,
with a "Search here" confirmation chip and a 5-metre search buffer. It can replace
an existing location pin; drawn or imported AOIs still block this shortcut.
Confirming retains the pin; clicking away or pressing Escape cancels it.

Preferences offers OpenStreetMap, Canada Basemap - Transportation, and Arctic
SDI. Arctic SDI uses the `arctic_cascading` WMTS layer with the Canada-centered
EPSG:3573 tile matrix (zoom levels 0-10), rather than Web Mercator.
The map supports overzoom through level 18 for small result footprints: beyond
level 10 it scales the highest-resolution WMTS tiles without requesting
unsupported tile levels. This enlarges the map without adding source detail.

Switching between Arctic SDI and a Web Mercator basemap recreates the map,
including its drawing layers and interaction handlers. Search results, selected
items, and the current area of interest are retained. Every basemap change fits
the selected map's advertised native extent: the global Web Mercator tile grid
for OpenStreetMap and Canada Basemap, or the EPSG:3573 grid advertised by Arctic
SDI. This takes priority over previous result/AOI zooms on switching; subsequent
result and coordinate zoom actions still work normally. On initial load, result
zooms take priority over the saved area of interest. Arctic result extents are
fitted at fractional zoom levels in projected coordinates, including the curvature
of polar parallels. Density checks likewise
use projected coordinates. Zoom transitions are disabled so finite polar
coordinates are not extrapolated during animation, and pending zoom callbacks
cannot target a map removed by a basemap switch. Arctic panning is constrained
to the service's projected grid, with a viewport-dependent minimum zoom to
keep viewport corners inside the finite projection's inverse domain while
allowing the full advertised extent to fit.

Map layers are keyed by result ID and page position because a search response
can repeat an item ID. Numbered labels retain their result-list positions and
are removed on deselection or when switching to Points mode, without leaving
stale markers behind.

In the results table, the selection and thumbnail controls remain visible while
scrolling horizontally. Other columns continue to scroll normally.
The expand button beside the results view selector opens a larger, scrollable
table dialog with the same selection, columns, sorting, and pagination controls.
Close the dialog to return to the map and the previous results view.
Pagination shows discovered pages; the next arrow loads further pages when available.
Visited pages are kept in memory for the active search and reused when navigating.
The cache is cleared when results are cleared, a new search starts, search criteria
or the signed-in user changes, or the page is reloaded.
The Area section summarizes map search areas and can clear them all; its links
highlight the map controls for searching by location or drawing an area.
Use the zoom button beside the map's Points and Footprints controls to fit the
current page of results on the map.

NAPL free-photo searches include `open_data = TRUE`; paid-photo searches do not
filter on `open_data` and can therefore include open-data photos.

NAPL's Geometry Valid filter defaults to True, including for AOI searches.
It can be changed to False or Any; the selected value takes precedence even
when an AOI is present. Resetting the filters clears this selection.

The EODMS search panel has collapsible collections (expanded by default) and dates, with the selected
criteria summarized when closed. The collection picker hides RADARSAT-1 FRED
and includes a NAPL link in its footer. The sort icon beside Search indicates whether
results are newest-first or oldest-first. Applied collection, filter, and sort
changes take effect immediately and clear stale results. On the map, a focused EODMS item's
label offers a metadata button, the same available order/download action as its
result, and a thumbnail overlay toggle. NAPL offers the same actions alongside its thumbnail
rotation control. Map thumbnail opacity defaults to 80% and can be changed in
Preferences for both experiences; the setting is saved in the browser. Reset on the custom-date timeline clears both date
limits without leaving custom-date mode.
On desktop, map-edge controls open or close the search and results panels; the
results control appears when results are loaded.
On mobile, circular map buttons open them; the results button appears when
results are available and shows the loaded count. Search and results open in
bottom drawers, keeping the map visible; closing a drawer restores the map's
full space. The More options menu also provides access to both panels. Tour and
feedback controls sit above the map attribution. Feedback opens in a temporary
dialog with its close control in the header.

Item metadata opens in a dialog with Copy JSON and Close controls in its header.
On mobile, fields are stacked in a scrollable content area; available order and
download actions remain at the bottom. The NAPL order submit button shows the
number of cart entries, independent of their quantities; the order dialog also
summarizes the total entries and copies.

In NAPL, map thumbnails are displayed without mirroring regardless of footprint winding.
The button beside a map thumbnail's item label rotates its image clockwise in 90-degree
steps within the existing overlay footprint. This changes only the map display;
the button is red when rotated away from its original orientation. It does not
alter the source image, result geometry, or an order. The rotation
is retained while the thumbnail is shown, including across basemap changes, and
resets when the thumbnail is removed.

## GeoJSON Areas of Interest

The map's import button reads `.geojson` or `.json` files entirely in the browser.
It accepts all seven WGS84 longitude/latitude GeoJSON geometry types: Point,
MultiPoint, LineString, MultiLineString, Polygon, MultiPolygon, and
GeometryCollection, including Features and mixed FeatureCollections. It preserves
polygon holes and dissolves overlapping polygons in polygon-only collections.
The import replaces the current AOI and fits the map to the result.
Importing does not execute a search. Imported AOIs support the existing edit and
delete controls and survive basemap projection changes.

Search uses CQL2 `S_INTERSECTS(geometry, <WKT>)` predicates for
the actual imported geometry, not its bounding box. Multiple parts are joined
with a parenthesized `OR`: results may intersect any imported point, line, or
polygon. The API rejects GeometryCollection WKT literals, so these are expanded
into individual predicates. In EODMS, NAPL and InSAR Stacks, large spatial
searches are automatically split into GET requests with URLs of at most 3,500
characters, and results are combined and deduplicated by collection and item ID.
Each request uses the same dates, filters and sort settings. Date-sorted results
are merged across requests; unsorted results are interleaved. The total matched
count is unknown for split searches.
Copy Search URL is unavailable when multiple requests are required. A single
geometry or non-spatial criteria that cannot fit in one request are rejected
with an error; server or proxy limits may be lower than the client limit.
Imported points and lines are not buffered.
Selecting a location or drawing
a rectangle replaces the imported AOI with the existing bounding-box workflow.
Only the geometry is sent when searching; the source file and its properties are
not uploaded. Imported AOIs are session-only and are not saved across page reloads.

Files are limited to 2 MiB and 500 input positions in total across all features,
including polygon holes and repeated ring-closing coordinates. Nested geometry
collections are limited to 16 levels. The 500-position cap is a conservative
starting point for main-thread topology checks and Leaflet editing, not a
guarantee of a particular device's performance. FeatureCollections with some empty or null
geometries import the non-empty features with a warning and a skipped count;
collections without usable features are rejected. Feature properties, including
site names, are not retained, and results are not grouped by site. Detailed
geometries must be simplified before import; there is no silent simplification.
Malformed JSON, unsupported geometry, unsupported CRS declarations, invalid
coordinates, open or self-intersecting rings, and invalid holes are rejected
without replacing the active AOI. The legacy QGIS OGC:CRS84 declaration is
accepted; projected datasets must be reprojected to WGS84 longitude/latitude.
Standalone empty/null geometries, KML, shapefiles, GeoPackage, and reprojection
are not included. The mixed example is available at
`public/examples/ottawa-all-geometries.geojson`.

Run `node --test tests/GeoJsonAoi.test.ts` for import-validation regression tests.

## Flexible Date Searches

The custom date range uses React Aria's segmented date/time fields. Enter a
year and optionally month, day, hour, minute, and second. Trailing blank parts
set the precision; missing intermediate parts are invalid. A start year of
`1985` and an end year of `1985` includes that entire year. Start/end endpoints
expand to the beginning/end of the entered period, inclusive to the second.
An entirely blank endpoint is open; two blank endpoints omit the date restriction.
Dates use the browser's local timezone and are converted to UTC for STAC.
Times skipped by daylight-saving changes show an error rather than being shifted.

In the main search panel, Custom Date Range shows selected collection timelines
on a shared scale. The slider adjusts either endpoint by local calendar day;
blue shows collection coverage within the selected range. Blank endpoints remain
open until changed, and typed dates retain their original precision. The slider
does not limit manually entered dates to the collections' coverage.

Day limits respect month lengths and leap years. Changing month/year clamps an
existing day to the last valid day without filling any blank parts. The calendar
sets year/month/day and preserves time parts, including blanks. Delete clears a
segment; Backspace removes a digit. The inline info note explains these controls
in English and French.

Partial values, including missing intermediate parts, are retained while editing.
Search and Copy Search URL use the latest typed value immediately; changing the
date clears stale search results. Validation blocks invalid or reversed ranges
before sending requests. Search criteria are not saved across page reloads.
Date-type collection filters share the same controls and endpoint normalization.
Run `npm run test:dates` with Node.js 22.18+ for normalization regression tests.

Numeric collection filters support inclusive **Between** ranges. Enter both
endpoints; when collection filters are applied, incomplete, reversed, or
otherwise invalid ranges block search and search URL copying.
String **LIKE** filters automatically add `%` at both ends, so they match text
anywhere within the field. Existing boundary wildcards are not duplicated.

### Development preview

Open `http://127.0.0.1:5173/#/date-prototype` to try React Aria's segmented
date/time editing using the same shared control as search. Diagnostic values
report unset parts as `null`. This preview makes no requests and does not persist
dates. EN/FR and light/dark buttons use existing application preferences.

## NAPL Orders

The NAPL cart stores separate order lines, including repeated catalog UUIDs.
Logging out or ending the authenticated session clears the saved cart,
search results, selections, and result overlays, and cancels pending searches.
Cart contents survive reloads while signed in,
but are not carried over to another account.
Each line has independent media type, file format, resolution, and positive
integer quantity. Existing saved cart entries default to quantity 1. Duplicate
and remove controls operate on line IDs, not catalog UUIDs. Quantities persist
with the cart, are sent as `items[].quantity`, and appear in the confirmation
summary. The service counts total units toward its hourly limit. The displayed
Order ID prefers the API's integer `order_number`, with a UUID fallback for
older responses.

The service's `media_type_options` rules drive the per-line format and resolution
controls. Digital uses the existing digital formats; Paper Print offers Contact
Print and Enlargement, with no resolution. Only Digital requires resolution.
TIFF is the default format when available; existing compatible choices are retained.
Duplicating a line copies its quantity and all selected options.
Other media disable and omit format and resolution fields. Switching media resets incompatible choices while
retaining compatible ones; saved Contact Print/Enlargement media entries are
converted to Paper Print with the corresponding print format when the service
advertises the new rules. Older services without these rules retain their
previous all-fields behavior until upgraded.

Each line also has optional boolean selections: Flight Line Index Map, Calibration Report,
and Letter of Certification. Each option is either selected (true), not selected (false),
or not requested (undefined). The service lists available boolean options via
`flight_line_index_map`, `calibration_report`, and `letter_of_certification` arrays.
Selections persist in the cart and are copied with duplicated lines. The request carries
these options only when explicitly selected. The confirmation summary shows each line's
choice. Older saved lines have no assumed selections.

## Production Build

User registration, profile viewing, editing, and password changes are disabled by default.
Their implementation is preserved behind `VITE_ENABLE_USER_PROFILE=true`.
Only enable it once the AAA users API is ready. This is a build-time setting:
restart Vite for development, or rebuild and redeploy for production.
Login, token refresh, and logout are unaffected.

Like the EODMS CLI, registration uses `POST /aaa/v1/users`, and profile
retrieval and updates use `GET` and `PATCH /aaa/v1/users/{username}` with a
Bearer access token. Profile language codes returned as `en` or `fr` are
displayed and submitted as `English` or `French`.

Build the frontend with:

```cmd
cd site
npm run build
```

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
