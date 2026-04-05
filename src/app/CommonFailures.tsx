import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router';
import { ChevronDown, ChevronRight, Filter, Tags } from 'lucide-react';
import { RootContextType } from './Root';

const COMMON_FAILURES_PER_PAGE = 20;
const SELECTED_TESTPACK_STORAGE_KEY =
  'failure-analysis:failure-categorisation-selected-testpack';

function isFailedStatus(status?: string) {
  return status?.trim().toLowerCase() === 'failed';
}

function normalizeValue(value?: string) {
  return String(value || '').trim();
}

function createCommonFailureKey(
  errorCode?: string,
  errorMessage?: string,
) {
  return [
    normalizeValue(errorCode).toUpperCase(),
    normalizeValue(errorMessage).toUpperCase(),
  ].join('::');
}

export function CommonFailures() {
  const { datasets, commonFailureTags, updateCommonFailureTag } =
    useOutletContext<RootContextType>();

  const testpacks = useMemo(() => {
    const list = Array.from(
      new Set(datasets.map((dataset) => dataset.testpack || 'N/A')),
    );
    return list.sort();
  }, [datasets]);

  const [selectedTestpackState, setSelectedTestpackState] =
    useState<string | null>(() => {
      if (typeof window === 'undefined') {
        return null;
      }

      return (
        window.localStorage.getItem(
          SELECTED_TESTPACK_STORAGE_KEY,
        ) || null
      );
    });
  const [selectedDatasetIds, setSelectedDatasetIds] = useState<
    Set<string>
  >(new Set());
  const [isFileSelectorExpanded, setIsFileSelectorExpanded] =
    useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [fixRequiredDrafts, setFixRequiredDrafts] = useState<
    Record<string, string>
  >({});
  const [savingKeys, setSavingKeys] = useState<Set<string>>(
    new Set(),
  );

  const selectedTestpack =
    selectedTestpackState &&
    testpacks.includes(selectedTestpackState)
      ? selectedTestpackState
      : testpacks[0] || 'N/A';

  useEffect(() => {
    if (typeof window === 'undefined' || !selectedTestpack) {
      return;
    }

    window.localStorage.setItem(
      SELECTED_TESTPACK_STORAGE_KEY,
      selectedTestpack,
    );
  }, [selectedTestpack]);

  const availableDatasets = useMemo(() => {
    return datasets.filter(
      (dataset) => (dataset.testpack || 'N/A') === selectedTestpack,
    );
  }, [datasets, selectedTestpack]);

  useEffect(() => {
    setSelectedDatasetIds(
      new Set(availableDatasets.map((dataset) => dataset.id)),
    );
  }, [availableDatasets]);

  const datasetsToCompare = useMemo(() => {
    return availableDatasets.filter((dataset) =>
      selectedDatasetIds.has(dataset.id),
    );
  }, [availableDatasets, selectedDatasetIds]);

  const commonFailures = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        errorCode: string;
        errorMessage: string;
        occurrenceCount: number;
        testcaseIds: Set<string>;
        files: Set<string>;
        batchExecutionDetails: Set<string>;
      }
    >();

    datasetsToCompare.forEach((dataset) => {
      dataset.failures
        .filter((failure) => isFailedStatus(failure.status))
        .forEach((failure) => {
          const errorCode = normalizeValue(failure.errorCode) || 'N/A';
          const errorMessage =
            normalizeValue(
              failure.errorMessage || failure.description,
            ) || 'N/A';
          const key = createCommonFailureKey(
            errorCode,
            errorMessage,
          );

          if (!grouped.has(key)) {
              grouped.set(key, {
                key,
                errorCode,
                errorMessage,
                occurrenceCount: 0,
                testcaseIds: new Set(),
                files: new Set(),
                batchExecutionDetails: new Set(),
              });
            }

          const entry = grouped.get(key);
          if (!entry) {
            return;
          }

          entry.occurrenceCount += 1;
          if (failure.testCase && failure.testCase !== 'Unknown') {
            entry.testcaseIds.add(failure.testCase);
          }
          entry.files.add(dataset.filename);
          entry.batchExecutionDetails.add(
            `BAT_REF_NO: ${dataset.batRefNo || 'N/A'} | Execution Date: ${dataset.date || 'N/A'}`,
          );
        });
    });

    return Array.from(grouped.values())
      .map((entry) => ({
        ...entry,
        fixRequired:
          commonFailureTags[entry.key]?.fixRequired || '',
        testcaseIds: Array.from(entry.testcaseIds).sort(),
        files: Array.from(entry.files).sort(),
        batchExecutionDetails: Array.from(
          entry.batchExecutionDetails,
        ).sort(),
      }))
      .sort((left, right) => {
        if (right.occurrenceCount !== left.occurrenceCount) {
          return right.occurrenceCount - left.occurrenceCount;
        }

        return left.errorCode.localeCompare(right.errorCode);
      });
  }, [commonFailureTags, datasetsToCompare]);

  const filteredCommonFailures = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return commonFailures;
    }

    return commonFailures.filter((failure) =>
      [
        failure.errorCode,
        failure.errorMessage,
        failure.testcaseIds.join(' '),
        failure.fixRequired,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [commonFailures, searchTerm]);

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredCommonFailures.length / COMMON_FAILURES_PER_PAGE,
    ),
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedTestpack, selectedDatasetIds]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedCommonFailures = useMemo(() => {
    const startIndex =
      (currentPage - 1) * COMMON_FAILURES_PER_PAGE;
    return filteredCommonFailures.slice(
      startIndex,
      startIndex + COMMON_FAILURES_PER_PAGE,
    );
  }, [currentPage, filteredCommonFailures]);

  const handleFixRequiredChange = (
    key: string,
    value: string,
  ) => {
    setFixRequiredDrafts((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const handleFixRequiredSave = async (
    key: string,
    errorCode: string,
    errorMessage: string,
    currentFixRequired: string,
  ) => {
    const nextFixRequired =
      fixRequiredDrafts[key] ?? currentFixRequired ?? '';

    setSavingKeys((previous) => {
      const next = new Set(previous);
      next.add(key);
      return next;
    });

    try {
      await updateCommonFailureTag(
        errorCode,
        errorMessage,
        '',
        nextFixRequired,
      );
      setFixRequiredDrafts((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    } catch (error) {
      console.error('Failed to save failure categorisation details:', error);
      alert(
        'Failed to save failure categorisation details. Please make sure the backend is running.',
      );
    } finally {
      setSavingKeys((previous) => {
        const next = new Set(previous);
        next.delete(key);
        return next;
      });
    }
  };

  const toggleDatasetSelection = (datasetId: string) => {
    setSelectedDatasetIds((previous) => {
      const next = new Set(previous);
      if (next.has(datasetId)) {
        next.delete(datasetId);
      } else {
        next.add(datasetId);
      }
      return next;
    });
  };

  if (datasets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white p-16 shadow-sm">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-blue-50 text-blue-500">
          <Tags className="h-10 w-10" />
        </div>
        <h2 className="mb-2 text-2xl font-bold text-gray-800">
          Failure Categorisation
        </h2>
        <p className="max-w-md text-center text-gray-500">
          Upload at least one dataset to group failed signatures and
          capture fix requirements by Error Code and Error Msg.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-gray-900">
            Failure Categorisation
          </h1>
          <p className="text-gray-600">
            Group failed cases by Error Code and Error Msg, then capture the fix required.
          </p>
        </div>

        {testpacks.length > 1 && (
          <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
            <Filter className="h-5 w-5 text-gray-400" />
            <div className="flex flex-col">
              <label
                htmlFor="common-failures-testpack-select"
                className="text-xs font-semibold uppercase text-gray-500"
              >
                Select Testpack
                <span className="text-red-500"> *</span>
              </label>
              <select
                id="common-failures-testpack-select"
                value={selectedTestpack}
                onChange={(event) =>
                  setSelectedTestpackState(event.target.value)
                }
                className="cursor-pointer border-none bg-transparent text-sm font-medium text-gray-900 outline-none focus:ring-0"
              >
                {testpacks.map((testpack) => (
                  <option key={testpack} value={testpack}>
                    {testpack}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </header>

      <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
          <h3 className="text-lg font-semibold text-gray-800">
            Failure Signatures
          </h3>
        </div>
        <div className="p-6">
          <div className="mb-6 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
            <button
              type="button"
              onClick={() =>
                setIsFileSelectorExpanded((previous) => !previous)
              }
              className="flex w-full items-center justify-between px-4 py-4 text-left"
            >
              <div>
                <h4 className="text-sm font-semibold text-gray-800">
                  Select Uploaded Files
                  <span className="text-red-500"> *</span>
                </h4>
                <p className="text-xs text-gray-500">
                  Choose one file or multiple files for comparison.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500">
                <span>{selectedDatasetIds.size} selected</span>
                {isFileSelectorExpanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </div>
            </button>
            {isFileSelectorExpanded && (
              <div className="border-t border-gray-200 p-4">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <div className="text-xs text-gray-500">
                    Pick the uploaded files to include in failure categorisation.
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDatasetIds(
                          new Set(
                            availableDatasets.map(
                              (dataset) => dataset.id,
                            ),
                          ),
                        )
                      }
                      className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-white"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDatasetIds(new Set())}
                      className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-white"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {availableDatasets.map((dataset) => (
                    <label
                      key={dataset.id}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-200 bg-white px-3 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDatasetIds.has(dataset.id)}
                        onChange={() =>
                          toggleDatasetSelection(dataset.id)
                        }
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {dataset.testpack || 'N/A'}
                        </p>
                        <p className="text-xs text-gray-500">
                          BAT_REF_NO: {dataset.batRefNo || 'N/A'}
                        </p>
                        <p className="text-xs text-gray-500">
                          Execution Date: {dataset.date || 'N/A'}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mb-4 flex items-center justify-between gap-4">
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search by Error Code, Error Msg, Testcase ID or Fix Required"
              className="w-full max-w-xl rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <span className="shrink-0 text-sm text-gray-500">
              {filteredCommonFailures.length} row(s)
            </span>
          </div>

          {filteredCommonFailures.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-200 p-8 text-center text-gray-500">
              {selectedDatasetIds.size === 0
                ? 'Select at least one uploaded file to view failure signatures.'
                : 'No failed signatures found for the selected file set.'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Error Code
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Error Msg
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Occurrences
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        BAT_REF_NO / Execution Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Testcase IDs
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Fix Required
                        <span className="text-red-500"> *</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {paginatedCommonFailures.map((failure) => (
                      <tr key={failure.key}>
                        <td className="px-4 py-4 align-top text-sm font-medium text-gray-900">
                          {failure.errorCode}
                        </td>
                        <td className="px-4 py-4 align-top text-sm text-gray-700">
                          <div className="max-w-xl break-words">
                            {failure.errorMessage}
                          </div>
                        </td>
                        <td className="px-4 py-4 align-top text-sm text-gray-700">
                          <div>{failure.occurrenceCount}</div>
                          <div className="mt-1 text-xs text-gray-500">
                            {failure.files.length} file(s)
                          </div>
                        </td>
                        <td className="px-4 py-4 align-top text-sm text-gray-700">
                          <div className="max-w-lg break-words whitespace-pre-line leading-6">
                            {failure.batchExecutionDetails.join('\n')}
                          </div>
                        </td>
                        <td className="px-4 py-4 align-top text-sm text-gray-700">
                          <div className="max-w-md break-words">
                            {failure.testcaseIds.join(', ') || 'N/A'}
                          </div>
                        </td>
                        <td className="px-4 py-4 align-top">
                          <textarea
                            value={
                              fixRequiredDrafts[failure.key] ??
                              failure.fixRequired
                            }
                            onChange={(event) =>
                              handleFixRequiredChange(
                                failure.key,
                                event.target.value,
                              )
                            }
                            onBlur={() =>
                              handleFixRequiredSave(
                                failure.key,
                                failure.errorCode,
                                failure.errorMessage,
                                failure.fixRequired,
                              )
                            }
                            placeholder="Enter fix required"
                            rows={3}
                            className="w-full min-w-[220px] rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                          <p className="mt-1 text-[11px] text-gray-500">
                            {savingKeys.has(failure.key)
                              ? 'Saving...'
                              : 'Saved on field exit'}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="text-sm text-gray-500">
                  Showing{' '}
                  {(currentPage - 1) * COMMON_FAILURES_PER_PAGE + 1} to{' '}
                  {Math.min(
                    currentPage * COMMON_FAILURES_PER_PAGE,
                    filteredCommonFailures.length,
                  )}{' '}
                  of {filteredCommonFailures.length} row(s)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((previous) =>
                        Math.max(1, previous - 1),
                      )
                    }
                    disabled={currentPage === 1}
                    className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-gray-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((previous) =>
                        Math.min(totalPages, previous + 1),
                      )
                    }
                    disabled={currentPage === totalPages}
                    className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
