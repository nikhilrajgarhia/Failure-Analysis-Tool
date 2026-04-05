import cors from 'cors';
import express from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, 'data');
const dataFile = path.join(dataDir, 'datasets.json');
const commonFailureTagsFile = path.join(
  dataDir,
  'common-failure-tags.json',
);
const expectedFailuresFile = path.join(
  dataDir,
  'expected-failures.json',
);
const usersFile = path.join(dataDir, 'users.json');
const sessionsFile = path.join(dataDir, 'sessions.json');
const DEFAULT_ADMIN_USERNAME =
  process.env.DEFAULT_ADMIN_USERNAME || 'admin';
const DEFAULT_ADMIN_DISPLAY_NAME =
  process.env.DEFAULT_ADMIN_DISPLAY_NAME || 'Administrator';
const DEFAULT_ADMIN_PASSWORD =
  process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@123';
const DEFAULT_ADMIN_EMAIL =
  process.env.DEFAULT_ADMIN_EMAIL || 'admin@failureanalysis.local';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

function normalizeHeaderKey(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function todayIso() {
  return new Date().toISOString().split('T')[0];
}

function normalizeDate(value) {
  if (!value) {
    return todayIso();
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().split('T')[0];
  }

  const textValue = String(value).trim();
  const parsed = new Date(textValue);

  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return textValue;
}

function normalizeCellValue(value, fallback = '') {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  return String(value).trim();
}

function normalizeEmail(value) {
  return normalizeCellValue(value).toLowerCase();
}

function normalizeTestCaseId(value) {
  return normalizeCellValue(value)
    .replace(/"/g, '')
    .replace(/\t/g, '')
    .trim();
}

function createCommonFailureKey(errorCode, errorMessage) {
  return [
    normalizeCellValue(errorCode).toUpperCase(),
    normalizeCellValue(errorMessage).toUpperCase(),
  ].join('::');
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const derivedKey = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, passwordHash) {
  const [salt, storedHash] = String(passwordHash || '').split(':');

  if (!salt || !storedHash) {
    return false;
  }

  const derivedKey = scryptSync(password, salt, 64);
  const storedBuffer = Buffer.from(storedHash, 'hex');

  if (derivedKey.length !== storedBuffer.length) {
    return false;
  }

  return timingSafeEqual(derivedKey, storedBuffer);
}

function createSessionToken() {
  return randomBytes(32).toString('hex');
}

function getAuthorizationToken(request) {
  const authorizationHeader = request.headers.authorization || '';
  const [scheme, token] = authorizationHeader.split(' ');

  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }

  return token;
}

function isLegacyCommonFailureTagMap(value) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).some(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        ('errorCode' in entry || 'errorMessage' in entry),
    )
  );
}

function selectWorksheet(workbook) {
  const preferredSheetName = workbook.SheetNames.find(
    (name) => normalizeCellValue(name).toLowerCase() === 'data',
  );
  const sheetName = preferredSheetName || workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error('The uploaded file does not contain any worksheets.');
  }

  return {
    sheetName,
    worksheet: workbook.Sheets[sheetName],
  };
}

function getWorksheetRows(worksheet) {
  if (!worksheet) {
    return [];
  }

  return XLSX.utils.sheet_to_json(worksheet, {
    defval: '',
    raw: false,
  }).filter((row) =>
    Object.values(row).some((value) => normalizeCellValue(value) !== ''),
  );
}

function getRowValue(row, keys, fallback = '') {
  const normalizedRow = Object.entries(row).reduce((result, [key, value]) => {
    result[normalizeHeaderKey(key)] = value;
    return result;
  }, {});

  for (const key of keys) {
    const value = normalizedRow[normalizeHeaderKey(key)];

    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }

  return fallback;
}

function getSheetValue(rows, keys, fallback = '') {
  for (const row of rows) {
    const value = getRowValue(row, keys);

    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }

  return fallback;
}

function getSheetRowsByName(workbook, worksheetName) {
  const targetSheet = workbook.SheetNames.find(
    (name) => normalizeCellValue(name).toLowerCase() === worksheetName.toLowerCase(),
  );

  if (!targetSheet) {
    return [];
  }

  return getWorksheetRows(workbook.Sheets[targetSheet]);
}

async function ensureDataStore() {
  await fs.mkdir(dataDir, { recursive: true });

  const fileDefaults = [
    [dataFile, '[]'],
    [commonFailureTagsFile, '{}'],
    [expectedFailuresFile, '[]'],
    [usersFile, '[]'],
    [sessionsFile, '[]'],
  ];

  for (const [filePath, defaultValue] of fileDefaults) {
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, defaultValue, 'utf8');
    }
  }
}

async function readUsers() {
  await ensureDataStore();
  const raw = await fs.readFile(usersFile, 'utf8');
  const parsed = JSON.parse(raw);
  const users = Array.isArray(parsed) ? parsed : [];
  let didChange = false;
  const normalizedUsers = users.map((user) => {
    if (user.email) {
      return {
        ...user,
        email: normalizeEmail(user.email),
      };
    }
    didChange = true;
    return {
      ...user,
      email: `${normalizeCellValue(user.username, 'user')}@failureanalysis.local`.toLowerCase(),
    };
  });
  if (didChange) {
    await writeUsers(normalizedUsers);
  }
  return normalizedUsers;
}

async function writeUsers(users) {
  await ensureDataStore();
  await fs.writeFile(usersFile, JSON.stringify(users, null, 2), 'utf8');
}

async function ensureDefaultAdminUser() {
  const users = await readUsers();
  const existingAdmin = users.find(
    (user) => user.role === 'admin' || user.username === DEFAULT_ADMIN_USERNAME,
  );

  if (existingAdmin) {
    return existingAdmin;
  }

  const adminUser = {
    id: randomUUID(),
    username: DEFAULT_ADMIN_USERNAME,
    email: DEFAULT_ADMIN_EMAIL,
    displayName: DEFAULT_ADMIN_DISPLAY_NAME,
    passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD),
    role: 'admin',
    createdAt: todayIso(),
  };

  users.unshift(adminUser);
  await writeUsers(users);
  return adminUser;
}

async function readSessions() {
  await ensureDataStore();
  const raw = await fs.readFile(sessionsFile, 'utf8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function writeSessions(sessions) {
  await ensureDataStore();
  await fs.writeFile(sessionsFile, JSON.stringify(sessions, null, 2), 'utf8');
}
function createUserRecord({
  username,
  email,
  displayName,
  password,
  role = 'user',
}) {
  return {
    id: randomUUID(),
    username: normalizeCellValue(username).toLowerCase(),
    email: normalizeEmail(email),
    displayName: normalizeCellValue(displayName),
    passwordHash: hashPassword(password),
    role,
    createdAt: todayIso(),
  };
}
async function deleteUserOwnedData(userId) {
  const [datasets, expectedFailures, sessions, allCommonFailureTagsByUser] = await Promise.all([
    readDatasets(),
    readExpectedFailures(),
    readSessions(),
    readAllCommonFailureTagsByUser(),
  ]);
  const nextDatasets = datasets.filter((dataset) => dataset.createdByUserId !== userId);
  const nextExpectedFailures = expectedFailures.filter((entry) => entry.createdByUserId !== userId);
  const nextSessions = sessions.filter((session) => session.userId !== userId);
  const nextCommonFailureTagsByUser = { ...allCommonFailureTagsByUser };
  delete nextCommonFailureTagsByUser[userId];
  await Promise.all([
    writeDatasets(nextDatasets),
    writeExpectedFailures(nextExpectedFailures),
    writeSessions(nextSessions),
    writeAllCommonFailureTagsByUser(nextCommonFailureTagsByUser),
  ]);
}

async function readDatasets() {
  await ensureDataStore();
  const raw = await fs.readFile(dataFile, 'utf8');
  const parsed = JSON.parse(raw);
  const adminUser = await ensureDefaultAdminUser();
  const datasets = Array.isArray(parsed) ? parsed : [];
  let didChange = false;

  const normalizedDatasets = datasets.map((dataset) => {
    if (dataset.createdByUserId) {
      return dataset;
    }

    didChange = true;
    return {
      ...dataset,
      uploadedAt: dataset.uploadedAt || new Date().toISOString(),
      createdByUserId: adminUser.id,
      createdByUsername: adminUser.username,
    };
  });

  if (didChange) {
    await writeDatasets(normalizedDatasets);
  }

  return normalizedDatasets;
}

async function writeDatasets(datasets) {
  await ensureDataStore();
  await fs.writeFile(dataFile, JSON.stringify(datasets, null, 2), 'utf8');
}

async function readAllCommonFailureTagsByUser() {
  await ensureDataStore();
  const raw = await fs.readFile(commonFailureTagsFile, 'utf8');
  const parsed = JSON.parse(raw);
  const adminUser = await ensureDefaultAdminUser();

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }

  if (isLegacyCommonFailureTagMap(parsed)) {
    const migrated = {
      [adminUser.id]: parsed,
    };
    await writeAllCommonFailureTagsByUser(migrated);
    return migrated;
  }

  return parsed;
}

async function writeAllCommonFailureTagsByUser(tagsByUser) {
  await ensureDataStore();
  await fs.writeFile(
    commonFailureTagsFile,
    JSON.stringify(tagsByUser, null, 2),
    'utf8',
  );
}

async function readExpectedFailures() {
  await ensureDataStore();
  const raw = await fs.readFile(expectedFailuresFile, 'utf8');
  const parsed = JSON.parse(raw);
  const adminUser = await ensureDefaultAdminUser();
  const entries = Array.isArray(parsed) ? parsed : [];
  let didChange = false;

  const normalizedEntries = entries.map((entry) => {
    if (entry.createdByUserId) {
      return entry;
    }

    didChange = true;
    return {
      ...entry,
      createdByUserId: adminUser.id,
      createdByUsername: adminUser.username,
    };
  });

  if (didChange) {
    await writeExpectedFailures(normalizedEntries);
  }

  return normalizedEntries;
}

async function writeExpectedFailures(entries) {
  await ensureDataStore();
  await fs.writeFile(
    expectedFailuresFile,
    JSON.stringify(entries, null, 2),
    'utf8',
  );
}

function parseDataset(file, user) {
  const workbook = XLSX.read(file.buffer, {
    type: 'buffer',
    cellDates: true,
  });
  const { sheetName, worksheet } = selectWorksheet(workbook);
  const rows = getWorksheetRows(worksheet);
  const verificationPointRows = getSheetRowsByName(
    workbook,
    'Verification_point',
  );
  const dataRows = getSheetRowsByName(workbook, 'Data');

  const failures = rows.map((row, index) => ({
    id: normalizeCellValue(getRowValue(row, ['ID', 'FAILURE_ID', 'ROW_ID']), `failure-${index + 1}`),
    testCase: normalizeTestCaseId(getRowValue(row, ['TESTCASE ID', 'TEST CASE ID', 'TEST CASE', 'TESTCASE', 'TEST_CASE'])) || 'Unknown',
    status: normalizeCellValue(getRowValue(row, ['STATUS']), 'Unknown'),
    errorCode: normalizeCellValue(getRowValue(row, ['ERROR CODE', 'ERROR_CODE'])),
    errorMessage: normalizeCellValue(getRowValue(row, ['ERROR MSG', 'ERROR MESSAGE', 'ERROR_MSG'])),
    fixProvided: '',
    refNo: normalizeCellValue(getRowValue(row, ['REF NO', 'REFERENCE NUMBER', 'REFNO'])),
    functionId: normalizeCellValue(getRowValue(row, ['FUNCTION ID', 'FUNCTION_ID'])),
    operation: normalizeCellValue(getRowValue(row, ['OPERATION', 'ACTION CODE', 'ACTION_CODE'])),
    category: normalizeCellValue(getRowValue(row, ['CATEGORY']), 'Uncategorized'),
    severity: normalizeCellValue(getRowValue(row, ['SEVERITY']), 'Medium'),
    component: normalizeCellValue(getRowValue(row, ['COMPONENT', 'MODULE']), 'Unknown'),
    date: normalizeDate(getRowValue(row, ['EXE_DT', 'EXE DATE', 'DATE'])),
    description: normalizeCellValue(getRowValue(row, ['ERROR MSG', 'ERROR MESSAGE', 'ERROR_MSG', 'DESCRIPTION', 'FAILURE REASON', 'REASON']), 'No description provided'),
    batRefNo: normalizeCellValue(getRowValue(row, ['BAT_REF_NO', 'BAT REF NO'])),
    testpack: normalizeCellValue(getRowValue(row, ['TESTPACK ID', 'TESTPACK']), normalizeCellValue(getSheetValue(dataRows, ['TESTPACK ID', 'TESTPACK']))),
  }));

  const sheetDate = normalizeDate(
    getSheetValue(
      verificationPointRows,
      ['EXE_DT', 'EXECUTION_DATE'],
      getSheetValue(rows, ['EXE_DT', 'EXECUTION_DATE', 'START TIME', 'DATE']),
    ),
  );
  const batRefNo = normalizeCellValue(
    getSheetValue(
      verificationPointRows,
      ['BAT_REF_NO', 'BAT REF NO'],
      getSheetValue(rows, ['BAT_REF_NO', 'BAT REF NO']),
    ),
  );
  const testpack = normalizeCellValue(
    getSheetValue(
      dataRows,
      ['TESTPACK ID', 'TESTPACK'],
      getSheetValue(rows, ['TESTPACK ID', 'TESTPACK']),
    ),
  );

  return {
    id: randomUUID(),
    filename: file.originalname,
    date: sheetDate,
    batRefNo,
    testpack,
    sourceSheet: sheetName,
    failures,
    uploadedAt: new Date().toISOString(),
    createdByUserId: user.id,
    createdByUsername: user.username,
  };
}

async function authenticateRequest(request, response, next) {
  try {
    const token = getAuthorizationToken(request);

    if (!token) {
      response.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const sessions = await readSessions();
    const session = sessions.find((entry) => entry.token === token);

    if (!session) {
      response.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    const users = await readUsers();
    const user = users.find((entry) => entry.id === session.userId);

    if (!user) {
      response.status(401).json({ error: 'User not found for this session.' });
      return;
    }

    request.user = sanitizeUser(user);
    request.sessionToken = token;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(request, response, next) {
  if (request.user?.role !== 'admin') {
    response.status(403).json({ error: 'Admin access is required.' });
    return;
  }

  next();
}

function canManageOwnedRecord(requestUser, ownerUserId) {
  return requestUser?.role === 'admin' || requestUser?.id === ownerUserId;
}

app.get('/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.post('/api/auth/register', async (request, response, next) => {
  try {
    const username = normalizeCellValue(request.body?.username).toLowerCase();
    const email = normalizeEmail(request.body?.email);
    const displayName = normalizeCellValue(request.body?.displayName);
    const password = normalizeCellValue(request.body?.password);

    if (!username || !email || !displayName || !password) {
      response.status(400).json({ error: 'Username, email, display name, and password are required.' });
      return;
    }

    const users = await readUsers();
    const existingUser = users.find(
      (user) =>
        user.username.toLowerCase() === username ||
        normalizeEmail(user.email) === email,
    );

    if (existingUser) {
      response.status(409).json({ error: 'Username or email already exists.' });
      return;
    }

    const user = createUserRecord({
      username,
      email,
      displayName,
      password,
      role: 'user',
    });
    users.push(user);
    await writeUsers(users);

    const token = createSessionToken();
    const sessions = await readSessions();
    sessions.push({
      token,
      userId: user.id,
      createdAt: new Date().toISOString(),
    });
    await writeSessions(sessions);

    response.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/login', async (request, response, next) => {
  try {
    const username = normalizeCellValue(request.body?.username).toLowerCase();
    const password = normalizeCellValue(request.body?.password);

    if (!username || !password) {
      response.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const users = await readUsers();
    const user = users.find(
      (entry) => entry.username.toLowerCase() === username,
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      response.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSessionToken();
    const sessions = await readSessions();
    sessions.push({
      token,
      userId: user.id,
      createdAt: new Date().toISOString(),
    });
    await writeSessions(sessions);

    response.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
});

app.use('/api', authenticateRequest);

app.get('/api/auth/session', async (request, response) => {
  response.json({ user: request.user });
});

app.post('/api/auth/logout', async (request, response, next) => {
  try {
    const sessions = await readSessions();
    const nextSessions = sessions.filter(
      (entry) => entry.token !== request.sessionToken,
    );
    await writeSessions(nextSessions);
    response.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/users', requireAdmin, async (request, response, next) => {
  try {
    const username = normalizeCellValue(request.body?.username).toLowerCase();
    const email = normalizeEmail(request.body?.email);
    const displayName = normalizeCellValue(request.body?.displayName);
    const password = normalizeCellValue(request.body?.password);
    const role = normalizeCellValue(request.body?.role, 'user').toLowerCase();
    if (!username || !email || !displayName || !password || !['admin', 'user'].includes(role)) {
      response.status(400).json({
        error: 'Username, email, display name, password, and valid role are required.',
      });
      return;
    }
    const users = await readUsers();
    const existingUser = users.find(
      (user) =>
        user.username.toLowerCase() === username ||
        normalizeEmail(user.email) === email,
    );
    if (existingUser) {
      response.status(409).json({ error: 'Username or email already exists.' });
      return;
    }
    const user = createUserRecord({
      username,
      email,
      displayName,
      password,
      role,
    });
    users.push(user);
    await writeUsers(users);
    response.status(201).json({ user: sanitizeUser(user) });
  } catch (error) {
    next(error);
  }
});
app.patch('/api/admin/users/:id', requireAdmin, async (request, response, next) => {
  try {
    const username = normalizeCellValue(request.body?.username).toLowerCase();
    const email = normalizeEmail(request.body?.email);
    const displayName = normalizeCellValue(request.body?.displayName);
    const role = normalizeCellValue(request.body?.role).toLowerCase();
    if (!username || !email || !displayName || !['admin', 'user'].includes(role)) {
      response.status(400).json({
        error: 'Username, email, display name, and valid role are required.',
      });
      return;
    }
    const users = await readUsers();
    const userIndex = users.findIndex((entry) => entry.id === request.params.id);
    if (userIndex === -1) {
      response.status(404).json({ error: 'User not found.' });
      return;
    }
    const existingUser = users[userIndex];
    const duplicateUser = users.find(
      (entry, index) =>
        index !== userIndex &&
        (entry.username.toLowerCase() === username || normalizeEmail(entry.email) === email),
    );
    if (duplicateUser) {
      response.status(409).json({ error: 'Username or email already exists.' });
      return;
    }
    if (existingUser.role === 'admin' && role !== 'admin') {
      const adminCount = users.filter((entry) => entry.role === 'admin').length;
      if (adminCount <= 1) {
        response.status(400).json({
          error: 'At least one admin user must remain in the system.',
        });
        return;
      }
    }
    users[userIndex] = {
      ...existingUser,
      username,
      email,
      displayName,
      role,
    };
    await writeUsers(users);
    const datasets = await readDatasets();
    const nextDatasets = datasets.map((dataset) =>
      dataset.createdByUserId === existingUser.id
        ? { ...dataset, createdByUsername: username }
        : dataset,
    );
    await writeDatasets(nextDatasets);
    const expectedFailures = await readExpectedFailures();
    const nextExpectedFailures = expectedFailures.map((entry) =>
      entry.createdByUserId === existingUser.id
        ? { ...entry, createdByUsername: username }
        : entry,
    );
    await writeExpectedFailures(nextExpectedFailures);
    const allCommonFailureTagsByUser = await readAllCommonFailureTagsByUser();
    if (allCommonFailureTagsByUser[existingUser.id]) {
      const nextTags = Object.fromEntries(
        Object.entries(allCommonFailureTagsByUser[existingUser.id]).map(([key, value]) => [
          key,
          value.updatedByUserId === existingUser.id
            ? { ...value, updatedByUsername: username }
            : value,
        ]),
      );
      allCommonFailureTagsByUser[existingUser.id] = nextTags;
      await writeAllCommonFailureTagsByUser(allCommonFailureTagsByUser);
    }
    response.json({ user: sanitizeUser(users[userIndex]) });
  } catch (error) {
    next(error);
  }
});
app.delete('/api/admin/users/:id', requireAdmin, async (request, response, next) => {
  try {
    if (request.user.id === request.params.id) {
      response.status(400).json({ error: 'You cannot delete the currently signed-in admin user.' });
      return;
    }
    const users = await readUsers();
    const userToDelete = users.find((entry) => entry.id === request.params.id);
    if (!userToDelete) {
      response.status(404).json({ error: 'User not found.' });
      return;
    }
    if (userToDelete.role === 'admin') {
      const adminCount = users.filter((entry) => entry.role === 'admin').length;
      if (adminCount <= 1) {
        response.status(400).json({ error: 'At least one admin user must remain in the system.' });
        return;
      }
    }
    const nextUsers = users.filter((entry) => entry.id !== request.params.id);
    await writeUsers(nextUsers);
    await deleteUserOwnedData(request.params.id);
    response.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/overview', requireAdmin, async (_request, response, next) => {
  try {
    const [users, datasets, expectedFailures, allCommonFailureTagsByUser] = await Promise.all([
      readUsers(),
      readDatasets(),
      readExpectedFailures(),
      readAllCommonFailureTagsByUser(),
    ]);

    const userSummaries = users.map((user) => ({
      ...sanitizeUser(user),
      datasetCount: datasets.filter(
        (dataset) => dataset.createdByUserId === user.id,
      ).length,
      expectedFailureCount: expectedFailures.filter(
        (entry) => entry.createdByUserId === user.id,
      ).length,
      commonFailureTagCount: Object.keys(
        allCommonFailureTagsByUser[user.id] || {},
      ).length,
    }));

    const datasetSummaries = datasets.map((dataset) => ({
      id: dataset.id,
      filename: dataset.filename,
      date: dataset.date,
      batRefNo: dataset.batRefNo,
      testpack: dataset.testpack,
      uploadedAt: dataset.uploadedAt,
      createdByUserId: dataset.createdByUserId,
      createdByUsername: dataset.createdByUsername,
      failureCount: Array.isArray(dataset.failures)
        ? dataset.failures.length
        : 0,
    }));

    const commonFailureSummaries = users.map((user) => ({
      userId: user.id,
      username: user.username,
      count: Object.keys(allCommonFailureTagsByUser[user.id] || {}).length,
    }));

    response.json({
      users: userSummaries,
      datasets,
      expectedFailures,
      commonFailureSummaries,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/datasets', async (request, response, next) => {
  try {
    const datasets = await readDatasets();
    response.json(
      datasets.filter(
        (dataset) => dataset.createdByUserId === request.user.id,
      ),
    );
  } catch (error) {
    next(error);
  }
});

app.get('/api/datasets/:id', async (request, response, next) => {
  try {
    const datasets = await readDatasets();
    const dataset = datasets.find((entry) => entry.id === request.params.id);

    if (!dataset) {
      response.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    if (!canManageOwnedRecord(request.user, dataset.createdByUserId)) {
      response.status(403).json({ error: 'You do not have access to this dataset.' });
      return;
    }

    response.json(dataset);
  } catch (error) {
    next(error);
  }
});

app.post('/api/datasets/upload', upload.single('file'), async (request, response, next) => {
  try {
    if (!request.file) {
      response.status(400).json({ error: 'Please attach a file in the "file" field.' });
      return;
    }

    const datasets = await readDatasets();
    const incomingFilename = normalizeCellValue(request.file.originalname).toLowerCase();
    const duplicateDataset = datasets.find(
      (entry) =>
        entry.createdByUserId === request.user.id &&
        normalizeCellValue(entry.filename).toLowerCase() === incomingFilename,
    );

    if (duplicateDataset) {
      response.status(409).json({
        error: `Duplicate sheet upload is not allowed. "${request.file.originalname}" has already been uploaded in your workspace.`,
      });
      return;
    }

    const dataset = parseDataset(request.file, request.user);
    datasets.push(dataset);
    await writeDatasets(datasets);

    response.status(201).json(dataset);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/datasets/:id', async (request, response, next) => {
  try {
    const datasets = await readDatasets();
    const dataset = datasets.find((entry) => entry.id === request.params.id);

    if (!dataset) {
      response.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    if (!canManageOwnedRecord(request.user, dataset.createdByUserId)) {
      response.status(403).json({ error: 'You do not have permission to delete this dataset.' });
      return;
    }

    const nextDatasets = datasets.filter((entry) => entry.id !== request.params.id);
    await writeDatasets(nextDatasets);
    response.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.patch('/api/common-failure-tags', async (request, response, next) => {
  try {
    const errorCode = normalizeCellValue(request.body?.errorCode);
    const errorMessage = normalizeCellValue(request.body?.errorMessage);
    const category = normalizeCellValue(request.body?.category);
    const fixRequired = normalizeCellValue(
      request.body?.fixRequired,
    );

    if (!errorCode && !errorMessage) {
      response.status(400).json({
        error: 'Error Code or Error Msg is required.',
      });
      return;
    }

    const key = createCommonFailureKey(errorCode, errorMessage);
    const tagsByUser = await readAllCommonFailureTagsByUser();
    const currentUserTags = tagsByUser[request.user.id] || {};

    currentUserTags[key] = {
      errorCode,
      errorMessage,
      category,
      fixRequired,
      updatedAt: new Date().toISOString(),
      updatedByUserId: request.user.id,
      updatedByUsername: request.user.username,
    };

    tagsByUser[request.user.id] = currentUserTags;
    await writeAllCommonFailureTagsByUser(tagsByUser);
    response.json(currentUserTags);
  } catch (error) {
    next(error);
  }
});

app.get('/api/common-failure-tags', async (request, response, next) => {
  try {
    const tagsByUser = await readAllCommonFailureTagsByUser();
    response.json(tagsByUser[request.user.id] || {});
  } catch (error) {
    next(error);
  }
});

app.get('/api/expected-failures', async (_request, response, next) => {
  try {
    const entries = await readExpectedFailures();
    response.json(entries);
  } catch (error) {
    next(error);
  }
});

app.post('/api/expected-failures', async (request, response, next) => {
  try {
    const errorCode = normalizeCellValue(request.body?.errorCode);
    const errorMessage = normalizeCellValue(request.body?.errorMessage);
    const releaseDetails = normalizeCellValue(
      request.body?.releaseDetails,
    );
    const fixRequired = normalizeCellValue(request.body?.fixRequired);
    const impactedAreas = normalizeCellValue(request.body?.impactedAreas);
    const duplicateJustification = normalizeCellValue(
      request.body?.duplicateJustification,
    );

    if (!errorCode || !errorMessage || !releaseDetails || !fixRequired || !impactedAreas) {
      response.status(400).json({
        error: 'All expected failure fields are required.',
      });
      return;
    }

    const entries = await readExpectedFailures();
    const isDuplicateEntry = entries.some(
      (entry) =>
        normalizeCellValue(entry.errorCode).toLowerCase() ===
          errorCode.toLowerCase() &&
        normalizeCellValue(entry.errorMessage).toLowerCase() ===
          errorMessage.toLowerCase() &&
        normalizeCellValue(entry.releaseDetails).toLowerCase() ===
          releaseDetails.toLowerCase(),
    );

    if (isDuplicateEntry && !duplicateJustification) {
      response.status(400).json({
        error: 'Duplicate Justification is required for duplicate records.',
      });
      return;
    }

    entries.unshift({
      id: randomUUID(),
      errorCode,
      errorMessage,
      releaseDetails,
      fixRequired,
      impactedAreas,
      createdAt: todayIso(),
      duplicateJustification,
      clarificationMessage: '',
      createdByUserId: request.user.id,
      createdByUsername: request.user.username,
    });

    await writeExpectedFailures(entries);
    response.status(201).json(entries);
  } catch (error) {
    next(error);
  }
});

app.patch('/api/expected-failures/:id', async (request, response, next) => {
  try {
    const errorCode = normalizeCellValue(request.body?.errorCode);
    const errorMessage = normalizeCellValue(request.body?.errorMessage);
    const releaseDetails = normalizeCellValue(
      request.body?.releaseDetails,
    );
    const fixRequired = normalizeCellValue(request.body?.fixRequired);
    const impactedAreas = normalizeCellValue(request.body?.impactedAreas);
    const duplicateJustification = normalizeCellValue(
      request.body?.duplicateJustification,
    );

    if (!errorCode || !errorMessage || !releaseDetails || !fixRequired || !impactedAreas) {
      response.status(400).json({
        error: 'All expected failure fields are required.',
      });
      return;
    }

    const entries = await readExpectedFailures();
    const entryIndex = entries.findIndex(
      (entry) => entry.id === request.params.id,
    );

    if (entryIndex === -1) {
      response.status(404).json({ error: 'Expected failure not found.' });
      return;
    }

    const existingEntry = entries[entryIndex];

    if (!canManageOwnedRecord(request.user, existingEntry.createdByUserId)) {
      response.status(403).json({ error: 'Only the creator or admin can update this record.' });
      return;
    }

    const isDuplicateEntry = entries.some(
      (entry, index) =>
        index !== entryIndex &&
        normalizeCellValue(entry.errorCode).toLowerCase() ===
          errorCode.toLowerCase() &&
        normalizeCellValue(entry.errorMessage).toLowerCase() ===
          errorMessage.toLowerCase() &&
        normalizeCellValue(entry.releaseDetails).toLowerCase() ===
          releaseDetails.toLowerCase(),
    );

    if (isDuplicateEntry && !duplicateJustification) {
      response.status(400).json({
        error: 'Duplicate Justification is required for duplicate records.',
      });
      return;
    }

    entries[entryIndex] = {
      ...existingEntry,
      errorCode,
      errorMessage,
      releaseDetails,
      fixRequired,
      impactedAreas,
      duplicateJustification,
      clarificationMessage: '',
    };

    await writeExpectedFailures(entries);
    response.json(entries);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/expected-failures/:id', async (request, response, next) => {
  try {
    const entries = await readExpectedFailures();
    const entry = entries.find((item) => item.id === request.params.id);

    if (!entry) {
      response.status(404).json({ error: 'Expected failure not found.' });
      return;
    }

    if (!canManageOwnedRecord(request.user, entry.createdByUserId)) {
      response.status(403).json({ error: 'Only the creator or admin can delete this record.' });
      return;
    }

    const nextEntries = entries.filter(
      (item) => item.id !== request.params.id,
    );

    await writeExpectedFailures(nextEntries);
    response.json(nextEntries);
  } catch (error) {
    next(error);
  }
});

app.patch('/api/datasets/:datasetId/failures/:failureId/fix', async (request, response, next) => {
  try {
    const datasets = await readDatasets();
    const datasetIndex = datasets.findIndex(
      (entry) => entry.id === request.params.datasetId,
    );

    if (datasetIndex === -1) {
      response.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const dataset = datasets[datasetIndex];

    if (!canManageOwnedRecord(request.user, dataset.createdByUserId)) {
      response.status(403).json({ error: 'You do not have access to update this dataset.' });
      return;
    }

    const failureIndex = dataset.failures.findIndex(
      (failure) => failure.id === request.params.failureId,
    );

    if (failureIndex === -1) {
      response.status(404).json({ error: 'Failure not found.' });
      return;
    }

    dataset.failures[failureIndex] = {
      ...dataset.failures[failureIndex],
      fixProvided: normalizeCellValue(request.body?.fixProvided),
    };
    datasets[datasetIndex] = dataset;

    await writeDatasets(datasets);
    response.json(dataset);
  } catch (error) {
    next(error);
  }
});

const frontendDistPath = path.join(__dirname, '..', 'dist');

app.use(express.static(frontendDistPath));

app.use((request, response, next) => {
  if (request.path.startsWith('/api')) {
    next();
    return;
  }

  response.sendFile(path.join(frontendDistPath, 'index.html'));
});

app.use((error, _request, response, _next) => {
  console.error(error);
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  response.status(500).json({ error: message });
});

Promise.all([ensureDataStore(), ensureDefaultAdminUser()])
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`Backend listening on http://localhost:${port}`);
      console.log(`Default admin login: ${DEFAULT_ADMIN_USERNAME} / ${DEFAULT_ADMIN_PASSWORD}`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize data store.', error);
    process.exit(1);
  });






