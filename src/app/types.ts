export interface AppUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  createdAt: string;
}

export interface Failure {
  id: string;
  testCase: string;
  status?: string;
  errorCode?: string;
  errorMessage?: string;
  fixProvided?: string;
  refNo?: string;
  functionId?: string;
  operation?: string;
  category: string;
  severity: string;
  component: string;
  date: string;
  description: string;
  batRefNo?: string;
  testpack?: string;
}

export interface Dataset {
  id: string;
  filename: string;
  date: string;
  batRefNo?: string;
  testpack?: string;
  sourceSheet?: string;
  failures: Failure[];
  uploadedAt?: string;
  createdByUserId?: string;
  createdByUsername?: string;
}

export interface CommonFailureTag {
  errorCode: string;
  errorMessage: string;
  category: string;
  fixRequired: string;
  updatedAt?: string;
  updatedByUserId?: string;
  updatedByUsername?: string;
}

export interface ExpectedFailureEntry {
  id: string;
  errorCode: string;
  errorMessage: string;
  releaseDetails: string;
  fixRequired: string;
  impactedAreas: string;
  createdAt: string;
  clarificationMessage?: string;
  duplicateJustification?: string;
  createdByUserId?: string;
  createdByUsername?: string;
}

export interface ExpectedFailurePayload {
  errorCode: string;
  errorMessage: string;
  releaseDetails: string;
  fixRequired: string;
  impactedAreas: string;
  duplicateJustification?: string;
}

export interface CreateAdminUserPayload {
  username: string;
  email: string;
  displayName: string;
  password: string;
  role: 'admin' | 'user';
}

export interface UpdateAdminUserPayload {
  username: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
}

export interface AuthSessionResponse {
  token: string;
  user: AppUser;
}

export interface AdminUserSummary extends AppUser {
  datasetCount: number;
  expectedFailureCount: number;
  commonFailureTagCount: number;
}

export interface AdminCommonFailureSummary {
  userId: string;
  username: string;
  count: number;
}

export interface AdminOverview {
  users: AdminUserSummary[];
  datasets: Dataset[];
  expectedFailures: ExpectedFailureEntry[];
  commonFailureSummaries: AdminCommonFailureSummary[];
}
