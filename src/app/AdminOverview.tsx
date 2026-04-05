import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Pencil,
  Shield,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { RootContextType } from './Root';
import { AdminUserSummary, Dataset } from './types';

const TEST_CASES_PER_PAGE = 20;

function normalizeValue(value?: string) {
  return String(value || '').trim();
}

function normalizeTestCaseId(value?: string) {
  return normalizeValue(value).replace(/"/g, '').replace(/\t/g, '').trim();
}

function getScenarioKey(testCaseId?: string) {
  const normalizedTestCaseId = normalizeTestCaseId(testCaseId);

  if (!normalizedTestCaseId) {
    return '';
  }

  return normalizedTestCaseId.length > 3
    ? normalizedTestCaseId.slice(0, -3)
    : normalizedTestCaseId;
}

function isFailedStatus(status?: string) {
  return status?.trim().toLowerCase() === 'failed';
}

function dedupeTestCaseEntries<
  T extends {
    status?: string;
    errorCode?: string;
    errorMessage?: string;
    description?: string;
    date?: string;
    refNo?: string;
    functionId?: string;
    operation?: string;
    fixProvided?: string;
  },
>(entries: T[]) {
  const seen = new Set<string>();

  return entries.filter((entry) => {
    const key = [
      entry.status || '',
      entry.errorCode || '',
      entry.errorMessage || '',
      entry.description || '',
      entry.date || '',
      entry.refNo || '',
      entry.functionId || '',
      entry.operation || '',
      entry.fixProvided || '',
    ].join('::');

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
      `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
    );

    if (!Number.isNaN(fallbackParsedTime)) {
      return fallbackParsedTime;
    }
  }

  return Number.MAX_SAFE_INTEGER;
}

function buildInitialUserForm() {
  return {
    username: '',
    email: '',
    displayName: '',
    password: '',
    role: 'user' as 'admin' | 'user',
  };
}

export function AdminOverview() {
  const {
    currentUser,
    adminOverview,
    createAdminUser,
    updateAdminUser,
    deleteAdminUser,
  } = useOutletContext<RootContextType>();

  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [selectedTestpack, setSelectedTestpack] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showFailedOnly, setShowFailedOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedTestCases, setExpandedTestCases] = useState<Set<string>>(new Set());
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isUsersExpanded, setIsUsersExpanded] = useState(true);
  const [editingUser, setEditingUser] = useState<AdminUserSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formState, setFormState] = useState(buildInitialUserForm());

  const users = adminOverview?.users || [];
  const expectedFailures = adminOverview?.expectedFailures || [];
  const datasets = adminOverview?.datasets || [];

  useEffect(() => {
    if (!adminOverview) {
      return;
    }

    if (selectedUserId !== 'all' && !users.some((user) => user.id === selectedUserId)) {
      setSelectedUserId('all');
    }
  }, [adminOverview, selectedUserId, users]);

  const selectedUser = useMemo(() => {
    if (!adminOverview || selectedUserId === 'all') {
      return null;
    }

    return users.find((user) => user.id === selectedUserId) || null;
  }, [adminOverview, selectedUserId, users]);

  const selectedUserDatasets = useMemo(() => {
    if (!selectedUser) {
      return [];
    }

    return datasets.filter((dataset) => dataset.createdByUserId === selectedUser.id);
  }, [datasets, selectedUser]);


  const availableTestpacks = useMemo(() => {
    return Array.from(
      new Set(selectedUserDatasets.map((dataset) => dataset.testpack || 'N/A')),
    ).sort((left, right) => left.localeCompare(right));
  }, [selectedUserDatasets]);

  useEffect(() => {
    if (!selectedUser) {
      setSelectedTestpack('');
      return;
    }

    if (!availableTestpacks.includes(selectedTestpack)) {
      setSelectedTestpack(availableTestpacks[0] || '');
    }
  }, [availableTestpacks, selectedTestpack, selectedUser]);

  useEffect(() => {
    setCurrentPage(1);
    setExpandedTestCases(new Set());
  }, [searchTerm, selectedTestpack, selectedUserId, showFailedOnly]);

  const analysisDatasets = useMemo(() => {
    return selectedUserDatasets
      .filter((dataset) => !selectedTestpack || (dataset.testpack || 'N/A') === selectedTestpack)
      .sort((left, right) => {
        const leftDateValue = getSortableDateValue(left.date);
        const rightDateValue = getSortableDateValue(right.date);

        if (leftDateValue !== rightDateValue) {
          return leftDateValue - rightDateValue;
        }

        return left.filename.localeCompare(right.filename);
      });
  }, [selectedTestpack, selectedUserDatasets]);

  const comparisonData = useMemo(() => {
    return analysisDatasets.map((dataset) => {
      const validTestCases = dataset.failures
        .map((failure) => normalizeTestCaseId(failure.testCase))
        .filter((testCaseId) => testCaseId && testCaseId !== 'Unknown');

      return {
        id: dataset.id,
        totalFailures: dataset.failures.filter((failure) => isFailedStatus(failure.status)).length,
        testCaseCount: validTestCases.length,
        testScenarioCount: new Set(
          validTestCases.map((testCaseId) => getScenarioKey(testCaseId)).filter(Boolean),
        ).size,
      };
    });
  }, [analysisDatasets]);

  const testCaseMatrix = useMemo(() => {
    const matrix = new Map<string, Map<string, Dataset['failures']>>();

    analysisDatasets.forEach((dataset) => {
      dataset.failures.forEach((failure) => {
        const normalizedTestCase = normalizeTestCaseId(failure.testCase);

        if (!normalizedTestCase || normalizedTestCase === 'Unknown') {
          return;
        }

        if (!matrix.has(normalizedTestCase)) {
          matrix.set(normalizedTestCase, new Map());
        }

        const entries = matrix.get(normalizedTestCase)?.get(dataset.id) || [];

        matrix.get(normalizedTestCase)?.set(dataset.id, [
          ...entries,
          {
            ...failure,
            testCase: normalizedTestCase,
          },
        ]);
      });
    });

    return matrix;
  }, [analysisDatasets]);

  const uniqueTestCases = useMemo(() => Array.from(testCaseMatrix.keys()).sort(), [testCaseMatrix]);

  const filteredTestCases = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return uniqueTestCases.filter((testCase) => {
      const matchesSearch = !normalizedSearch || testCase.toLowerCase().includes(normalizedSearch);
      const matchesFailedFilter =
        !showFailedOnly ||
        Array.from(testCaseMatrix.get(testCase)?.values() || []).some((entries) =>
          entries.some((entry) => isFailedStatus(entry.status)),
        );

      return matchesSearch && matchesFailedFilter;
    });
  }, [searchTerm, showFailedOnly, testCaseMatrix, uniqueTestCases]);

  const totalPages = Math.max(1, Math.ceil(filteredTestCases.length / TEST_CASES_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedTestCases = filteredTestCases.slice(
    (currentPage - 1) * TEST_CASES_PER_PAGE,
    (currentPage - 1) * TEST_CASES_PER_PAGE + TEST_CASES_PER_PAGE,
  );

  const openCreateModal = () => {
    setEditingUser(null);
    setFormState(buildInitialUserForm());
    setIsCreateModalOpen(true);
  };

  const openEditModal = (user: AdminUserSummary) => {
    setEditingUser(user);
    setFormState({
      username: user.username,
      email: user.email,
      displayName: user.displayName,
      password: '',
      role: user.role,
    });
    setIsCreateModalOpen(true);
  };

  const closeModal = () => {
    setEditingUser(null);
    setFormState(buildInitialUserForm());
    setIsCreateModalOpen(false);
  };
  const isEditDirty =
    !editingUser ||
    editingUser.username !== formState.username.trim() ||
    editingUser.email !== formState.email.trim().toLowerCase() ||
    editingUser.displayName !== formState.displayName.trim() ||
    editingUser.role !== formState.role;

  const handleUserSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const username = formState.username.trim().toLowerCase();
    const email = formState.email.trim().toLowerCase();
    const displayName = formState.displayName.trim();

    if (!username || !email || !displayName) {
      alert('Username, Email ID and Display Name are required.');
      return;
    }

    if (!email.includes('@')) {
      alert('Please enter a valid Email ID.');
      return;
    }

    if (!editingUser && !formState.password.trim()) {
      alert('Password is required for a new user.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (editingUser) {
        await updateAdminUser(editingUser.id, {
          username,
          email,
          displayName,
          role: formState.role,
        });
      } else {
        await createAdminUser({
          username,
          email,
          displayName,
          password: formState.password,
          role: formState.role,
        });
      }

      closeModal();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to save user details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async (user: AdminUserSummary) => {
    const confirmed = window.confirm(
      `Delete user "${user.username}" and all of their datasets, failure categorisation data, sessions, and shared references?`,
    );

    if (!confirmed) {
      return;
    }

    try {
      await deleteAdminUser(user.id);
      if (selectedUserId === user.id) {
        setSelectedUserId('all');
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to delete user.');
    }
  };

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

  if (currentUser?.role !== 'admin') {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-8 text-center text-red-700">
        You do not have access to this page.
      </div>
    );
  }

  if (!adminOverview) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-500 shadow-sm">
        Loading admin overview...
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <header>
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 text-blue-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Admin Overview</h1>
            <p className="text-gray-600">
              Manage users and review user-specific failure analysis from one place.
            </p>
          </div>
        </div>
      </header>

      <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setIsUsersExpanded((previous) => !previous)}
          className="flex w-full items-center justify-between border-b border-gray-200 bg-gray-50 px-6 py-4 text-left"
        >
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Users</h2>
            <p className="mt-1 text-sm text-gray-500">
              Select a user to load their FA overview. Admin can create, edit, and delete users here.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className="hidden flex-wrap gap-2 sm:flex"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedUserId('all')}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Show All Users
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                <UserPlus className="h-4 w-4" />
                Add User
              </button>
            </div>
            {isUsersExpanded ? (
              <ChevronDown className="h-5 w-5 text-gray-500" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-500" />
            )}
          </div>
        </button>

        {isUsersExpanded && (
          <div className="space-y-4 p-6">
            <div className="flex flex-wrap gap-2 sm:hidden">
              <button
                type="button"
                onClick={() => setSelectedUserId('all')}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Show All Users
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                <UserPlus className="h-4 w-4" />
                Add User
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Username</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Email ID</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Display Name</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Role</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {users.map((user) => {
                    const isSelected = user.id === selectedUserId;

                    return (
                      <tr
                        key={user.id}
                        onClick={() => setSelectedUserId(user.id)}
                        className={`cursor-pointer transition hover:bg-blue-50 ${isSelected ? 'bg-blue-50' : ''}`}
                      >
                        <td className="px-4 py-4 text-center text-sm font-medium text-blue-700">{user.username}</td>
                        <td className="px-4 py-4 text-center text-sm text-gray-700">{user.email}</td>
                        <td className="px-4 py-4 text-center text-sm text-gray-700">{user.displayName}</td>
                        <td className="px-4 py-4 text-center text-sm uppercase text-gray-700">{user.role}</td>
                        <td className="px-4 py-4 text-center text-sm text-gray-700">
                          <div className="flex flex-wrap justify-center gap-2" onClick={(event) => event.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openEditModal(user)}
                              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm text-blue-600 transition hover:bg-blue-50"
                            >
                              <Pencil className="h-4 w-4" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(user)}
                              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 transition hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">
                        No users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setIsMetricsExpanded((previous) => !previous)}
          className="flex w-full items-center justify-between border-b border-gray-200 bg-gray-50 px-6 py-4 text-left"
        >
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Metrics Overview</h2>
            <p className="mt-1 text-sm text-gray-500">
              Same metrics view as Dataset Comparison for the selected user and selected testpack.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {selectedUser && (
              <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                {analysisDatasets.length} files compared
              </span>
            )}
            {isMetricsExpanded ? (
              <ChevronDown className="h-5 w-5 text-gray-500" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-500" />
            )}
          </div>
        </button>
        {isMetricsExpanded && (
          !selectedUser ? (
            <div className="p-6">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-amber-800">
                <AlertCircle className="mx-auto mb-3 h-8 w-8" />
                <p className="font-semibold">Show All Users is active.</p>
                <p className="mt-1 text-sm">
                  Select a user from the Users table to load that user&apos;s metrics overview.
                </p>
              </div>
            </div>
          ) : selectedUserDatasets.length === 0 ? (
            <div className="p-6">
              <div className="rounded-lg border border-dashed border-gray-200 p-8 text-center text-gray-500">
                No uploaded datasets found for the selected user.
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-white">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Metric
                    </th>
                    {analysisDatasets.map((dataset) => (
                      <th
                        key={dataset.id}
                        scope="col"
                        className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500"
                      >
                        <div className="flex flex-col">
                          <span className="max-w-[150px] truncate text-gray-800">
                            {dataset.filename}
                          </span>
                          <span className="text-xs font-normal opacity-75">
                            {dataset.date}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  <tr>
                    <td className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm font-medium text-gray-900">
                      Execution Date
                    </td>
                    {analysisDatasets.map((dataset) => (
                      <td key={dataset.id} className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm text-gray-900">
                        {dataset.date || 'N/A'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm font-medium text-gray-900">
                      BAT_REF_NO
                    </td>
                    {analysisDatasets.map((dataset) => (
                      <td key={dataset.id} className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm text-gray-900">
                        {dataset.batRefNo || 'N/A'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm font-medium text-gray-900">
                      Testpack ID
                    </td>
                    {analysisDatasets.map((dataset) => (
                      <td key={dataset.id} className="whitespace-nowrap bg-gray-50/50 px-6 py-4 text-sm text-gray-900">
                        {dataset.testpack || 'N/A'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-red-600">
                      Total Failures
                    </td>
                    {comparisonData.map((entry) => (
                      <td key={entry.id} className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-red-600">
                        {entry.totalFailures}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                      Test Case Count
                    </td>
                    {comparisonData.map((entry) => (
                      <td key={entry.id} className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                        {entry.testCaseCount}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                      Test Scenario Count
                    </td>
                    {comparisonData.map((entry) => (
                      <td key={entry.id} className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                        {entry.testScenarioCount}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">User&apos;s FA Overview</h2>
              <p className="mt-1 text-sm text-gray-500">
                Analysis is shown for the selected user only and matches the Test Case Level Analysis pattern.
              </p>
            </div>
            {selectedUser && (
              <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800">
                Selected User: {selectedUser.displayName} ({selectedUser.username})
              </div>
            )}
          </div>
        </div>
        {!selectedUser ? (
          <div className="p-6">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-amber-800">
              <AlertCircle className="mx-auto mb-3 h-8 w-8" />
              <p className="font-semibold">Show All Users is active.</p>
              <p className="mt-1 text-sm">
                Select a user from the Users table to load that user&apos;s FA overview.
              </p>
            </div>
          </div>
        ) : selectedUserDatasets.length === 0 ? (
          <div className="p-6">
            <div className="rounded-lg border border-dashed border-gray-200 p-8 text-center text-gray-500">
              No uploaded datasets found for the selected user.
            </div>
          </div>
        ) : (
          <div className="p-6">
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row">
                <select
                  value={selectedTestpack}
                  onChange={(event) => setSelectedTestpack(event.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  {availableTestpacks.map((testpack) => (
                    <option key={testpack} value={testpack}>
                      {testpack}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search testcase ID"
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <label className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={showFailedOnly}
                  onChange={(event) => setShowFailedOnly(event.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Show failed only
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="w-12 px-3 py-3"></th>
                    {analysisDatasets.map((dataset) => (
                      <th
                        key={dataset.id}
                        scope="col"
                        className="min-w-[280px] px-4 py-3 text-left align-top"
                      >
                        <p className="text-center text-xs font-bold text-gray-700">
                          Execution Date: {dataset.date || 'N/A'}
                        </p>
                        <p className="text-center text-[11px] text-gray-500">
                          BAT_REF_NO: {dataset.batRefNo || 'N/A'}
                        </p>
                        <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                          Test Case ID
                        </p>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {paginatedTestCases.map((testCase) => {
                    const isExpanded = expandedTestCases.has(testCase);

                    return (
                      <React.Fragment key={testCase}>
                        <tr
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => toggleExpandedTestCase(testCase)}
                        >
                          <td className="px-3 py-3 align-top text-center">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleExpandedTestCase(testCase);
                              }}
                              className="rounded-md p-1 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700"
                              aria-label={isExpanded ? `Collapse ${testCase}` : `Expand ${testCase}`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                          {analysisDatasets.map((dataset) => {
                            const matchingEntries = testCaseMatrix.get(testCase)?.get(dataset.id) || [];
                            const hasFailedEntry = matchingEntries.some((entry) => isFailedStatus(entry.status));

                            return (
                              <td key={`${dataset.id}-${testCase}`} className="px-4 py-4 text-center align-top">
                                {matchingEntries.length > 0 ? (
                                  <p className={`break-all text-sm font-semibold ${hasFailedEntry ? 'text-red-600' : 'text-gray-800'}`}>
                                    {testCase}
                                  </p>
                                ) : (
                                  <p className="text-xs text-gray-300">-</p>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                        {isExpanded && (
                          <tr className="bg-gray-50/70">
                            <td className="px-3 py-4"></td>
                            {analysisDatasets.map((dataset) => {
                              const matchingEntries = testCaseMatrix.get(testCase)?.get(dataset.id) || [];
                              const normalizedEntries = dedupeTestCaseEntries(matchingEntries);
                              const failedEntries = normalizedEntries.filter((entry) => isFailedStatus(entry.status));
                              const passedEntries = normalizedEntries.filter((entry) => !isFailedStatus(entry.status));

                              return (
                                <td key={`${dataset.id}-${testCase}-expanded`} className="px-4 py-4 align-top text-center">
                                  <div className="w-full max-w-full overflow-hidden rounded-md border border-gray-200 bg-white p-3 text-center">
                                    {failedEntries.length > 0 ? (
                                      <div className="space-y-3">
                                        {failedEntries.map((failure, index) => (
                                          <div
                                            key={`${dataset.id}-${testCase}-failure-${index}`}
                                            className="w-full max-w-full overflow-hidden rounded border border-red-100 bg-red-50 p-3 text-center"
                                          >
                                            <div className="mb-2 flex items-center justify-center gap-2 text-red-600">
                                              <XCircle className="h-4 w-4" />
                                              <span className="text-sm font-semibold">Failed</span>
                                            </div>
                                            <p className="break-all text-xs text-gray-700">Ref No: {failure.refNo || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">Function ID: {failure.functionId || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">Operation: {failure.operation || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">Error Code: {failure.errorCode || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">
                                              Error MSG: {failure.errorMessage || failure.description || 'N/A'}
                                            </p>
                                            <p className="mt-1 break-all text-xs text-gray-700">
                                              Fix Provided: {failure.fixProvided || 'N/A'}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    ) : passedEntries.length > 0 ? (
                                      <div className="space-y-3">
                                        {passedEntries.map((entry, index) => (
                                          <div
                                            key={`${dataset.id}-${testCase}-pass-${index}`}
                                            className="w-full max-w-full overflow-hidden rounded border border-green-100 bg-green-50 p-3 text-center"
                                          >
                                            <div className="mb-2 flex items-center justify-center gap-2 text-green-700">
                                              <CheckCircle2 className="h-4 w-4" />
                                              <span className="text-sm font-semibold">Pass</span>
                                            </div>
                                            <p className="break-all text-xs text-gray-700">Ref No: {entry.refNo || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">Function ID: {entry.functionId || 'N/A'}</p>
                                            <p className="mt-1 break-all text-xs text-gray-700">Operation: {entry.operation || 'N/A'}</p>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-gray-400">No matching testcase ID in this sheet</p>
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
                  {analysisDatasets.length > 0 && filteredTestCases.length === 0 && (
                    <tr>
                      <td colSpan={analysisDatasets.length + 1} className="px-4 py-8 text-center text-sm text-gray-500">
                        No testcase IDs match your current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredTestCases.length > 0 && (
              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="text-sm text-gray-500">
                  Showing {(currentPage - 1) * TEST_CASES_PER_PAGE + 1} to{' '}
                  {Math.min(currentPage * TEST_CASES_PER_PAGE, filteredTestCases.length)} of{' '}
                  {filteredTestCases.length} testcase(s)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((previous) => Math.max(1, previous - 1))}
                    disabled={currentPage === 1}
                    className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-gray-600">Page {currentPage} of {totalPages}</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((previous) => Math.min(totalPages, previous + 1))}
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
      </section>

      <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-800">Shared Common/Expected Failures</h2>
        </div>
        <div className="overflow-x-auto p-6">
          <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Error Code</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Error Message</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Release</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Created By</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Logged On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {expectedFailures.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-4 text-sm font-medium text-gray-900">{entry.errorCode}</td>
                  <td className="px-4 py-4 text-center text-sm text-gray-700">{entry.errorMessage}</td>
                  <td className="px-4 py-4 text-center text-sm text-gray-700">{entry.releaseDetails || 'N/A'}</td>
                  <td className="px-4 py-4 text-center text-sm text-gray-700">{entry.createdByUsername || 'N/A'}</td>
                  <td className="px-4 py-4 text-center text-sm text-gray-700">{entry.createdAt}</td>
                </tr>
              ))}
              {expectedFailures.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">
                    No shared failure references available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {editingUser ? 'Edit User' : 'Add User'}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {editingUser
                    ? 'Update the user details below.'
                    : 'Create a new user account for the shared FA workspace.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUserSubmit} className="space-y-6 px-6 py-6">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2">
                  <span className="block text-sm font-medium text-gray-700">Username *</span>
                  <input
                    type="text"
                    value={formState.username}
                    onChange={(event) =>
                      setFormState((previous) => ({ ...previous, username: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter username"
                  />
                </label>

                <label className="space-y-2">
                  <span className="block text-sm font-medium text-gray-700">Email ID *</span>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(event) =>
                      setFormState((previous) => ({ ...previous, email: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter email ID"
                  />
                </label>

                <label className="space-y-2">
                  <span className="block text-sm font-medium text-gray-700">Display Name *</span>
                  <input
                    type="text"
                    value={formState.displayName}
                    onChange={(event) =>
                      setFormState((previous) => ({ ...previous, displayName: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter display name"
                  />
                </label>

                <label className="space-y-2">
                  <span className="block text-sm font-medium text-gray-700">Role *</span>
                  <select
                    value={formState.role}
                    onChange={(event) =>
                      setFormState((previous) => ({
                        ...previous,
                        role: event.target.value as 'admin' | 'user',
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>

                {!editingUser && (
                  <label className="space-y-2 md:col-span-2">
                    <span className="block text-sm font-medium text-gray-700">Password *</span>
                    <input
                      type="password"
                      value={formState.password}
                      onChange={(event) =>
                        setFormState((previous) => ({ ...previous, password: event.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      placeholder="Enter password"
                    />
                  </label>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || (Boolean(editingUser) && !isEditDirty)}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                >
                  {isSubmitting
                    ? editingUser
                      ? 'Updating...'
                      : 'Creating...'
                    : editingUser
                      ? 'Update User'
                      : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}



