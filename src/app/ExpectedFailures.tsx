import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router';
import {
  BookMarked,
  ChevronDown,
  ChevronRight,
  Pencil,
  X,
  Trash2,
  Lock,
} from 'lucide-react';
import { RootContextType } from './Root';
import { ExpectedFailureEntry } from './types';

const EXPECTED_FAILURES_PER_PAGE = 15;

function normalizeValue(value?: string) {
  return String(value || '').trim().toLowerCase();
}

export function ExpectedFailures() {
  const {
    currentUser,
    expectedFailures,
    createExpectedFailure,
    updateExpectedFailure,
    deleteExpectedFailure,
  } = useOutletContext<RootContextType>();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRelease, setSelectedRelease] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [isAddReferenceExpanded, setIsAddReferenceExpanded] =
    useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(
    null,
  );
  const [selectedEntry, setSelectedEntry] =
    useState<ExpectedFailureEntry | null>(null);
  const [formState, setFormState] = useState({
    errorCode: '',
    errorMessage: '',
    releaseDetails: '',
    fixRequired: '',
    impactedAreas: '',
    duplicateJustification: '',
  });

  const canManageEntry = (entry: ExpectedFailureEntry) =>
    currentUser?.role === 'admin' ||
    entry.createdByUserId === currentUser?.id;

  const releaseOptions = useMemo(() => {
    return Array.from(
      new Set(
        expectedFailures
          .map((entry) => entry.releaseDetails)
          .filter(Boolean),
      ),
    ).sort((left, right) => left.localeCompare(right));
  }, [expectedFailures]);

  const filteredEntries = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return expectedFailures.filter((entry) => {
      const matchesRelease =
        selectedRelease === 'all' ||
        entry.releaseDetails === selectedRelease;

      const matchesSearch =
        !normalizedSearch ||
        [
          entry.errorCode,
          entry.errorMessage,
          entry.releaseDetails,
          entry.fixRequired,
          entry.impactedAreas,
          entry.createdByUsername,
          entry.clarificationMessage,
          entry.duplicateJustification,
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch);

      return matchesRelease && matchesSearch;
    });
  }, [expectedFailures, searchTerm, selectedRelease]);

  const matchingEntries = useMemo(() => {
    const errorCode = normalizeValue(formState.errorCode);
    const errorMessage = normalizeValue(formState.errorMessage);
    const releaseDetails = normalizeValue(
      formState.releaseDetails,
    );

    if (!errorCode && !errorMessage && !releaseDetails) {
      return [];
    }

    return expectedFailures.filter((entry) => {
      if (editingEntryId && entry.id === editingEntryId) {
        return false;
      }

      const entryCode = normalizeValue(entry.errorCode);
      const entryMessage = normalizeValue(entry.errorMessage);
      const entryRelease = normalizeValue(entry.releaseDetails);

      const codeMatches = errorCode
        ? entryCode.includes(errorCode)
        : true;
      const messageMatches = errorMessage
        ? entryMessage.includes(errorMessage)
        : true;
      const releaseMatches = releaseDetails
        ? entryRelease.includes(releaseDetails)
        : true;

      return codeMatches && messageMatches && releaseMatches;
    });
  }, [
    expectedFailures,
    editingEntryId,
    formState.errorCode,
    formState.errorMessage,
    formState.releaseDetails,
  ]);

  const hasExactMatch = useMemo(() => {
    const errorCode = normalizeValue(formState.errorCode);
    const errorMessage = normalizeValue(formState.errorMessage);
    const releaseDetails = normalizeValue(
      formState.releaseDetails,
    );

    if (!errorCode || !errorMessage || !releaseDetails) {
      return false;
    }

    return expectedFailures.some(
      (entry) =>
        entry.id !== editingEntryId &&
        normalizeValue(entry.errorCode) === errorCode &&
        normalizeValue(entry.errorMessage) === errorMessage &&
        normalizeValue(entry.releaseDetails) === releaseDetails,
    );
  }, [
    expectedFailures,
    editingEntryId,
    formState.errorCode,
    formState.errorMessage,
    formState.releaseDetails,
  ]);

  const resetForm = () => {
    setEditingEntryId(null);
    setFormState({
      errorCode: '',
      errorMessage: '',
      releaseDetails: '',
      fixRequired: '',
      impactedAreas: '',
      duplicateJustification: '',
    });
  };

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEntries.length / EXPECTED_FAILURES_PER_PAGE),
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedRelease]);

  const paginatedEntries = useMemo(() => {
    const startIndex =
      (currentPage - 1) * EXPECTED_FAILURES_PER_PAGE;
    return filteredEntries.slice(
      startIndex,
      startIndex + EXPECTED_FAILURES_PER_PAGE,
    );
  }, [currentPage, filteredEntries]);

  const isEditDirty = useMemo(() => {
    if (!editingEntryId) {
      return true;
    }

    const editingEntry = expectedFailures.find(
      (entry) => entry.id === editingEntryId,
    );

    if (!editingEntry) {
      return true;
    }

    return (
      editingEntry.errorCode.trim() !==
        formState.errorCode.trim() ||
      editingEntry.errorMessage.trim() !==
        formState.errorMessage.trim() ||
      editingEntry.releaseDetails.trim() !==
        formState.releaseDetails.trim() ||
      editingEntry.fixRequired.trim() !==
        formState.fixRequired.trim() ||
      editingEntry.impactedAreas.trim() !==
        formState.impactedAreas.trim() ||
      (editingEntry.duplicateJustification || '').trim() !==
        formState.duplicateJustification.trim()
    );
  }, [editingEntryId, expectedFailures, formState]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      !formState.errorCode.trim() ||
      !formState.errorMessage.trim() ||
      !formState.releaseDetails.trim() ||
      !formState.fixRequired.trim() ||
      !formState.impactedAreas.trim()
    ) {
      alert('Please fill all fields before saving.');
      return;
    }

    if (
      hasExactMatch &&
      !formState.duplicateJustification.trim()
    ) {
      alert(
        'Duplicate Justification is required for duplicate records.',
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        errorCode: formState.errorCode.trim(),
        errorMessage: formState.errorMessage.trim(),
        releaseDetails: formState.releaseDetails.trim(),
        fixRequired: formState.fixRequired.trim(),
        impactedAreas: formState.impactedAreas.trim(),
        duplicateJustification:
          formState.duplicateJustification.trim(),
      };

      if (editingEntryId) {
        await updateExpectedFailure(editingEntryId, payload);
      } else {
        await createExpectedFailure(payload);
      }

      resetForm();
      setSearchTerm('');
      setCurrentPage(1);
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : `Failed to ${editingEntryId ? 'update' : 'save'} Common/Expected Failures.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (entry: ExpectedFailureEntry) => {
    if (!canManageEntry(entry)) {
      alert('Only the creator or admin can edit this record.');
      return;
    }

    setEditingEntryId(entry.id);
    setIsAddReferenceExpanded(true);
    setSelectedEntry(null);
    setFormState({
      errorCode: entry.errorCode,
      errorMessage: entry.errorMessage,
      releaseDetails: entry.releaseDetails,
      fixRequired: entry.fixRequired,
      impactedAreas: entry.impactedAreas,
      duplicateJustification: entry.duplicateJustification || '',
    });
  };

  const handleDelete = async (entry: ExpectedFailureEntry) => {
    if (!canManageEntry(entry)) {
      alert('Only the creator or admin can delete this record.');
      return;
    }

    setDeletingId(entry.id);

    try {
      await deleteExpectedFailure(entry.id);
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : 'Failed to delete Common/Expected Failures.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <header>
        <h1 className="mb-2 text-3xl font-bold text-gray-900">
          Common/Expected Failures
        </h1>
        <p className="text-gray-600">
          Log reusable failure references with error details, required fixes, and impacted areas.
        </p>
      </header>

      <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() =>
            setIsAddReferenceExpanded((previous) => !previous)
          }
          className="flex w-full items-center justify-between bg-gray-50 px-6 py-4 text-left"
        >
          <h3 className="text-lg font-semibold text-gray-800">
            {editingEntryId
              ? 'Edit Failure Reference'
              : 'Add Failure Reference'}
          </h3>
          {isAddReferenceExpanded ? (
            <ChevronDown className="h-5 w-5 text-gray-500" />
          ) : (
            <ChevronRight className="h-5 w-5 text-gray-500" />
          )}
        </button>
        {isAddReferenceExpanded && (
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-4 border-t border-gray-200 p-6 md:grid-cols-2"
          >
            {editingEntryId && (
              <div className="md:col-span-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                You are editing an existing failure reference. Update the values and save, or cancel to return to add mode.
              </div>
            )}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">
                Failure Error Code
                <span className="text-red-500"> *</span>
              </label>
              <input
                type="text"
                value={formState.errorCode}
                onChange={(event) =>
                  setFormState((previous) => ({
                    ...previous,
                    errorCode: event.target.value,
                  }))
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">
                Failure Error Message
                <span className="text-red-500"> *</span>
              </label>
              <input
                type="text"
                value={formState.errorMessage}
                onChange={(event) =>
                  setFormState((previous) => ({
                    ...previous,
                    errorMessage: event.target.value,
                  }))
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {(matchingEntries.length > 0 || hasExactMatch) && (
              <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-800">
                  {hasExactMatch
                    ? 'A matching Failure Error Code + Failure Error Message + Release Number/Details combination already exists.'
                    : 'Matching references found for the entered Failure Error Code / Failure Error Message / Release Number/Details.'}
                </p>
                <p className="mt-1 text-sm text-amber-700">
                  You can still add this record. If it is an exact duplicate, it will be saved with an additional justification message.
                </p>
                {hasExactMatch && (
                  <div className="mt-3">
                    <label className="mb-1 block text-sm font-medium text-amber-900">
                      Duplicate Justification
                      <span className="text-red-500"> *</span>
                    </label>
                    <textarea
                      rows={3}
                      value={formState.duplicateJustification}
                      onChange={(event) =>
                        setFormState((previous) => ({
                          ...previous,
                          duplicateJustification: event.target.value,
                        }))
                      }
                      placeholder="Explain why this duplicate entry still needs to be added"
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                    />
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">
                Required Fix
                <span className="text-red-500"> *</span>
              </label>
              <textarea
                rows={3}
                value={formState.fixRequired}
                onChange={(event) =>
                  setFormState((previous) => ({
                    ...previous,
                    fixRequired: event.target.value,
                  }))
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">
                Release Number/Details
                <span className="text-red-500"> *</span>
              </label>
              <input
                type="text"
                value={formState.releaseDetails}
                onChange={(event) =>
                  setFormState((previous) => ({
                    ...previous,
                    releaseDetails: event.target.value,
                  }))
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <label className="text-sm font-medium text-gray-700">
                Impacted Areas
                <span className="text-red-500"> *</span>
              </label>
              <textarea
                rows={3}
                value={formState.impactedAreas}
                onChange={(event) =>
                  setFormState((previous) => ({
                    ...previous,
                    impactedAreas: event.target.value,
                  }))
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              {editingEntryId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="mr-3 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  (editingEntryId !== null && !isEditDirty)
                }
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting
                  ? editingEntryId
                    ? 'Updating...'
                    : 'Saving...'
                  : editingEntryId
                    ? 'Update Reference'
                    : 'Save Reference'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-lg font-semibold text-gray-800">
              Logged Failure References
            </h3>
            <div className="flex w-full max-w-2xl flex-col gap-3 sm:flex-row sm:justify-end">
              <select
                value={selectedRelease}
                onChange={(event) =>
                  setSelectedRelease(event.target.value)
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xs"
              >
                <option value="all">All Releases</option>
                {releaseOptions.map((release) => (
                  <option key={release} value={release}>
                    {release}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search references"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-sm"
              />
            </div>
          </div>
        </div>
        <div className="p-6">
          {filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 p-10 text-center text-gray-500">
              <BookMarked className="mb-3 h-10 w-10 text-gray-300" />
              <p>No Common/Expected Failures references logged yet.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Failure Error Code</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Failure Error Message</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Release Number/Details</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Required Fix</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Impacted Areas</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Created By</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Logged On</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Duplicate Justification</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {paginatedEntries.map((entry) => {
                      const canManage = canManageEntry(entry);

                      return (
                        <tr key={entry.id}>
                          <td className="px-4 py-4 align-top text-sm font-medium text-gray-900">
                            <button
                              type="button"
                              onClick={() => setSelectedEntry(entry)}
                              className="text-left text-blue-600 underline-offset-2 transition hover:text-blue-700 hover:underline"
                            >
                              {entry.errorCode}
                            </button>
                          </td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">
                            <button
                              type="button"
                              onClick={() => setSelectedEntry(entry)}
                              className="max-w-md break-words text-left text-blue-600 underline-offset-2 transition hover:text-blue-700 hover:underline"
                            >
                              {entry.errorMessage}
                            </button>
                          </td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.releaseDetails}</td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.fixRequired}</td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.impactedAreas}</td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.createdByUsername || 'N/A'}</td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.createdAt}</td>
                          <td className="px-4 py-4 align-top text-sm text-gray-700">{entry.duplicateJustification || 'N/A'}</td>
                          <td className="px-4 py-4 align-top">
                            {canManage ? (
                              <div className="flex items-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleEdit(entry)}
                                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm text-blue-600 transition hover:bg-blue-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(entry)}
                                  disabled={deletingId === entry.id}
                                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  {deletingId === entry.id
                                    ? 'Deleting...'
                                    : 'Delete'}
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500">
                                <Lock className="h-4 w-4" />
                                Read only
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="text-sm text-gray-500">
                  Showing{' '}
                  {(currentPage - 1) * EXPECTED_FAILURES_PER_PAGE + 1} to{' '}
                  {Math.min(
                    currentPage * EXPECTED_FAILURES_PER_PAGE,
                    filteredEntries.length,
                  )}{' '}
                  of {filteredEntries.length} row(s)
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

      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Failure Reference Details
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Review the full details for this logged failure reference.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="rounded-md p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 px-6 py-5 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Failure Error Code</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.errorCode}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Release Number/Details</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.releaseDetails}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Created By</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.createdByUsername || 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Logged On</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.createdAt}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Failure Error Message</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.errorMessage}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Required Fix</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.fixRequired}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Impacted Areas</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.impactedAreas}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Duplicate Justification</p>
                <p className="mt-1 break-words text-sm text-gray-900">{selectedEntry.duplicateJustification || 'N/A'}</p>
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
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
