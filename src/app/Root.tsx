import { useState, useCallback, useEffect, type MouseEvent } from 'react';
import { Outlet, NavLink, Navigate, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  GitCompare,
  Activity,
  Tags,
  BookMarked,
  LogOut,
  Shield,
} from 'lucide-react';
import {
  AdminOverview,
  AppUser,
  CommonFailureTag,
  CreateAdminUserPayload,
  Dataset,
  ExpectedFailureEntry,
  ExpectedFailurePayload,
  UpdateAdminUserPayload,
} from './types';
import {
  clearAuthToken,
  createAdminUser as createAdminUserRequest,
  createExpectedFailure as createExpectedFailureRequest,
  deleteAdminUser as deleteAdminUserRequest,
  deleteExpectedFailure as deleteExpectedFailureRequest,
  deleteDataset as deleteDatasetRequest,
  fetchAdminOverview,
  fetchCommonFailureTags,
  fetchCurrentSession,
  fetchDatasets,
  fetchExpectedFailures,
  logoutUser as logoutUserRequest,
  updateAdminUser as updateAdminUserRequest,
  updateExpectedFailure as updateExpectedFailureRequest,
  updateCommonFailureTag as updateCommonFailureTagRequest,
  updateFailureFix as updateFailureFixRequest,
  uploadDataset,
} from './lib/api';

const primaryNavigation = [
  {
    heading: 'Workspace',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        icon: LayoutDashboard,
        end: true,
      },
    ],
  },
  {
    heading: 'Analysis',
    items: [
      {
        to: '/comparison',
        label: 'Compare Sheets',
        icon: GitCompare,
      },
      {
        to: '/common-failures',
        label: 'Failure Categorisation',
        icon: Tags,
      },
    ],
  },
  {
    heading: 'Knowledge Base',
    items: [
      {
        to: '/expected-failures',
        label: 'Common/Expected Failures',
        icon: BookMarked,
      },
    ],
  },
];

export interface RootContextType {
  currentUser: AppUser | null;
  adminOverview: AdminOverview | null;
  datasets: Dataset[];
  commonFailureTags: Record<string, CommonFailureTag>;
  expectedFailures: ExpectedFailureEntry[];
  activeDatasetId: string | null;
  uploadWarning: string | null;
  clearUploadWarning: () => void;
  setActiveDatasetId: (id: string | null) => void;
  removeDataset: (idToRemove: string, e: MouseEvent) => Promise<void>;
  handleFileUpload: (
    files: FileList | File[] | null | undefined,
  ) => Promise<void>;
  updateFailureFix: (
    datasetId: string,
    failureId: string,
    fixProvided: string,
  ) => Promise<void>;
  updateCommonFailureTag: (
    errorCode: string,
    errorMessage: string,
    category: string,
    fixRequired: string,
  ) => Promise<void>;
  createExpectedFailure: (
    payload: ExpectedFailurePayload,
  ) => Promise<void>;
  updateExpectedFailure: (
    id: string,
    payload: ExpectedFailurePayload,
  ) => Promise<void>;
  deleteExpectedFailure: (id: string) => Promise<void>;
  createAdminUser: (
    payload: CreateAdminUserPayload,
  ) => Promise<void>;
  updateAdminUser: (
    id: string,
    payload: UpdateAdminUserPayload,
  ) => Promise<void>;
  deleteAdminUser: (id: string) => Promise<void>;
  logoutUser: () => Promise<void>;
  isProcessing: boolean;
}

export function Root() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [commonFailureTags, setCommonFailureTags] = useState<Record<string, CommonFailureTag>>({});
  const [expectedFailures, setExpectedFailures] = useState<ExpectedFailureEntry[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);

  const clearUploadWarning = useCallback(() => {
    setUploadWarning(null);
  }, []);

  const refreshAdminOverviewIfNeeded = useCallback(async (user?: AppUser | null) => {
    if ((user || currentUser)?.role !== 'admin') {
      setAdminOverview(null);
      return;
    }

    const overview = await fetchAdminOverview();
    setAdminOverview(overview);
  }, [currentUser]);

  const resetWorkspace = useCallback(() => {
    setAdminOverview(null);
    setDatasets([]);
    setCommonFailureTags({});
    setExpectedFailures([]);
    setActiveDatasetId(null);
    setUploadWarning(null);
  }, []);

  const logoutUser = useCallback(async () => {
    try {
      await logoutUserRequest();
    } catch {
      // Ignore logout request failures and clear local session anyway.
    } finally {
      clearAuthToken();
      setCurrentUser(null);
      resetWorkspace();
      navigate('/login', { replace: true });
    }
  }, [navigate, resetWorkspace]);

  useEffect(() => {
    let ignore = false;

    async function loadData() {
      try {
        const session = await fetchCurrentSession();
        if (ignore) return;

        setCurrentUser(session.user);

        const [storedDatasets, storedCommonFailureTags, storedExpectedFailures, overview] = await Promise.all([
          fetchDatasets(),
          fetchCommonFailureTags(),
          fetchExpectedFailures(),
          session.user.role === 'admin' ? fetchAdminOverview() : Promise.resolve(null),
        ]);
        if (ignore) return;

        setDatasets(storedDatasets);
        setCommonFailureTags(storedCommonFailureTags);
        setExpectedFailures(storedExpectedFailures);
        setAdminOverview(overview);
        setActiveDatasetId(
          storedDatasets.length > 0 ? storedDatasets[storedDatasets.length - 1].id : null,
        );
      } catch {
        clearAuthToken();
        setCurrentUser(null);
        resetWorkspace();
      } finally {
        if (!ignore) {
          setIsInitialized(true);
        }
      }
    }

    loadData();

    return () => {
      ignore = true;
    };
  }, [resetWorkspace]);

  const handleFileUpload = useCallback(async (files: FileList | File[] | null | undefined) => {
    const fileList = Array.from(files || []);

    if (fileList.length === 0) {
      return;
    }

    const knownFilenames = new Set(datasets.map((dataset) => dataset.filename.trim().toLowerCase()));
    const duplicateNames: string[] = [];
    const failedUploads: string[] = [];
    const uploadedDatasets: Dataset[] = [];

    setIsProcessing(true);
    setUploadWarning(null);

    try {
      for (const file of fileList) {
        const normalizedFilename = file.name.trim().toLowerCase();

        if (knownFilenames.has(normalizedFilename)) {
          duplicateNames.push(file.name);
          continue;
        }

        try {
          const newDataset = await uploadDataset(file);
          uploadedDatasets.push(newDataset);
          knownFilenames.add(normalizedFilename);
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : 'Error uploading file. Please ensure the backend is running and the sheet format is valid.';

          if (
            message.toLowerCase().includes('duplicate') ||
            message.toLowerCase().includes('already been uploaded')
          ) {
            duplicateNames.push(file.name);
            knownFilenames.add(normalizedFilename);
            continue;
          }

          failedUploads.push(file.name);
        }
      }

      if (uploadedDatasets.length > 0) {
        setDatasets((prev) => [...prev, ...uploadedDatasets]);
        setActiveDatasetId(uploadedDatasets[uploadedDatasets.length - 1].id);
      }

      if (duplicateNames.length > 0) {
        setUploadWarning(
          `Duplicate sheet upload is not allowed. Skipped: ${duplicateNames.join(', ')}.`,
        );
      }

      if (failedUploads.length > 0) {
        alert(
          `Failed to upload: ${failedUploads.join(', ')}. Please ensure the backend is running and the sheet format is valid.`,
        );
      }

      await refreshAdminOverviewIfNeeded();
    } finally {
      setIsProcessing(false);
    }
  }, [datasets, refreshAdminOverviewIfNeeded]);

  const removeDataset = useCallback(async (idToRemove: string, e: MouseEvent) => {
    e.stopPropagation();

    try {
      await deleteDatasetRequest(idToRemove);

      setDatasets((prev) => {
        const newDatasets = prev.filter((d) => d.id !== idToRemove);

        if (activeDatasetId === idToRemove) {
          setActiveDatasetId(newDatasets.length > 0 ? newDatasets[newDatasets.length - 1].id : null);
        }

        return newDatasets;
      });

      await refreshAdminOverviewIfNeeded();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to remove dataset from the backend.');
    }
  }, [activeDatasetId, refreshAdminOverviewIfNeeded]);

  const updateFailureFix = useCallback(async (datasetId: string, failureId: string, fixProvided: string) => {
    const updatedDataset = await updateFailureFixRequest(datasetId, failureId, fixProvided);

    setDatasets((prev) =>
      prev.map((dataset) => (dataset.id === datasetId ? updatedDataset : dataset)),
    );

    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const createExpectedFailure = useCallback(async (payload: ExpectedFailurePayload) => {
    const updatedEntries = await createExpectedFailureRequest(payload);
    setExpectedFailures(updatedEntries);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const deleteExpectedFailure = useCallback(async (id: string) => {
    const updatedEntries = await deleteExpectedFailureRequest(id);
    setExpectedFailures(updatedEntries);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const updateExpectedFailure = useCallback(async (id: string, payload: ExpectedFailurePayload) => {
    const updatedEntries = await updateExpectedFailureRequest(id, payload);
    setExpectedFailures(updatedEntries);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const updateCommonFailureTag = useCallback(async (errorCode: string, errorMessage: string, category: string, fixRequired: string) => {
    const updatedTags = await updateCommonFailureTagRequest(errorCode, errorMessage, category, fixRequired);
    setCommonFailureTags(updatedTags);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const createAdminUser = useCallback(async (payload: CreateAdminUserPayload) => {
    await createAdminUserRequest(payload);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  const updateAdminUser = useCallback(async (id: string, payload: UpdateAdminUserPayload) => {
    const response = await updateAdminUserRequest(id, payload);

    if (currentUser?.id === response.user.id) {
      setCurrentUser(response.user);
    }

    await refreshAdminOverviewIfNeeded(currentUser?.id === response.user.id ? response.user : currentUser);
  }, [currentUser, refreshAdminOverviewIfNeeded]);

  const deleteAdminUser = useCallback(async (id: string) => {
    await deleteAdminUserRequest(id);
    await refreshAdminOverviewIfNeeded();
  }, [refreshAdminOverviewIfNeeded]);

  useEffect(() => {
    if (activeDatasetId && !datasets.some((dataset) => dataset.id === activeDatasetId)) {
      setActiveDatasetId(datasets.length > 0 ? datasets[datasets.length - 1].id : null);
    }
  }, [activeDatasetId, datasets]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="flex flex-col items-center">
          <Activity className="mb-4 h-12 w-12 animate-pulse text-blue-600" />
          <p className="font-medium text-gray-500">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  const adminNavigation =
    currentUser.role === 'admin'
      ? [
          {
            heading: 'Administration',
            items: [
              {
                to: '/admin',
                label: 'Admin Overview',
                icon: Shield,
              },
            ],
          },
        ]
      : [];

  const navigationSections = [...primaryNavigation, ...adminNavigation];

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <nav className="sticky top-0 z-10 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-16 items-center justify-between gap-6 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex flex-shrink-0 items-center gap-2">
                <Activity className="h-8 w-8 text-blue-600" />
                <div>
                  <span className="block text-xl font-bold text-gray-900">
                    Failure Analysis Tool
                  </span>
                  <span className="block text-xs uppercase tracking-[0.2em] text-gray-500">
                    Shared QA Workspace
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-right md:block">
                <p className="text-sm font-semibold text-gray-900">{currentUser.displayName}</p>
                <p className="text-xs uppercase tracking-wide text-gray-500">{currentUser.role}</p>
              </div>
              <button
                type="button"
                onClick={logoutUser}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>

          <div className="border-t border-gray-200 py-3">
            <div className="flex gap-4 overflow-x-auto pb-1">
              {navigationSections.map((section) => (
                <div
                  key={section.heading}
                  className="min-w-fit rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2"
                >
                  <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-500">
                    {section.heading}
                  </p>
                  <div className="mt-2 flex flex-nowrap gap-2">
                    {section.items.map((item) => {
                      const Icon = item.icon;

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          className={({ isActive }) =>
                            `inline-flex min-w-fit items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                              isActive
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'bg-white text-gray-600 hover:bg-blue-50 hover:text-blue-700'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </nav>

      <main className="relative mx-auto w-full max-w-7xl flex-1 p-8">
        <Outlet
          context={{
            currentUser,
            adminOverview,
            datasets,
            commonFailureTags,
            expectedFailures,
            activeDatasetId,
            uploadWarning,
            clearUploadWarning,
            setActiveDatasetId,
            removeDataset,
            handleFileUpload,
            updateFailureFix,
            updateCommonFailureTag,
            createExpectedFailure,
            updateExpectedFailure,
            deleteExpectedFailure,
            createAdminUser,
            updateAdminUser,
            deleteAdminUser,
            logoutUser,
            isProcessing,
          }}
        />
      </main>
    </div>
  );
}
