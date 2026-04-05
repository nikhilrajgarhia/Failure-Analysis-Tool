# Code Documentation

This document describes the main project-owned variables, state values, helper functions, and exported functions in the Failure Analysis Tool codebase.

## Project Structure

- Frontend: React + TypeScript application under `src/app`
- Backend: Express + Node.js API under `backend/server.js`
- Persistence: JSON files under `backend/data`
- Excel parsing: `xlsx`
- Charts: `recharts`
- Icons: `lucide-react`
- Styling: Tailwind utility classes

## Shared Types

### `src/app/types.ts`

#### `Failure`
Represents one parsed test case row from an uploaded sheet.

Fields:
- `id`: Unique failure row identifier.
- `testCase`: Test case ID from the sheet.
- `status`: Parsed status such as `Passed` or `Failed`.
- `errorCode`: Failure error code when available.
- `errorMessage`: Failure message when available.
- `fixProvided`: User-entered fix text saved from Test Case Level Analysis.
- `refNo`: Reference number for the row.
- `functionId`: Function ID parsed from the sheet.
- `operation`: Operation/action value for the row.
- `category`: Failure category.
- `severity`: Failure severity.
- `component`: Impacted component/module.
- `date`: Execution date for the row.
- `description`: Row description or fallback failure message.
- `batRefNo`: Batch reference number.
- `testpack`: Testpack identifier.

#### `Dataset`
Represents one uploaded workbook after parsing.

Fields:
- `id`: Unique dataset identifier.
- `filename`: Original uploaded file name.
- `date`: Dataset-level execution date shown in the UI.
- `batRefNo`: Dataset-level batch reference number.
- `testpack`: Dataset-level testpack value.
- `sourceSheet`: Worksheet used as the primary parsing source.
- `failures`: Array of parsed `Failure` rows.

#### `CommonFailureTag`
Stores categorisation details for a grouped failure signature.

Fields:
- `errorCode`: Error code used for grouping.
- `errorMessage`: Error message used for grouping.
- `category`: Category label stored for the signature.
- `fixRequired`: Fix guidance captured by the user.

#### `ExpectedFailureEntry`
Represents a saved reusable failure reference on the Common/Expected Failures page.

Fields:
- `id`: Unique entry identifier.
- `errorCode`: Failure error code.
- `errorMessage`: Failure error message.
- `releaseDetails`: Release number/details entered by the user.
- `fixRequired`: Required fix text.
- `impactedAreas`: Impacted areas text.
- `createdAt`: Creation date.
- `clarificationMessage`: Legacy clarification field kept in the stored shape.
- `duplicateJustification`: User justification when saving a duplicate reference.

## Frontend

### `src/app/App.tsx`

Purpose:
- Root app component.
- Mounts the router provider.

Functions:
- `App()`: Renders `RouterProvider` with the configured router.

### `src/app/routes.ts`

Purpose:
- Defines page routing for the application.

Variables:
- `router`: Browser router containing the root layout and child pages.

Routes:
- `/`: Dashboard
- `/comparison`: Compare Sheets
- `/common-failures`: Failure Categorisation
- `/expected-failures`: Common/Expected Failures

### `src/app/Root.tsx`

Purpose:
- Global layout and application state owner.
- Loads data from the backend.
- Exposes shared actions to all pages through outlet context.

#### `RootContextType`
Context contract shared with nested pages.

Context values:
- `datasets`: All uploaded datasets.
- `commonFailureTags`: Saved failure categorisation records keyed by error code + message.
- `expectedFailures`: Saved Common/Expected Failure references.
- `activeDatasetId`: Currently selected dataset on Dashboard.
- `uploadWarning`: Duplicate-upload warning message.
- `clearUploadWarning()`: Clears the warning banner.
- `setActiveDatasetId(id)`: Switches the active dataset.
- `removeDataset(idToRemove, e)`: Deletes one uploaded dataset.
- `handleFileUpload(files)`: Uploads one or many files.
- `updateFailureFix(datasetId, failureId, fixProvided)`: Saves Fix Provided text for a testcase.
- `updateCommonFailureTag(errorCode, errorMessage, category, fixRequired)`: Saves failure categorisation details.
- `createExpectedFailure(payload)`: Creates a Common/Expected Failure reference.
- `updateExpectedFailure(id, payload)`: Updates an existing reference.
- `deleteExpectedFailure(id)`: Deletes a reference.
- `isProcessing`: Upload/loading flag.

#### State Variables
- `datasets`: In-memory copy of uploaded datasets from `/api/datasets`.
- `commonFailureTags`: In-memory copy of `/api/common-failure-tags`.
- `expectedFailures`: In-memory copy of `/api/expected-failures`.
- `activeDatasetId`: Current Dashboard tab selection.
- `isProcessing`: True while uploads are running.
- `isInitialized`: Prevents the app from rendering before initial backend data is loaded.
- `uploadWarning`: Duplicate upload warning shown on Dashboard.

#### Functions
- `clearUploadWarning()`: Sets `uploadWarning` to `null`.
- `loadData()`: Internal async loader inside `useEffect`; fetches datasets, common tags, and expected failures in parallel.
- `handleFileUpload(files)`: Uploads multiple files, skips duplicates, updates local dataset state, and raises warning/alert messages.
- `removeDataset(idToRemove, e)`: Deletes a dataset on the backend, then removes it locally and adjusts the active dataset if needed.
- `updateFailureFix(datasetId, failureId, fixProvided)`: Persists Fix Provided text and replaces the updated dataset in local state.
- `createExpectedFailure(payload)`: Saves a new reusable failure reference and refreshes `expectedFailures`.
- `deleteExpectedFailure(id)`: Deletes a saved reference and refreshes `expectedFailures`.
- `updateExpectedFailure(id, payload)`: Updates a saved reference and refreshes `expectedFailures`.
- `updateCommonFailureTag(errorCode, errorMessage, category, fixRequired)`: Persists grouped failure metadata and refreshes `commonFailureTags`.

Notes:
- Initial data load runs once on mount.
- Another `useEffect` keeps `activeDatasetId` valid if datasets are removed.
- This component also renders the top navigation bar and page shell.

### `src/app/lib/api.ts`

Purpose:
- Small frontend API client for backend communication.

Variables:
- `API_BASE_URL`: Base URL for all API calls. Uses `VITE_API_BASE_URL` when provided, otherwise defaults to `/api`.

Functions:
- `apiFetch<T>(path, init?)`: Shared fetch wrapper. Parses JSON/text, throws backend error messages, and returns typed data.
- `fetchDatasets()`: Gets all datasets.
- `fetchCommonFailureTags()`: Gets saved failure categorisation records.
- `fetchExpectedFailures()`: Gets saved failure references.
- `uploadDataset(file)`: Uploads one Excel/CSV file using `FormData`.
- `deleteDataset(id)`: Deletes a dataset by id.
- `updateFailureFix(datasetId, failureId, fixProvided)`: Saves Fix Provided text for one failure row.
- `updateCommonFailureTag(errorCode, errorMessage, category, fixRequired)`: Saves grouped failure categorisation details.
- `createExpectedFailure(payload)`: Creates a saved failure reference.
- `updateExpectedFailure(id, payload)`: Updates a saved failure reference.
- `deleteExpectedFailure(id)`: Deletes a saved failure reference.

### `src/app/Dashboard.tsx`

Purpose:
- Upload entry point.
- Dataset selector.
- Overview metrics, charts, filters, export, and failure table for the selected dataset.

#### Context Values Used
- `datasets`
- `activeDatasetId`
- `uploadWarning`
- `clearUploadWarning`
- `setActiveDatasetId`
- `removeDataset`
- `handleFileUpload`
- `isProcessing`

#### State Variables
- `filterCategory`: Selected category filter.
- `filterSeverity`: Selected severity filter.
- `filterComponent`: Selected component filter.

#### Derived Variables
- `activeDataset`: Dataset matching `activeDatasetId`.
- `failures`: Failures of the active dataset.
- `filteredFailures`: Failures after category, severity, and component filtering.
- `categories`: Unique category list for filters/cards.
- `severities`: Unique severity list for filters.
- `components`: Unique component list for filters/cards.
- `categoryData`: Chart-ready counts by category.
- `severityData`: Chart-ready counts by severity.
- `trendData`: Chart-ready counts by date.
- `criticalCount`: Number of filtered failures with severity `critical`.

#### Functions
- Upload warning `useEffect`: Auto-hides duplicate upload warning after 5 seconds.
- `handleExport()`: Exports `filteredFailures` to an Excel file using `xlsx`.

Notes:
- Allows multi-file upload from Dashboard.
- Shows dataset-level `Execution Date`, `BAT_REF_NO`, and `Testpack ID` for the active sheet.

### `src/app/Comparison.tsx`

Purpose:
- Compares datasets belonging to the same testpack.
- Shows metrics table, charts, and the expandable Test Case Level Analysis table.
- Supports drag-and-drop column reordering.

#### Constants
- `COLORS`: Shared chart colors.
- `TEST_CASES_PER_PAGE`: Page size for Test Case Level Analysis.
- `SELECTED_TESTPACK_STORAGE_KEY`: Local storage key for remembering selected testpack.

#### Helper Functions
- `isFailedStatus(status)`: Returns true when the status is exactly `failed` after normalization.
- `normalizeTestCaseId(value)`: Cleans quotes, tab characters, and whitespace from testcase IDs.
- `dedupeTestCaseEntries(entries)`: Removes repeated expanded-row entries that have the same status/error/message/description/date combination.

#### Context Values Used
- `datasets`
- `updateFailureFix`

#### State Variables
- `selectedTestpackState`: Stored testpack selection before validation against available testpacks.
- `expandedTestCases`: Set of testcase IDs whose rows are expanded.
- `isMetricsExpanded`: Controls Metrics Overview collapse/expand.
- `areChartsExpanded`: Controls charts collapse/expand.
- `isAnalysisExpanded`: Controls Test Case Level Analysis collapse/expand.
- `testCaseSearch`: Search text for testcase filtering.
- `showFailedOnly`: Filter toggle to display only testcase rows that fail in at least one compared sheet.
- `currentPage`: Current analysis-table page.
- `fixDrafts`: Unsaved textarea values for `Fix Provided` by dataset/failure key.
- `savingFixKeys`: Tracks rows currently saving Fix Provided.
- `metricsColumnOrder`: User-controlled display order for Metrics Overview columns.
- `draggedMetricsDatasetId`: Column currently being dragged in Metrics Overview.
- `dragOverMetricsDatasetId`: Drop target highlight for Metrics Overview.
- `analysisColumnOrder`: User-controlled display order for Test Case Level Analysis columns.
- `draggedDatasetId`: Column currently being dragged in analysis table.
- `dragOverDatasetId`: Drop target highlight for analysis table.

#### Derived Variables
- `testpacks`: Unique testpack list from uploaded datasets.
- `selectedTestpack`: Valid active testpack value; falls back to the first available option.
- `datasetsToCompare`: Datasets filtered to the selected testpack and sorted by date.
- `comparisonData`: Metrics summary per dataset for totals, criticals, categories, and components.
- `severityComparisonData`: Chart-ready matrix of severity counts across datasets.
- `datasetTestCases`: Dataset list with cleaned testcase IDs.
- `testCaseMatrix`: Nested map of `testcase -> datasetId -> matching failure rows`.
- `uniqueTestCases`: Sorted unique testcase IDs for the selected testpack.
- `reorderedMetricsDatasets`: Datasets ordered by `metricsColumnOrder`.
- `reorderedComparisonData`: Summary rows aligned with `reorderedMetricsDatasets`.
- `reorderedDatasetTestCases`: Datasets ordered by `analysisColumnOrder`.
- `filteredTestCases`: Testcase IDs after search and failed-only filtering.
- `totalPages`: Page count for analysis rows.
- `paginatedTestCases`: Slice of testcase IDs shown on the current page.

#### Functions
- selected testpack `useEffect`: Saves the chosen testpack in local storage.
- metrics order `useEffect`: Keeps `metricsColumnOrder` aligned with currently available datasets.
- analysis order `useEffect`: Keeps `analysisColumnOrder` aligned with currently available datasets.
- pagination reset `useEffect`: Resets to page 1 when testpack/search/filter changes.
- pagination clamp `useEffect`: Prevents `currentPage` from exceeding `totalPages`.
- `toggleExpandedTestCase(testCase)`: Expands or collapses one testcase row.
- `getFixKey(datasetId, failureId)`: Creates a stable key for Fix Provided state maps.
- `handleFixDraftChange(datasetId, failureId, value)`: Updates local textarea drafts.
- `handleFixSave(datasetId, failureId, currentValue?)`: Persists Fix Provided text to the backend.
- `moveMetricsColumn(sourceDatasetId, targetDatasetId)`: Reorders Metrics Overview columns.
- `handleMetricsColumnDragStart(datasetId)`: Starts metrics drag tracking.
- `handleMetricsColumnDragOver(event, datasetId)`: Marks current metrics drop target.
- `handleMetricsColumnDrop(targetDatasetId)`: Commits Metrics Overview reordering.
- `handleMetricsColumnDragEnd()`: Clears metrics drag state.
- `moveAnalysisColumn(sourceDatasetId, targetDatasetId)`: Reorders Test Case Level Analysis columns.
- `handleColumnDragStart(datasetId)`: Starts analysis-table drag tracking.
- `handleColumnDragOver(event, datasetId)`: Marks current analysis drop target.
- `handleColumnDrop(targetDatasetId)`: Commits analysis-table reordering.
- `handleColumnDragEnd()`: Clears analysis drag state.

Behavior Notes:
- Testcase IDs display once in collapsed rows.
- Expanded rows show pass/fail details only after expansion.
- Failed entries show `Ref No`, `Function ID`, `Operation`, `Error Code`, `Error MSG`, and editable `Fix Provided`.
- Passed entries show `Pass` plus `Ref No`, `Function ID`, and `Operation`.
- Failed testcase IDs are styled in red.

### `src/app/CommonFailures.tsx`

Purpose:
- Groups failed signatures by `Error Code + Error Msg`.
- Lets the user compare one or multiple uploaded files of the same testpack.
- Saves `Fix Required` for grouped failures.

#### Constants and Helpers
- `COMMON_FAILURES_PER_PAGE`: Page size for grouped failure records.
- `SELECTED_TESTPACK_STORAGE_KEY`: Local storage key for the page’s selected testpack.
- `isFailedStatus(status)`: Identifies failed rows.
- `normalizeValue(value)`: Trims and stringifies values.
- `createCommonFailureKey(errorCode, errorMessage)`: Builds a stable grouping key.

#### Context Values Used
- `datasets`
- `commonFailureTags`
- `updateCommonFailureTag`

#### State Variables
- `selectedTestpackState`: Raw stored testpack selection.
- `selectedDatasetIds`: Set of checked datasets used in comparison.
- `isFileSelectorExpanded`: Collapse state for the Select Uploaded Files panel.
- `searchTerm`: Search input for grouped failures.
- `currentPage`: Current page in grouped-failure results.
- `fixRequiredDrafts`: Unsaved Fix Required textarea values keyed by grouped failure key.
- `savingKeys`: Tracks grouped failures currently being saved.

#### Derived Variables
- `testpacks`: Unique testpack list.
- `selectedTestpack`: Valid active testpack for the page.
- `availableDatasets`: Uploaded datasets belonging to the selected testpack.
- `datasetsToCompare`: Checked datasets only.
- `commonFailures`: Grouped failed signatures with occurrence counts, testcase IDs, participating files, batch/execution details, and saved fix text.
- `filteredCommonFailures`: Search-filtered grouped failures.
- `totalPages`: Page count for grouped failures.
- `paginatedCommonFailures`: Visible page slice.

#### Functions
- selected testpack `useEffect`: Saves selected testpack to local storage.
- dataset selection `useEffect`: Defaults selection to all datasets in the chosen testpack.
- page reset `useEffect`: Resets pagination when search/testpack/selection changes.
- page clamp `useEffect`: Prevents page overflow.
- `handleFixRequiredChange(key, value)`: Updates local Fix Required draft text.
- `handleFixRequiredSave(key, errorCode, errorMessage, currentFixRequired)`: Saves Fix Required to the backend.
- `toggleDatasetSelection(datasetId)`: Toggles one dataset checkbox.

Behavior Notes:
- Grouping happens only on failed rows.
- When multiple files are selected, identical signatures are merged and their `BAT_REF_NO | Execution Date` pairs are listed line by line in one cell.

### `src/app/ExpectedFailures.tsx`

Purpose:
- Lets users log reusable/common failure references for future lookup.
- Supports duplicate warnings, edit, delete, filters, search, and detail popup.

#### Constant and Helper
- `EXPECTED_FAILURES_PER_PAGE`: Page size for saved references.
- `normalizeValue(value)`: Lowercase trimmed normalizer used for duplicate/search matching.

#### Context Values Used
- `expectedFailures`
- `createExpectedFailure`
- `updateExpectedFailure`
- `deleteExpectedFailure`

#### State Variables
- `searchTerm`: Search filter for logged references.
- `selectedRelease`: Release filter dropdown value.
- `currentPage`: Current page in logged references.
- `isAddReferenceExpanded`: Collapse state for the Add Failure Reference form.
- `isSubmitting`: Save/update in-progress flag.
- `deletingId`: Row currently being deleted.
- `editingEntryId`: Entry id currently being edited.
- `selectedEntry`: Entry currently opened in the detail popup.
- `formState`: Form model containing `errorCode`, `errorMessage`, `releaseDetails`, `fixRequired`, `impactedAreas`, and `duplicateJustification`.

#### Derived Variables
- `releaseOptions`: Distinct release values for filter dropdown.
- `filteredEntries`: Logged references after release + text search filtering.
- `matchingEntries`: Existing entries partially matching the current form values.
- `hasExactMatch`: True when `errorCode + errorMessage + releaseDetails` already exists.
- `totalPages`: Page count.
- `paginatedEntries`: Page slice of logged references.
- `isEditDirty`: Enables `Update Reference` only when the edited values differ from the saved entry.

#### Functions
- `resetForm()`: Clears edit mode and restores empty form values.
- page clamp `useEffect`: Keeps `currentPage` valid.
- page reset `useEffect`: Resets page when search or release filter changes.
- `handleSubmit(event)`: Validates required fields, enforces duplicate justification when needed, then creates or updates a reference.
- `handleEdit(entry)`: Loads a table row into the form for editing.
- `handleDelete(id)`: Deletes one logged reference.

Behavior Notes:
- Duplicate detection uses `Failure Error Code + Failure Error Message + Release Number/Details`.
- Duplicate records are allowed, but `Duplicate Justification` is mandatory.
- Clicking `Failure Error Code` or `Failure Error Message` opens a popup showing the full record.

## Reusable Components

### `src/app/components/FileUpload.tsx`

Purpose:
- Reusable upload card used when no datasets exist.

Props:
- `onFileUpload(files)`: Upload callback.
- `isProcessing`: Disables file input and changes button text.

Functions:
- `handleFileChange(e)`: Passes selected files upward and clears the input value.

### `src/app/components/StatCard.tsx`

Purpose:
- Small metric card used on the Dashboard.

Props:
- `title`: Metric label.
- `value`: Metric value.
- `icon`: Optional icon.
- `color`: Optional icon background color.

Functions:
- `StatCard(...)`: Renders one stats tile.

### `src/app/components/FilterBar.tsx`

Purpose:
- Dashboard filter row and export trigger.

Props:
- `categories`: Category options.
- `severities`: Severity options.
- `components`: Component options.
- `onCategoryChange(category)`: Category selection callback.
- `onSeverityChange(severity)`: Severity selection callback.
- `onComponentChange(component)`: Component selection callback.
- `onExport()`: Export action.

Functions:
- `FilterBar(...)`: Renders dropdown filters and the export button.

### `src/app/components/AnalysisCharts.tsx`

Purpose:
- Dashboard chart block using `recharts`.

Props:
- `categoryData`: Pie chart dataset.
- `severityData`: Bar chart dataset.
- `trendData`: Time-series bar chart dataset.

Variables:
- `COLORS`: Shared pie slice colors.

Functions:
- `AnalysisCharts(...)`: Renders category, severity, and trend charts.

### `src/app/components/FailureTable.tsx`

Purpose:
- Dashboard table for the currently selected dataset’s failures.

Types and Props:
- Local `Failure` interface: Table row shape needed by the component.
- `FailureTableProps.failures`: Rows to render.
- `FailureTableProps.onFilterChange`: Optional callback placeholder; currently not used in rendering.

Functions:
- `getSeverityColor(severity)`: Returns Tailwind badge classes by severity level.
- `FailureTable(...)`: Renders the failure table.

## Backend

### `backend/server.js`

Purpose:
- Express backend for uploads, persistence, parsing, and frontend static hosting.

#### Top-Level Variables
- `__filename`: Current file path derived from ESM utilities.
- `__dirname`: Directory of `server.js`.
- `dataDir`: Folder holding persisted JSON files.
- `dataFile`: Dataset storage JSON path.
- `commonFailureTagsFile`: Grouped failure metadata storage path.
- `expectedFailuresFile`: Saved failure reference storage path.
- `upload`: `multer` upload middleware using in-memory storage and 10 MB file-size limit.
- `app`: Express application instance.
- `port`: Server port, defaulting to `4000`.
- `frontendDistPath`: Built frontend directory served statically by Express.

#### Helper Functions
- `normalizeHeaderKey(value)`: Converts Excel column headers into a normalized uppercase key so multiple header spellings can be matched reliably.
- `todayIso()`: Returns today’s date in `YYYY-MM-DD` format.
- `normalizeDate(value)`: Converts Date or string-like values into a normalized date string, falling back to today when missing.
- `normalizeCellValue(value, fallback = '')`: Trims a cell value and returns a fallback for empty values.
- `normalizeTestCaseId(value)`: Cleans quotes/tabs from testcase IDs.
- `createCommonFailureKey(errorCode, errorMessage)`: Builds the storage/grouping key for common failures.
- `selectWorksheet(workbook)`: Chooses the primary worksheet, preferring a sheet named `data`.
- `getWorksheetByName(workbook, worksheetName)`: Finds a worksheet by case-insensitive name.
- `getWorksheetRows(worksheet)`: Converts a worksheet to JSON rows and removes completely blank rows.
- `getRowValue(row, keys, fallback = '')`: Reads the first matching value from a row across multiple possible column names.
- `getSheetValue(rows, keys, fallback = '')`: Reads the first matching value across multiple rows.
- `getSheetRowsByName(workbook, worksheetName)`: Returns parsed rows for a named sheet.
- `ensureDataStore()`: Creates the `backend/data` folder and initializes JSON files when missing.
- `readDatasets()`: Loads datasets from disk.
- `writeDatasets(datasets)`: Persists datasets to disk.
- `readCommonFailureTags()`: Loads saved common-failure metadata.
- `writeCommonFailureTags(tags)`: Persists common-failure metadata.
- `readExpectedFailures()`: Loads saved Common/Expected Failures entries.
- `writeExpectedFailures(entries)`: Persists Common/Expected Failures entries.
- `parseDataset(file)`: Parses an uploaded workbook into the frontend `Dataset` shape.

#### `parseDataset(file)` Details
Main extracted dataset-level values:
- `date`: Read from `EXE_DT` / execution-date columns, preferring the `Verification_point` sheet.
- `batRefNo`: Read from `BAT_REF_NO`, preferring the `Verification_point` sheet.
- `testpack`: Read from `Testpack ID` / `TESTPACK`, preferring the `Data` sheet.
- `sourceSheet`: Primary sheet used for row parsing, usually `data`.

Main extracted failure-row values:
- `id`
- `testCase`
- `status`
- `errorCode`
- `errorMessage`
- `fixProvided`
- `refNo`
- `functionId`
- `operation`
- `category`
- `severity`
- `component`
- `date`
- `description`
- `batRefNo`
- `testpack`

#### API Routes
- `GET /health`: Simple health check.
- `GET /api/datasets`: Returns all uploaded datasets.
- `GET /api/datasets/:id`: Returns one dataset by id.
- `POST /api/datasets/upload`: Uploads one file, rejects duplicate filenames, parses workbook content, and stores the resulting dataset.
- `DELETE /api/datasets/:id`: Deletes one dataset.
- `PATCH /api/common-failure-tags`: Creates or updates grouped failure metadata keyed by `Error Code + Error Msg`.
- `GET /api/common-failure-tags`: Returns all grouped failure metadata.
- `GET /api/expected-failures`: Returns all saved failure references.
- `POST /api/expected-failures`: Creates a failure reference. Requires all main fields and also requires duplicate justification for exact duplicates.
- `PATCH /api/expected-failures/:id`: Updates an existing failure reference with the same duplicate-validation rule.
- `DELETE /api/expected-failures/:id`: Deletes a failure reference.
- `PATCH /api/datasets/:datasetId/failures/:failureId/fix`: Saves `Fix Provided` for one failure row inside one dataset.

#### Static Hosting Behavior
- `app.use(express.static(frontendDistPath))`: Serves built frontend assets from `dist`.
- Non-API fallback middleware: Sends `dist/index.html` for SPA navigation routes.

#### Error Handling and Startup
- Final error middleware converts thrown errors into JSON `{ error: message }` responses.
- `ensureDataStore()` runs before `app.listen(...)`.
- Server listens on `0.0.0.0`, allowing access from the local machine and same-network devices when firewall/network rules allow it.

## Suggested Reading Order

If you are onboarding to the codebase, this order is the fastest:
1. `src/app/types.ts`
2. `src/app/lib/api.ts`
3. `src/app/Root.tsx`
4. `src/app/Dashboard.tsx`
5. `src/app/Comparison.tsx`
6. `src/app/CommonFailures.tsx`
7. `src/app/ExpectedFailures.tsx`
8. `backend/server.js`
