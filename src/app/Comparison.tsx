import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext, Link } from "react-router";
import { RootContextType } from "./Root";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  AlertCircle,
  GitCompare,
  Filter,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  X,
} from "lucide-react";

const COLORS = [
  "#3b82f6",
  "#ef4444",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
];
const TEST_CASES_PER_PAGE = 25;
const SELECTED_TESTPACK_STORAGE_KEY =
  "failure-analysis:comparison-selected-testpack";

function isFailedStatus(status?: string) {
  return status?.trim().toLowerCase() === "failed";
}

function normalizeTestCaseId(value?: string) {
  if (!value) {
    return "";
  }

  return value
    .replace(/"/g, "")
    .replace(/\t/g, "")
    .trim();
}

function normalizeValue(value?: string) {
  return String(value || "").trim();
}

function getScenarioKey(testCaseId?: string) {
  const normalizedTestCaseId = normalizeTestCaseId(testCaseId);

  if (!normalizedTestCaseId) {
    return "";
  }

  return normalizedTestCaseId.length > 3
    ? normalizedTestCaseId.slice(0, -3)
    : normalizedTestCaseId;
}

function normalizeHintValue(value?: string) {
  return normalizeValue(value)
    .toLowerCase()
    .replace(/[.,;:]+$/g, "")
    .replace(/\s+/g, " ");
}

function createCommonFailureKey(
  errorCode?: string,
  errorMessage?: string,
) {
  return [
    normalizeValue(errorCode).toUpperCase(),
    normalizeValue(errorMessage).toUpperCase(),
  ].join("::");
}

function createNormalizedHintKey(
  errorCode?: string,
  errorMessage?: string,
) {
  return [
    normalizeHintValue(errorCode),
    normalizeHintValue(errorMessage),
  ].join("::");
}

function dedupeTestCaseEntries<
  T extends {
    status?: string;
    errorCode?: string;
    errorMessage?: string;
    description?: string;
    date?: string;
  },
>(entries: T[]) {
  const seen = new Set<string>();

  return entries.filter((entry) => {
    const key = [
      entry.status || "",
      entry.errorCode || "",
      entry.errorMessage || "",
      entry.description || "",
      entry.date || "",
    ].join("::");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function getSortableDateValue(value?: string) {
  if (!value) {
    return Number.MAX_SAFE_INTEGER;
  }

  const parsedTime = Date.parse(value);

  if (!Number.isNaN(parsedTime)) {
    return parsedTime;
  }

  const normalizedValue = value.trim();
  const [day, month, year] = normalizedValue.split(/[-/]/);

  if (day && month && year && year.length === 4) {
    const fallbackParsedTime = Date.parse(
      `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    );

    if (!Number.isNaN(fallbackParsedTime)) {
      return fallbackParsedTime;
    }
  }

  return Number.MAX_SAFE_INTEGER;
}

export function Comparison() {
  const {
    datasets,
    commonFailureTags,
    expectedFailures,
    updateFailureFix,
  } = useOutletContext<RootContextType>();

  const testpacks = useMemo(() => {
    const list = Array.from(
      new Set(datasets.map((ds) => ds.testpack || "N/A")),
    );
    return list.sort();
  }, [datasets]);

  const [selectedTestpackState, setSelectedTestpackState] =
    useState<string | null>(() => {
      if (typeof window === "undefined") {
        return null;
      }

      return (
        window.localStorage.getItem(
          SELECTED_TESTPACK_STORAGE_KEY,
        ) || null
      );
    });
  const selectedTestpack =
    selectedTestpackState &&
    testpacks.includes(selectedTestpackState)
      ? selectedTestpackState
      : testpacks[0] || "N/A";

  useEffect(() => {
    if (typeof window === "undefined" || !selectedTestpack) {
      return;
    }

    window.localStorage.setItem(
      SELECTED_TESTPACK_STORAGE_KEY,
      selectedTestpack,
    );
  }, [selectedTestpack]);

  const datasetsToCompare = useMemo(() => {
    return datasets
      .filter(
        (ds) => (ds.testpack || "N/A") === selectedTestpack,
      )
      .sort((left, right) => {
        const leftDateValue = getSortableDateValue(left.date);
        const rightDateValue = getSortableDateValue(right.date);

        if (leftDateValue !== rightDateValue) {
          return leftDateValue - rightDateValue;
        }

        return left.filename.localeCompare(right.filename);
      });
  }, [datasets, selectedTestpack]);

  const comparisonData = useMemo(() => {
    return datasetsToCompare.map((ds) => {
      const totalFailures = ds.failures.filter((f) =>
        isFailedStatus(f.status),
      ).length;
      const validTestCases = ds.failures
        .map((failure) => normalizeTestCaseId(failure.testCase))
        .filter((testCaseId) => testCaseId && testCaseId !== "Unknown");
      const testCaseCount = validTestCases.length;
      const testScenarioCount = new Set(
        validTestCases
          .map((testCaseId) => getScenarioKey(testCaseId))
          .filter(Boolean),
      ).size;

      return {
        id: ds.id,
        name: ds.filename.split(".")[0].substring(0, 15),
        totalFailures,
        testCaseCount,
        testScenarioCount,
      };
    });
  }, [datasetsToCompare]);

  const severityComparisonData = useMemo(() => {
    // Collect all unique severities
    const allSeverities = new Set<string>();
    datasetsToCompare.forEach((ds) => {
      ds.failures
        .filter((f) => isFailedStatus(f.status))
        .forEach((f) => allSeverities.add(f.severity));
    });

    const data: any[] = [];
    Array.from(allSeverities).forEach((severity) => {
      const row: any = { severity };
      datasetsToCompare.forEach((ds) => {
        const count = ds.failures.filter(
          (f) =>
            isFailedStatus(f.status) &&
            f.severity === severity,
        ).length;
        row[ds.id] = count;
      });
      data.push(row);
    });

    return data;
  }, [datasetsToCompare]);

  const analysisDatasets = useMemo(() => {
    return [...datasetsToCompare].sort((left, right) => {
      const leftDateValue = getSortableDateValue(left.date);
      const rightDateValue = getSortableDateValue(right.date);

      if (leftDateValue !== rightDateValue) {
        return leftDateValue - rightDateValue;
      }

      return left.filename.localeCompare(right.filename);
    });
  }, [datasetsToCompare]);

  const datasetTestCases = useMemo(() => {
    return analysisDatasets.map((dataset) => ({
      ...dataset,
      testCases: dataset.failures
        .map((failure) => normalizeTestCaseId(failure.testCase))
        .filter((testCase) => testCase && testCase !== "Unknown"),
    }));
  }, [analysisDatasets]);

  const testCaseMatrix = useMemo(() => {
    const matrix = new Map<
      string,
      Map<string, typeof datasetsToCompare[number]["failures"]>
    >();

    datasetsToCompare.forEach((dataset) => {
      dataset.failures.forEach((failure) => {
        const normalizedTestCase = normalizeTestCaseId(
          failure.testCase,
        );

        if (!normalizedTestCase || normalizedTestCase === "Unknown") {
          return;
        }

        if (!matrix.has(normalizedTestCase)) {
          matrix.set(normalizedTestCase, new Map());
        }

        const entries =
          matrix.get(normalizedTestCase)?.get(dataset.id) || [];

        matrix
          .get(normalizedTestCase)
          ?.set(dataset.id, [
            ...entries,
            {
              ...failure,
              testCase: normalizedTestCase,
            },
          ]);
      });
    });

    return matrix;
  }, [datasetsToCompare]);

  const uniqueTestCases = useMemo(() => {
    return Array.from(testCaseMatrix.keys()).sort();
  }, [testCaseMatrix]);

  const [expandedTestCases, setExpandedTestCases] = useState<
    Set<string>
  >(new Set());
  const [isMetricsExpanded, setIsMetricsExpanded] =
    useState(true);
  const [areChartsExpanded, setAreChartsExpanded] =
    useState(true);
  const [isAnalysisExpanded, setIsAnalysisExpanded] =
    useState(true);
  const [testCaseSearch, setTestCaseSearch] = useState("");
  const [showFailedOnly, setShowFailedOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [fixDrafts, setFixDrafts] = useState<
    Record<string, string>
  >({});
  const [savingFixKeys, setSavingFixKeys] = useState<
    Set<string>
  >(new Set());
  const [metricsColumnOrder, setMetricsColumnOrder] = useState<
    string[]
  >([]);
  const [draggedMetricsDatasetId, setDraggedMetricsDatasetId] =
    useState<string | null>(null);
  const [dragOverMetricsDatasetId, setDragOverMetricsDatasetId] =
    useState<string | null>(null);
  const [analysisColumnOrder, setAnalysisColumnOrder] = useState<
    string[]
  >([]);
  const [draggedDatasetId, setDraggedDatasetId] = useState<
    string | null
  >(null);
  const [dragOverDatasetId, setDragOverDatasetId] = useState<
    string | null
  >(null);
  const [selectedHintDetails, setSelectedHintDetails] = useState<{
    errorCode: string;
    errorMessage: string;
    commonFailureHint: {
      category: string;
      fixRequired: string;
    } | null;
    expectedFailureHints: Array<{
      id: string;
      releaseDetails: string;
      fixRequired: string;
      impactedAreas: string;
      duplicateJustification?: string;
    }>;
  } | null>(null);

  useEffect(() => {
    const nextIds = datasetsToCompare.map((dataset) => dataset.id);

    setMetricsColumnOrder((previous) => {
      if (
        nextIds.length === previous.length &&
        nextIds.every((id, index) => id === previous[index])
      ) {
        return previous;
      }

      return nextIds;
    });
  }, [datasetsToCompare]);

  const reorderedMetricsDatasets = useMemo(() => {
    if (metricsColumnOrder.length === 0) {
      return datasetsToCompare;
    }

    const datasetMap = new Map(
      datasetsToCompare.map((dataset) => [dataset.id, dataset]),
    );

    return metricsColumnOrder
      .map((id) => datasetMap.get(id))
      .filter(
        (
          dataset,
        ): dataset is (typeof datasetsToCompare)[number] =>
          Boolean(dataset),
      );
  }, [metricsColumnOrder, datasetsToCompare]);

  const reorderedComparisonData = useMemo(() => {
    if (metricsColumnOrder.length === 0) {
      return comparisonData;
    }

    const comparisonMap = new Map(
      comparisonData.map((entry) => [entry.id, entry]),
    );

    return metricsColumnOrder
      .map((id) => comparisonMap.get(id))
      .filter(
        (
          entry,
        ): entry is (typeof comparisonData)[number] =>
          Boolean(entry),
      );
  }, [comparisonData, metricsColumnOrder]);

  useEffect(() => {
    const nextIds = datasetTestCases.map((dataset) => dataset.id);

    setAnalysisColumnOrder((previous) => {
      if (
        nextIds.length === previous.length &&
        nextIds.every((id, index) => id === previous[index])
      ) {
        return previous;
      }

      return nextIds;
    });
  }, [datasetTestCases]);

  const reorderedDatasetTestCases = useMemo(() => {
    return datasetTestCases;
  }, [datasetTestCases]);

  const toggleExpandedTestCase = (testCase: string) => {
    setExpandedTestCases((previous) => {
      const next = new Set(previous);
      if (next.has(testCase)) {
        next.delete(testCase);
      } else {
        next.add(testCase);
      }
      return next;
    });
  };

  const filteredTestCases = useMemo(() => {
    const normalizedSearch = testCaseSearch.trim().toLowerCase();

    return uniqueTestCases.filter((testCase) => {
      const matchesSearch =
        !normalizedSearch ||
        testCase.toLowerCase().includes(normalizedSearch);

      const matchesFailedFilter =
        !showFailedOnly ||
        Array.from(
          testCaseMatrix.get(testCase)?.values() || [],
        ).some((entries) =>
          entries.some((entry) => isFailedStatus(entry.status)),
        );

      return matchesSearch && matchesFailedFilter;
    });
  }, [
    showFailedOnly,
    testCaseMatrix,
    testCaseSearch,
    uniqueTestCases,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredTestCases.length / TEST_CASES_PER_PAGE),
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedTestpack, showFailedOnly, testCaseSearch]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedTestCases = useMemo(() => {
    const startIndex =
      (currentPage - 1) * TEST_CASES_PER_PAGE;
    return filteredTestCases.slice(
      startIndex,
      startIndex + TEST_CASES_PER_PAGE,
    );
  }, [currentPage, filteredTestCases]);

  const getFixKey = (datasetId: string, failureId: string) =>
    `${datasetId}::${failureId}`;

  const handleFixDraftChange = (
    datasetId: string,
    failureId: string,
    value: string,
  ) => {
    const key = getFixKey(datasetId, failureId);
    setFixDrafts((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const handleFixSave = async (
    datasetId: string,
    failureId: string,
    currentValue?: string,
  ) => {
    const key = getFixKey(datasetId, failureId);
    const nextValue =
      fixDrafts[key] ?? currentValue ?? "";

    setSavingFixKeys((previous) => {
      const next = new Set(previous);
      next.add(key);
      return next;
    });

    try {
      await updateFailureFix(
        datasetId,
        failureId,
        nextValue,
      );
      setFixDrafts((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    } catch (error) {
      console.error("Failed to save fix provided:", error);
      alert(
        "Failed to save Fix Provided. Please make sure the backend is running.",
      );
    } finally {
      setSavingFixKeys((previous) => {
        const next = new Set(previous);
        next.delete(key);
        return next;
      });
    }
  };

  const moveMetricsColumn = (
    sourceDatasetId: string,
    targetDatasetId: string,
  ) => {
    if (sourceDatasetId === targetDatasetId) {
      return;
    }

    setMetricsColumnOrder((previous) => {
      const nextOrder =
        previous.length > 0
          ? [...previous]
          : datasetsToCompare.map((dataset) => dataset.id);
      const sourceIndex = nextOrder.indexOf(sourceDatasetId);
      const targetIndex = nextOrder.indexOf(targetDatasetId);

      if (sourceIndex === -1 || targetIndex === -1) {
        return previous;
      }

      const [movedId] = nextOrder.splice(sourceIndex, 1);
      nextOrder.splice(targetIndex, 0, movedId);
      return nextOrder;
    });
  };

  const handleMetricsColumnDragStart = (datasetId: string) => {
    setDraggedMetricsDatasetId(datasetId);
    setDragOverMetricsDatasetId(datasetId);
  };

  const handleMetricsColumnDragOver = (
    event: React.DragEvent<HTMLTableCellElement>,
    datasetId: string,
  ) => {
    event.preventDefault();
    if (
      draggedMetricsDatasetId &&
      draggedMetricsDatasetId !== datasetId
    ) {
      setDragOverMetricsDatasetId(datasetId);
    }
  };

  const handleMetricsColumnDrop = (targetDatasetId: string) => {
    if (draggedMetricsDatasetId) {
      moveMetricsColumn(draggedMetricsDatasetId, targetDatasetId);
    }

    setDraggedMetricsDatasetId(null);
    setDragOverMetricsDatasetId(null);
  };

  const handleMetricsColumnDragEnd = () => {
    setDraggedMetricsDatasetId(null);
    setDragOverMetricsDatasetId(null);
  };

  const moveAnalysisColumn = (
    sourceDatasetId: string,
    targetDatasetId: string,
  ) => {
    if (sourceDatasetId === targetDatasetId) {
      return;
    }

    setAnalysisColumnOrder((previous) => {
      const nextOrder =
        previous.length > 0
          ? [...previous]
          : datasetTestCases.map((dataset) => dataset.id);
      const sourceIndex = nextOrder.indexOf(sourceDatasetId);
      const targetIndex = nextOrder.indexOf(targetDatasetId);

      if (sourceIndex === -1 || targetIndex === -1) {
        return previous;
      }

      const [movedId] = nextOrder.splice(sourceIndex, 1);
      nextOrder.splice(targetIndex, 0, movedId);
      return nextOrder;
    });
  };

  const handleColumnDragStart = (datasetId: string) => {
    setDraggedDatasetId(datasetId);
    setDragOverDatasetId(datasetId);
  };

  const handleColumnDragOver = (
    event: React.DragEvent<HTMLTableCellElement>,
    datasetId: string,
  ) => {
    event.preventDefault();
    if (draggedDatasetId && draggedDatasetId !== datasetId) {
      setDragOverDatasetId(datasetId);
    }
  };

  const handleColumnDrop = (targetDatasetId: string) => {
    if (draggedDatasetId) {
      moveAnalysisColumn(draggedDatasetId, targetDatasetId);
    }

    setDraggedDatasetId(null);
    setDragOverDatasetId(null);
  };

  const handleColumnDragEnd = () => {
    setDraggedDatasetId(null);
    setDragOverDatasetId(null);
  };

  const handleHintOpen = (
    failure: (typeof datasetsToCompare)[number]["failures"][number],
  ) => {
    const normalizedErrorCode =
      normalizeValue(failure.errorCode) || "N/A";
    const normalizedErrorMessage =
      normalizeValue(failure.errorMessage || failure.description) ||
      "N/A";
    const normalizedHintKey = createNormalizedHintKey(
      normalizedErrorCode,
      normalizedErrorMessage,
    );
    const commonFailureHintEntry = Object.values(
      commonFailureTags,
    ).find((entry) => {
      const entryKey = createNormalizedHintKey(
        entry.errorCode,
        entry.errorMessage,
      );

      return entryKey === normalizedHintKey;
    });
    const expectedFailureHints = expectedFailures.filter(
      (entry) =>
        createNormalizedHintKey(
          entry.errorCode,
          entry.errorMessage,
        ) === normalizedHintKey,
    );

    setSelectedHintDetails({
      errorCode: normalizedErrorCode,
      errorMessage: normalizedErrorMessage,
      commonFailureHint: commonFailureHintEntry
        ? {
            category: commonFailureHintEntry.category,
            fixRequired: commonFailureHintEntry.fixRequired,
          }
        : null,
      expectedFailureHints: expectedFailureHints.map((entry) => ({
        id: entry.id,
        releaseDetails: entry.releaseDetails,
        fixRequired: entry.fixRequired,
        impactedAreas: entry.impactedAreas,
        duplicateJustification: entry.duplicateJustification,
      })),
    });
  };

  if (datasets.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center p-16 bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="w-20 h-20 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-6">
          <GitCompare className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">
          Compare Multiple Datasets
        </h2>
        <p className="text-gray-500 mb-8 text-center max-w-md">
          You need at least two datasets uploaded to view the
          comparison analysis. Please return to the Dashboard
          and add another file.
        </p>
        <Link
          to="/"
          className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          Go to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Dataset Comparison
          </h1>
          <p className="text-gray-600">
            Comparing all uploaded data sheets for the same Testpack
          </p>
        </div>

        {testpacks.length > 1 && (
          <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-lg shadow-sm border border-gray-200">
            <Filter className="w-5 h-5 text-gray-400" />
            <div className="flex flex-col">
              <label
                htmlFor="testpack-select"
                className="text-xs font-semibold text-gray-500 uppercase"
              >
                Select Testpack
                <span className="text-red-500"> *</span>
              </label>
              <select
                id="testpack-select"
                value={selectedTestpack}
                onChange={(e) =>
                  setSelectedTestpackState(e.target.value)
                }
                className="text-sm font-medium text-gray-900 bg-transparent border-none focus:ring-0 cursor-pointer outline-none"
              >
                {testpacks.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </header>

      {datasetsToCompare.length < 2 ? (
        <div className="flex flex-col items-center justify-center p-16 bg-white rounded-lg shadow-sm border border-gray-200 border-dashed">
          <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mb-4">
            <GitCompare className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-gray-800 mb-2">
            Not Enough Data
          </h3>
          <p className="text-gray-500 text-center max-w-md">
            You need at least two datasets with the TESTPACK{" "}
            <span className="font-semibold text-gray-700">
              "{selectedTestpack}"
            </span>{" "}
            to view a comparison.
          </p>
        </div>
      ) : (
        <>
          {/* Comparison Table */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setIsMetricsExpanded((previous) => !previous)
              }
              className="flex w-full items-center justify-between bg-gray-50 px-6 py-4 text-left"
            >
              <h3 className="text-lg font-semibold text-gray-800">
                Metrics Overview
              </h3>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                  {datasetsToCompare.length} files compared
                </span>
                {isMetricsExpanded ? (
                  <ChevronDown className="h-5 w-5 text-gray-500" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-gray-500" />
                )}
              </div>
            </button>
            {isMetricsExpanded && (
              <div className="border-t border-gray-200 overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-white">
                    <tr>
                      <th
                        scope="col"
                        className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                      >
                        Metric
                      </th>
                      {reorderedMetricsDatasets.map((ds) => (
                        <th
                          key={ds.id}
                          scope="col"
                          draggable
                          onDragStart={() =>
                            handleMetricsColumnDragStart(ds.id)
                          }
                          onDragOver={(event) =>
                            handleMetricsColumnDragOver(
                              event,
                              ds.id,
                            )
                          }
                          onDrop={() =>
                            handleMetricsColumnDrop(ds.id)
                          }
                          onDragEnd={handleMetricsColumnDragEnd}
                          className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-grab select-none ${
                            dragOverMetricsDatasetId === ds.id &&
                            draggedMetricsDatasetId !== ds.id
                              ? "bg-blue-50"
                              : ""
                          }`}
                        >
                          <div className="flex flex-col">
                            <span className="truncate max-w-[150px] text-gray-800">
                              {ds.filename}
                            </span>
                            <span className="text-xs font-normal opacity-75">
                              {ds.date}
                            </span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-gray-50/50">
                        Execution Date
                      </td>
                      {reorderedMetricsDatasets.map((ds) => (
                        <td
                          key={ds.id}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 bg-gray-50/50"
                        >
                          {ds.date}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-gray-50/50">
                        BAT_REF_NO
                      </td>
                      {reorderedMetricsDatasets.map((ds) => (
                        <td
                          key={ds.id}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 bg-gray-50/50"
                        >
                          {ds.batRefNo || "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-gray-50/50">
                        Testpack ID
                      </td>
                      {reorderedMetricsDatasets.map((ds) => (
                        <td
                          key={ds.id}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 bg-gray-50/50"
                        >
                          {ds.testpack || "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-red-600">
                        Total Failures
                      </td>
                      {reorderedComparisonData.map((d) => (
                        <td
                          key={d.id}
                          className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-red-600"
                        >
                          {d.totalFailures}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        Test Case Count
                      </td>
                      {reorderedComparisonData.map((d) => (
                        <td
                          key={d.id}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-500"
                        >
                          {d.testCaseCount}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        Test Scenario Count
                      </td>
                      {reorderedComparisonData.map((d) => (
                        <td
                          key={d.id}
                          className="px-6 py-4 whitespace-nowrap text-sm text-gray-500"
                        >
                          {d.testScenarioCount}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setAreChartsExpanded((previous) => !previous)
              }
              className="flex w-full items-center justify-between px-6 py-4 text-left"
            >
              <h3 className="text-lg font-semibold text-gray-900">
                Charts
              </h3>
              {areChartsExpanded ? (
                <ChevronDown className="h-5 w-5 text-gray-500" />
              ) : (
                <ChevronRight className="h-5 w-5 text-gray-500" />
              )}
            </button>
            {areChartsExpanded && (
              <div className="grid grid-cols-1 gap-6 border-t border-gray-200 p-6 lg:grid-cols-2">
                <div className="rounded-lg border border-gray-200 p-6">
                  <h4 className="mb-6 text-lg font-semibold text-gray-900">
                    Total Failures by Dataset
                  </h4>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={comparisonData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis axisLine={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: "rgba(0,0,0,0.05)" }}
                      />
                      <Bar
                        dataKey="totalFailures"
                        name="Total Failures"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="criticalFailures"
                        name="Critical"
                        fill="#ef4444"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="rounded-lg border border-gray-200 p-6">
                  <h4 className="mb-6 text-lg font-semibold text-gray-900">
                    Severity Distribution Comparison
                  </h4>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={severityComparisonData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="severity"
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis axisLine={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: "rgba(0,0,0,0.05)" }}
                      />
                      <Legend />
                      {datasetsToCompare.map((ds, index) => (
                        <Bar
                          key={ds.id}
                          dataKey={ds.id}
                          name={ds.filename
                            .split(".")[0]
                            .substring(0, 15)}
                          fill={COLORS[index % COLORS.length]}
                          radius={[4, 4, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Test Case Level Comparison */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setIsAnalysisExpanded((previous) => !previous)
              }
              className="flex w-full items-center justify-between px-6 py-4 text-left"
            >
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  Test Case Level Analysis
                </h3>
                <p className="text-sm text-gray-500">
                  Showing Testcase ID values from {datasetsToCompare.length} uploaded sheets sorted by Execution Date
                </p>
              </div>
              {isAnalysisExpanded ? (
                <ChevronDown className="h-5 w-5 text-gray-500" />
              ) : (
                <ChevronRight className="h-5 w-5 text-gray-500" />
              )}
            </button>
            {isAnalysisExpanded && (
              <div className="border-t border-gray-200 overflow-x-auto p-6">
              <div className="mb-4 flex items-center justify-between gap-4">
                <div className="flex w-full max-w-2xl items-center gap-4">
                  <input
                    type="text"
                    value={testCaseSearch}
                    onChange={(event) =>
                      setTestCaseSearch(event.target.value)
                    }
                    placeholder="Search Testcase ID"
                    className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <label className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={showFailedOnly}
                      onChange={(event) =>
                        setShowFailedOnly(event.target.checked)
                      }
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    Show Failed Only
                  </label>
                </div>
                <span className="shrink-0 text-sm text-gray-500">
                  {filteredTestCases.length} testcase(s)
                </span>
              </div>
              {datasetTestCases.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  No test cases available to compare.
                </div>
              ) : (
                <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="w-12 px-3 py-3"></th>
                      {reorderedDatasetTestCases.map((dataset) => (
                        <th
                          key={dataset.id}
                          scope="col"
                          className="min-w-[280px] px-4 py-3 text-left align-top"
                        >
                          <p className="text-xs font-bold text-gray-700 text-center">
                            Execution Date: {dataset.date || "N/A"}
                          </p>
                          <p className="text-[11px] text-gray-500 text-center">
                            BAT_REF_NO: {dataset.batRefNo || "N/A"}
                          </p>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 text-center">
                            Test Case ID
                          </p>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {paginatedTestCases.map((testCase) => {
                      const isExpanded =
                        expandedTestCases.has(testCase);

                      return (
                        <React.Fragment key={testCase}>
                          <tr
                            className="cursor-pointer hover:bg-gray-50"
                            onClick={() =>
                              toggleExpandedTestCase(testCase)
                            }
                          >
                            <td className="px-3 py-4 align-top text-gray-400">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </td>
                            {reorderedDatasetTestCases.map((dataset) => {
                              const matchingEntries =
                                testCaseMatrix.get(testCase)?.get(
                                  dataset.id,
                                ) || [];

                              return (
                                <td
                                  key={`${dataset.id}-${testCase}`}
                                  className="px-4 py-3 align-top text-center"
                                >
                                  <div className="flex justify-center">
                                    <p
                                      className={`break-all text-sm font-semibold ${
                                        matchingEntries.some((entry) =>
                                          isFailedStatus(entry.status),
                                        )
                                          ? "text-red-600"
                                          : matchingEntries.length > 0
                                            ? "text-gray-900"
                                            : "text-gray-300"
                                      }`}
                                    >
                                      {matchingEntries.length > 0
                                        ? testCase
                                        : ""}
                                    </p>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                          {isExpanded && (
                            <tr className="bg-gray-50/80">
                              <td className="px-3 py-4"></td>
                              {reorderedDatasetTestCases.map((dataset) => {
                                const matchingEntries =
                                  testCaseMatrix.get(testCase)?.get(
                                    dataset.id,
                                  ) || [];
                                const failedEntries =
                                  dedupeTestCaseEntries(
                                    matchingEntries.filter((entry) =>
                                      isFailedStatus(entry.status),
                                    ),
                                  );
                                const passedEntries =
                                  failedEntries.length === 0 &&
                                  matchingEntries.length > 0
                                    ? dedupeTestCaseEntries(
                                        matchingEntries,
                                      )
                                    : [];

                                return (
                                  <td
                                    key={`${dataset.id}-${testCase}-expanded`}
                                    className="px-4 py-4 align-top text-center"
                                  >
                                    <div className="w-full max-w-full overflow-hidden rounded-md border border-gray-200 bg-white p-3 text-center">
                                      {failedEntries.length > 0 ? (
                                        <div className="space-y-3">
                                          {failedEntries.map(
                                            (
                                              failure,
                                              index,
                                            ) => (
                                              <div
                                                key={`${dataset.id}-${testCase}-failure-${index}`}
                                                className="w-full max-w-full overflow-hidden rounded border border-red-100 bg-red-50 p-3 text-center"
                                              >
                                                <div className="mb-2 flex items-center justify-center gap-2 text-red-600">
                                                  <XCircle className="h-4 w-4" />
                                                  <span className="text-sm font-semibold">
                                                    Failed
                                                  </span>
                                                </div>
                                                <p className="break-all text-xs text-gray-700">
                                                  Ref No:{" "}
                                                  {failure.refNo || "N/A"}
                                                </p>
                                                <p className="mt-1 break-all text-xs text-gray-700">
                                                  Function ID:{" "}
                                                  {failure.functionId ||
                                                    "N/A"}
                                                </p>
                                                <p className="mt-1 break-all text-xs text-gray-700">
                                                  Operation:{" "}
                                                  {failure.operation ||
                                                    "N/A"}
                                                </p>
                                                <p className="break-all text-xs text-gray-700">
                                                  Error Code:{" "}
                                                  {failure.errorCode ||
                                                    "N/A"}
                                                </p>
                                                <p className="mt-1 break-all text-xs text-gray-700">
                                                  Error MSG:{" "}
                                                  {failure.errorMessage ||
                                                    failure.description ||
                                                    "N/A"}
                                                </p>
                                                <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-center">
                                                  <p className="text-xs font-semibold text-amber-900">
                                                    Hint*:-{" "}
                                                    <button
                                                      type="button"
                                                      onClick={(event) => {
                                                        event.stopPropagation();
                                                        handleHintOpen(failure);
                                                      }}
                                                      className="text-blue-600 underline underline-offset-2 transition hover:text-blue-700"
                                                    >
                                                      Know more
                                                    </button>
                                                  </p>
                                                </div>
                                                <div className="mt-3">
                                                  <label
                                                    className="mb-1 block text-center text-xs font-semibold text-gray-700"
                                                    htmlFor={`${dataset.id}-${failure.id}-fix`}
                                                  >
                                                    Fix Provided
                                                    <span className="text-red-500"> *</span>
                                                  </label>
                                                  <textarea
                                                    id={`${dataset.id}-${failure.id}-fix`}
                                                    value={
                                                      fixDrafts[
                                                        getFixKey(
                                                          dataset.id,
                                                          failure.id,
                                                        )
                                                      ] ??
                                                      failure.fixProvided ??
                                                      ""
                                                    }
                                                    onChange={(event) =>
                                                      handleFixDraftChange(
                                                        dataset.id,
                                                        failure.id,
                                                        event.target.value,
                                                      )
                                                    }
                                                    onClick={(event) =>
                                                      event.stopPropagation()
                                                    }
                                                    onBlur={() =>
                                                      handleFixSave(
                                                        dataset.id,
                                                        failure.id,
                                                        failure.fixProvided,
                                                      )
                                                    }
                                                    placeholder="Enter fix provided"
                                                    rows={3}
                                                    className="block w-full max-w-full rounded-md border border-red-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
                                                  />
                                                  <p className="mt-1 text-[11px] text-gray-500">
                                                    {savingFixKeys.has(
                                                      getFixKey(
                                                        dataset.id,
                                                        failure.id,
                                                      ),
                                                    )
                                                      ? "Saving..."
                                                      : "Saved on field exit"}
                                                  </p>
                                                </div>
                                              </div>
                                            ),
                                          )}
                                        </div>
                                      ) : passedEntries.length > 0 ? (
                                        <div className="space-y-3">
                                          {passedEntries.map(
                                            (
                                              entry,
                                              index,
                                            ) => (
                                              <div
                                                key={`${dataset.id}-${testCase}-pass-${index}`}
                                                className="w-full max-w-full overflow-hidden rounded border border-green-100 bg-green-50 p-3 text-center"
                                              >
                                                <div className="mb-2 flex items-center justify-center gap-2 text-green-700">
                                                  <CheckCircle2 className="h-4 w-4" />
                                                  <span className="text-sm font-semibold">
                                                    Pass
                                                  </span>
                                                </div>
                                                <p className="break-all text-xs text-gray-700">
                                                  Ref No:{" "}
                                                  {entry.refNo || "N/A"}
                                                </p>
                                                <p className="mt-1 break-all text-xs text-gray-700">
                                                  Function ID:{" "}
                                                  {entry.functionId ||
                                                    "N/A"}
                                                </p>
                                                <p className="mt-1 break-all text-xs text-gray-700">
                                                  Operation:{" "}
                                                  {entry.operation ||
                                                    "N/A"}
                                                </p>
                                              </div>
                                            ),
                                          )}
                                        </div>
                                      ) : (
                                        <p className="text-xs text-gray-400">
                                          No matching testcase ID in this
                                          sheet
                                        </p>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {reorderedDatasetTestCases.length > 0 &&
                      filteredTestCases.length === 0 && (
                        <tr>
                          <td
                            colSpan={reorderedDatasetTestCases.length + 1}
                            className="px-4 py-8 text-center text-sm text-gray-500"
                          >
                            No testcase IDs match your search.
                          </td>
                        </tr>
                      )}
                  </tbody>
                </table>
              )}
              {filteredTestCases.length > 0 && (
                <div className="mt-4 flex items-center justify-between gap-4">
                  <p className="text-sm text-gray-500">
                    Showing{" "}
                    {(currentPage - 1) * TEST_CASES_PER_PAGE + 1}
                    {" "}to{" "}
                    {Math.min(
                      currentPage * TEST_CASES_PER_PAGE,
                      filteredTestCases.length,
                    )}{" "}
                    of {filteredTestCases.length} testcase(s)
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
              )}
              </div>
            )}
          </div>
        </>
      )}

      {selectedHintDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Hint Details
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Suggestions matched from Failure Categorisation and Common/Expected Failures.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHintDetails(null)}
                className="rounded-md p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close hint popup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Error Code
                  </p>
                  <p className="mt-1 break-words text-sm text-gray-900">
                    {selectedHintDetails.errorCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Error Message
                  </p>
                  <p className="mt-1 break-words text-sm text-gray-900">
                    {selectedHintDetails.errorMessage}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">
                  Failure Categorisation Hint
                </p>
                {selectedHintDetails.commonFailureHint ? (
                  <div className="mt-2 space-y-2 text-sm text-gray-800">
                    <p>
                      <span className="font-medium">Fix Required:</span>{" "}
                      {selectedHintDetails.commonFailureHint.fixRequired || "N/A"}
                    </p>
                    {selectedHintDetails.commonFailureHint.category && (
                      <p>
                        <span className="font-medium">Category:</span>{" "}
                        {selectedHintDetails.commonFailureHint.category}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-gray-600">
                    No matching hint found in Failure Categorisation.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="text-sm font-semibold text-blue-900">
                  Common/Expected Failures Hints
                </p>
                {selectedHintDetails.expectedFailureHints.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {selectedHintDetails.expectedFailureHints.map((hint) => (
                      <div
                        key={hint.id}
                        className="rounded-md border border-blue-100 bg-white p-3 text-sm text-gray-800"
                      >
                        <p>
                          <span className="font-medium">Release Number/Details:</span>{" "}
                          {hint.releaseDetails || "N/A"}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium">Required Fix:</span>{" "}
                          {hint.fixRequired || "N/A"}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium">Impacted Areas:</span>{" "}
                          {hint.impactedAreas || "N/A"}
                        </p>
                        {hint.duplicateJustification && (
                          <p className="mt-1">
                            <span className="font-medium">Duplicate Justification:</span>{" "}
                            {hint.duplicateJustification}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-gray-600">
                    No matching hint found in Common/Expected Failures.
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedHintDetails(null)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}














