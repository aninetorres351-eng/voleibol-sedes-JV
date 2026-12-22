import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, createStaffAuthAccount, db } from './firebase/config';
import type {
  ActiveTab,
  BranchFilter,
  BranchId,
  ClubStoreData,
  EvidenceDraft,
  ExpenseRow,
  Modality,
  MonthIndex,
  MovementRecord,
  MovementType,
  PaymentMethod,
  StaffMemberLink,
  StaffUserRecord,
  StudentPaymentRow,
} from './types/club';
import {
  DEFAULT_LOGO_PATH,
  DEFAULT_MODALITY,
  DEFAULT_YEAR,
  generateId,
  loadLocalLogo,
  saveLocalLogo,
} from './data/storage';
import {
  buildModalitiesTree,
  cleanupLegacyDec2026TestDocs,
  clearAllUserDocs,
  createEvidenceDoc,
  createExpenseDoc,
  createMovementDoc,
  createStaffUserDoc,
  createStudentDoc,
  createStudentsBatch,
  deleteExpenseDoc,
  deleteMovementDoc,
  deleteStaffUserDoc,
  deleteStudentDoc,
  deleteStudentPhotoDoc,
  ensureUserProfile,
  getStaffMembership,
  getUserProfileReadOnly,
  resolveStaffMembershipForUser,
  restoreBackupToFirestore,
  saveGlobalClubLogo,
  saveStudentPhotoDoc,
  subscribeGlobalClubConfig,
  subscribeUserCollections,
  updateExpenseDoc,
  updateMovementDoc,
  updateStaffUserDoc,
  updateStudentDoc,
  updateUserProfilePreferences,
  type FirestoreExpenseDoc,
  type FirestoreStudentDoc,
} from './data/firestoreService';
import {
  DEFAULT_BRANCH,
  getBranchFilterLabel,
  getBranchLabel,
  getBranchLogo,
  sanitizeBranchFilter,
  sanitizeBranchId,
} from './utils/branches';
import {
  ADMIN_EMAIL,
  isPrimaryAdminUser,
  STAFF_EMAIL_DOMAIN,
} from './utils/authHelpers';
import { createEmptyMonthLedger } from './utils/calculations';
import {
  clampYearToCurrent,
  formatDateLabel,
  formatExactTimeLabel,
  formatIsoDateString,
  formatSoles,
  getCurrentMonthIndex,
  getCurrentYear,
  getTodayDateString,
  MONTH_NAMES,
  parseIsoDateString,
  roundCurrency,
} from './utils/calendar';
import { ClubHeader, type CloudSyncStatus } from './components/ClubHeader';
import { MonthlyView } from './components/MonthlyView';
import { AnnualSummaryView } from './components/AnnualSummaryView';
import { MovementHistoryView } from './components/MovementHistoryView';
import { LoginScreen } from './components/LoginScreen';
import { EvidencePreviewModal } from './components/EvidenceComponents';
import {
  SwitchOperatorModal,
  UsersManagementModal,
  type ActiveOperatorInfo,
} from './components/UserPermissionsModal';
import { DailyClosingModal } from './components/DailyClosingModal';
import { exportClubYearToExcel } from './utils/excelExport';
import { applyGlobalPwaBranding } from './utils/pwaBranding';
import type { StudentDirectoryEntry } from './utils/studentDirectory';
import {
  clearStudentPhotoCache,
  computeStudentPhotoKey,
  setCachedStudentPhoto,
} from './utils/studentPhoto';

const ACTIVE_STAFF_SESSION_KEY = 'club_voleibol_active_staff_id';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspaceOwnerId, setWorkspaceOwnerId] = useState<string | null>(null);
  const [staffMembership, setStaffMembership] = useState<StaffMemberLink | null>(null);
  const [membershipSource, setMembershipSource] = useState<'member' | 'email' | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYear());
  const [selectedModality, setSelectedModality] =
    useState<Modality>(DEFAULT_MODALITY);
  const [selectedBranch, setSelectedBranch] =
    useState<BranchFilter>(DEFAULT_BRANCH);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(() => loadLocalLogo());

  // Always start on the current month of the system clock
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => getCurrentMonthIndex());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() =>
    getTodayDateString()
  );
  const [focusedDay, setFocusedDay] = useState<number | null>(() =>
    new Date().getDate()
  );

  const [studentDocs, setStudentDocs] = useState<FirestoreStudentDoc[]>([]);
  const [expenseDocs, setExpenseDocs] = useState<FirestoreExpenseDoc[]>([]);
  const [movementDocs, setMovementDocs] = useState<MovementRecord[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUserRecord[]>([]);
  const [staffUsersLoaded, setStaffUsersLoaded] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('saved');

  const [activeStaffId, setActiveStaffId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(ACTIVE_STAFF_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [switchOperatorModalOpen, setSwitchOperatorModalOpen] = useState(false);
  const [dailyClosingOpen, setDailyClosingOpen] = useState(false);
  const [previewEvidenceMovement, setPreviewEvidenceMovement] =
    useState<MovementRecord | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [jumpToTodaySignal, setJumpToTodaySignal] = useState(0);

  const pendingWritesRef = useRef(0);
  const dec2026CleanupRunningRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfileReady(false);
        setWorkspaceOwnerId(null);
        setStaffMembership(null);
        setMembershipSource(null);
        setStudentDocs([]);
        setExpenseDocs([]);
        setMovementDocs([]);
        setStaffUsers([]);
        setStaffUsersLoaded(false);
        setActiveStaffId(null);
        setUsersModalOpen(false);
        setSwitchOperatorModalOpen(false);
        setPreviewEvidenceMovement(null);
        clearStudentPhotoCache();
        try {
          window.sessionStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
        } catch {
          // ignore
        }
      }
    });
    return unsub;
  }, []);

  // Global club insignia subscription from Firestore (configuracion/general) for ALL users & devices
  useEffect(() => {
    const unsub = subscribeGlobalClubConfig((cloudLogo) => {
      setLogoDataUrl(cloudLogo);
      saveLocalLogo(cloudLogo);
    });
    return unsub;
  }, []);

  // Sync dynamic favicon, apple-touch-icon, and PWA manifest icons with the official club logo
  useEffect(() => {
    void applyGlobalPwaBranding(DEFAULT_LOGO_PATH);
  }, []);

  const isPrimaryGoogleSession = useMemo(
    () => isPrimaryAdminUser(user),
    [user]
  );

  // Resolve workspace owner & load preferences (Google Admin vs Branch Staff)
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setProfileReady(false);

    if (isPrimaryAdminUser(user)) {
      setStaffMembership(null);
      setMembershipSource(null);
      setWorkspaceOwnerId(user.uid);
      setAuthError(null);

      ensureUserProfile(user.uid)
        .then((prefs) => {
          if (cancelled) return;
          const nowYear = getCurrentYear();
          const nowMonth = getCurrentMonthIndex();
          const nowDay = new Date().getDate();
          setSelectedYear(nowYear);
          setSelectedModality(prefs.selectedModality || DEFAULT_MODALITY);
          setSelectedBranch(sanitizeBranchFilter(prefs.selectedBranch));
          setActiveTab(nowMonth);
          setSelectedDateStr(formatIsoDateString(nowYear, nowMonth, nowDay));
          setFocusedDay(nowDay);
          setProfileReady(true);
        })
        .catch(() => {
          if (!cancelled) {
            setCloudStatus('error');
          }
        });
    } else {
      const isGoogleSignIn = user.providerData.some((p) => p.providerId === 'google.com');
      setActiveStaffId(null);
      try {
        window.sessionStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
      } catch {
        // ignore
      }

      Promise.all([getStaffMembership(user.uid), resolveStaffMembershipForUser(user)])
        .then(async ([byUid, resolved]) => {
          if (cancelled) return;
          if (!resolved || !resolved.active || !resolved.ownerId) {
            setAuthError(
              isGoogleSignIn
                ? `Esta cuenta de Google no está autorizada como Administrador. Usa la cuenta principal (${ADMIN_EMAIL}) o solicita que registren tu correo con el rol "Administrador (Todas las Sedes)".`
                : 'Tu cuenta de usuario no está activa o fue eliminada por el Administrador.'
            );
            await signOut(auth);
            return;
          }

          if (isGoogleSignIn && resolved.role !== 'ADMINISTRADOR') {
            setAuthError(
              'El botón de Google es exclusivo para Administradores. Como encargado de sede, ingresa con tu usuario y contraseña.'
            );
            await signOut(auth);
            return;
          }

          setAuthError(null);
          setStaffMembership(resolved);
          setMembershipSource(byUid ? 'member' : 'email');
          setWorkspaceOwnerId(resolved.ownerId);

          const prefs = await getUserProfileReadOnly(resolved.ownerId);
          if (cancelled) return;
          const nowYear = getCurrentYear();
          const nowMonth = getCurrentMonthIndex();
          const nowDay = new Date().getDate();
          setSelectedYear(nowYear);
          setSelectedModality(prefs.selectedModality || DEFAULT_MODALITY);
          setSelectedBranch(
            resolved.role === 'ADMINISTRADOR'
              ? sanitizeBranchFilter(prefs.selectedBranch)
              : sanitizeBranchId(resolved.assignedBranch)
          );
          setActiveTab(nowMonth);
          setSelectedDateStr(formatIsoDateString(nowYear, nowMonth, nowDay));
          setFocusedDay(nowDay);
          setProfileReady(true);
        })
        .catch(() => {
          if (!cancelled) {
            setAuthError(
              'No se pudo validar tu cuenta ni sede asignada. Intenta nuevamente.'
            );
            void signOut(auth);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time revocation/role watch for logged-in staff & secondary administrators
  useEffect(() => {
    if (!authReady || !user || isPrimaryGoogleSession || !profileReady || !membershipSource) {
      return;
    }
    const isGoogleSignIn = user.providerData.some((p) => p.providerId === 'google.com');
    const normalizedEmail = (user.email ?? '').trim().toLowerCase();
    const watchRef =
      membershipSource === 'email' && normalizedEmail
        ? doc(db, 'staffEmails', normalizedEmail)
        : doc(db, 'staffMembers', user.uid);

    const unsub = onSnapshot(
      watchRef,
      (snap) => {
        if (!snap.exists()) {
          setAuthError('Tu cuenta fue eliminada por el Administrador.');
          void signOut(auth);
          return;
        }
        const data = snap.data();
        if (!data.active) {
          setAuthError('Tu cuenta fue suspendida por el Administrador.');
          void signOut(auth);
          return;
        }
        const nextRole =
          data.role === 'ADMINISTRADOR' ||
          data.role === 'EDITOR' ||
          data.role === 'SOLO_VISTA'
            ? data.role
            : 'SOLO_VISTA';
        if (isGoogleSignIn && nextRole !== 'ADMINISTRADOR') {
          setAuthError(
            'Tu rol fue cambiado a encargado de sede. Inicia sesión con tu usuario y contraseña.'
          );
          void signOut(auth);
          return;
        }
        const nextBranch =
          nextRole === 'ADMINISTRADOR' ? undefined : sanitizeBranchId(data.assignedBranch);
        setStaffMembership((prev) => ({
          authUid: String(data.authUid ?? prev?.authUid ?? user.uid),
          ownerId: String(data.ownerId ?? prev?.ownerId ?? ''),
          staffId: String(data.staffId ?? prev?.staffId ?? user.uid),
          fullName: String(data.fullName ?? prev?.fullName ?? ''),
          usernameOrEmail: String(
            data.usernameOrEmail ?? data.email ?? prev?.usernameOrEmail ?? ''
          ),
          loginAlias:
            typeof data.loginAlias === 'string' ? data.loginAlias : prev?.loginAlias,
          role: nextRole,
          assignedBranch: nextBranch,
          active: true,
        }));
        if (nextBranch) {
          setSelectedBranch(nextBranch);
        }
      },
      () => {
        // Ignore transient permission errors during sign-out
      }
    );
    return unsub;
  }, [authReady, user, isPrimaryGoogleSession, profileReady, membershipSource]);

  const isWorkspaceAdminAccount = Boolean(
    isPrimaryGoogleSession ||
      (staffMembership && staffMembership.active && staffMembership.role === 'ADMINISTRADOR')
  );

  // Clear invalid/inactive activeStaffId (Admin preview mode) once staff list finishes loading
  useEffect(() => {
    if (!isWorkspaceAdminAccount || !staffUsersLoaded || !activeStaffId) return;
    const found = staffUsers.find((s) => s.id === activeStaffId && s.active);
    if (!found) {
      setActiveStaffId(null);
      try {
        window.sessionStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
      } catch {
        // ignore
      }
    }
  }, [isWorkspaceAdminAccount, staffUsersLoaded, activeStaffId, staffUsers]);

  const activeOperator: ActiveOperatorInfo = useMemo(() => {
    if (!isWorkspaceAdminAccount && staffMembership) {
      return {
        id: staffMembership.authUid || staffMembership.staffId,
        fullName: staffMembership.fullName,
        usernameOrEmail: staffMembership.loginAlias || staffMembership.usernameOrEmail,
        role: staffMembership.role,
        assignedBranch: sanitizeBranchId(staffMembership.assignedBranch),
        isPrimaryOwner: false,
      };
    }

    if (isWorkspaceAdminAccount && activeStaffId) {
      const found = staffUsers.find((s) => s.id === activeStaffId && s.active);
      if (found) {
        return {
          id: found.id,
          fullName: found.fullName,
          usernameOrEmail: found.loginAlias || found.usernameOrEmail,
          role: found.role,
          assignedBranch:
            found.role === 'ADMINISTRADOR'
              ? undefined
              : sanitizeBranchId(found.assignedBranch),
          isPrimaryOwner: false,
        };
      }
    }

    if (!isPrimaryGoogleSession && staffMembership) {
      return {
        id: staffMembership.authUid || staffMembership.staffId,
        fullName: staffMembership.fullName,
        usernameOrEmail: staffMembership.loginAlias || staffMembership.usernameOrEmail,
        role: 'ADMINISTRADOR',
        isPrimaryOwner: false,
      };
    }

    return {
      id: user?.uid ?? 'admin',
      fullName: user?.displayName || user?.email || 'Administrador Principal',
      usernameOrEmail: user?.email || '',
      role: 'ADMINISTRADOR',
      isPrimaryOwner: true,
    };
  }, [isWorkspaceAdminAccount, isPrimaryGoogleSession, staffMembership, activeStaffId, staffUsers, user]);

  const pendingStaffResolve = Boolean(
    (isWorkspaceAdminAccount && activeStaffId && !staffUsersLoaded) ||
      (!isPrimaryGoogleSession && !staffMembership)
  );

  const isAdmin =
    isWorkspaceAdminAccount &&
    !pendingStaffResolve &&
    activeOperator.role === 'ADMINISTRADOR';
  const canEdit = !pendingStaffResolve && activeOperator.role !== 'SOLO_VISTA';
  const lockedBranch: BranchId | null = useMemo(() => {
    if (pendingStaffResolve) return null;
    if (isWorkspaceAdminAccount && activeOperator.role === 'ADMINISTRADOR') {
      return null;
    }
    return sanitizeBranchId(activeOperator.assignedBranch);
  }, [
    pendingStaffResolve,
    isWorkspaceAdminAccount,
    activeOperator.role,
    activeOperator.assignedBranch,
  ]);

  const effectiveBranchFilter: BranchFilter = lockedBranch ?? selectedBranch;

  // Real-time Firestore subscriptions (strictly gated on branch lock for non-admin users)
  useEffect(() => {
    if (
      !authReady ||
      !profileReady ||
      !user ||
      !workspaceOwnerId ||
      pendingStaffResolve ||
      (!isWorkspaceAdminAccount && !lockedBranch)
    ) {
      return;
    }

    const unsubscribe = subscribeUserCollections(
      workspaceOwnerId,
      lockedBranch,
      (students) => {
        setStudentDocs(students);
      },
      (expenses) => {
        setExpenseDocs(expenses);
      },
      (movements) => {
        setMovementDocs(movements);
      },
      isWorkspaceAdminAccount
        ? (staff) => {
            setStaffUsers(staff);
            setStaffUsersLoaded(true);
          }
        : undefined
    );

    return unsubscribe;
  }, [
    authReady,
    profileReady,
    user,
    workspaceOwnerId,
    lockedBranch,
    pendingStaffResolve,
    isWorkspaceAdminAccount,
  ]);

  // Automatic cleanup of legacy December 2026 test entries in Sede San Miguel when Admin opens the app
  useEffect(() => {
    if (
      !isWorkspaceAdminAccount ||
      !profileReady ||
      !workspaceOwnerId ||
      lockedBranch !== null ||
      dec2026CleanupRunningRef.current
    ) {
      return;
    }

    const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
    const hasLegacyStudents = studentDocs.some(
      (s) =>
        s.year === 2026 &&
        s.monthIndex === 11 &&
        s.branch === 'SAN_MIGUEL' &&
        (norm(s.fullName) === 'luis mi torres' || norm(s.fullName) === 'manuel')
    );
    const hasLegacyExpenses = expenseDocs.some(
      (e) =>
        e.year === 2026 &&
        e.monthIndex === 11 &&
        e.branch === 'SAN_MIGUEL' &&
        norm(e.concept) === 'pago profesor'
    );
    const hasLegacyMovements = movementDocs.some(
      (m) =>
        m.year === 2026 &&
        m.monthIndex === 11 &&
        m.branch === 'SAN_MIGUEL' &&
        (norm(m.subject) === 'luis mi torres' ||
          norm(m.subject) === 'manuel' ||
          norm(m.subject) === 'pago profesor')
    );

    if (!hasLegacyStudents && !hasLegacyExpenses && !hasLegacyMovements) {
      return;
    }

    dec2026CleanupRunningRef.current = true;
    void cleanupLegacyDec2026TestDocs(
      workspaceOwnerId,
      studentDocs,
      expenseDocs,
      movementDocs
    )
      .then((deletedCount) => {
        if (deletedCount > 0) {
          showToast('Registros de prueba de diciembre 2026 eliminados.');
        }
      })
      .finally(() => {
        dec2026CleanupRunningRef.current = false;
      });
  }, [
    isWorkspaceAdminAccount,
    profileReady,
    workspaceOwnerId,
    lockedBranch,
    studentDocs,
    expenseDocs,
    movementDocs,
    showToast,
  ]);

  const selectStaffOperator = useCallback(
    (staff: StaffUserRecord) => {
      if (!isWorkspaceAdminAccount) return;
      setStudentDocs([]);
      setExpenseDocs([]);
      setMovementDocs([]);
      setPreviewEvidenceMovement(null);
      setActiveStaffId(staff.id);
      if (staff.role !== 'ADMINISTRADOR') {
        setSelectedBranch(sanitizeBranchId(staff.assignedBranch));
      }
      try {
        window.sessionStorage.setItem(ACTIVE_STAFF_SESSION_KEY, staff.id);
      } catch {
        // ignore
      }
      const branchDesc =
        staff.role === 'ADMINISTRADOR'
          ? 'Todas las sedes'
          : getBranchLabel(staff.assignedBranch);
      showToast(`Vista previa activa: ${staff.fullName} (${branchDesc})`);
    },
    [isWorkspaceAdminAccount, showToast]
  );

  const restorePrimaryAdmin = useCallback(() => {
    if (!isWorkspaceAdminAccount) return;
    setPreviewEvidenceMovement(null);
    setActiveStaffId(null);
    try {
      window.sessionStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
    } catch {
      // ignore
    }
    showToast('Vista restaurada a Administrador');
  }, [isWorkspaceAdminAccount, showToast]);

  const runCloudWrite = useCallback(async (task: () => Promise<void>) => {
    pendingWritesRef.current += 1;
    setCloudStatus('saving');
    try {
      await task();
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      if (pendingWritesRef.current === 0) {
        setCloudStatus('saved');
      }
    } catch (err) {
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      setCloudStatus('error');
      throw err;
    }
  }, []);

  const modalities = useMemo(
    () =>
      buildModalitiesTree(
        studentDocs,
        expenseDocs,
        selectedYear,
        effectiveBranchFilter
      ),
    [studentDocs, expenseDocs, selectedYear, effectiveBranchFilter]
  );

  const activeYearsData = modalities[selectedModality];
  const activeYearData = activeYearsData[selectedYear];

  const branchYearDataMap = useMemo(() => {
    if (effectiveBranchFilter !== 'ALL') return undefined;
    return {
      SAN_MIGUEL: buildModalitiesTree(
        studentDocs,
        expenseDocs,
        selectedYear,
        'SAN_MIGUEL'
      )[selectedModality][selectedYear],
      REBAZA_ACOSTA: buildModalitiesTree(
        studentDocs,
        expenseDocs,
        selectedYear,
        'REBAZA_ACOSTA'
      )[selectedModality][selectedYear],
      HUAYCAN: buildModalitiesTree(
        studentDocs,
        expenseDocs,
        selectedYear,
        'HUAYCAN'
      )[selectedModality][selectedYear],
    };
  }, [effectiveBranchFilter, studentDocs, expenseDocs, selectedYear, selectedModality]);

  const handleYearChange = (newYear: number) => {
    const safeYear = clampYearToCurrent(newYear);
    setSelectedYear(safeYear);
    const targetMonth: MonthIndex =
      typeof activeTab === 'number' ? activeTab : getCurrentMonthIndex();
    const targetDay =
      safeYear === getCurrentYear() && targetMonth === getCurrentMonthIndex()
        ? new Date().getDate()
        : 1;
    setSelectedDateStr(formatIsoDateString(safeYear, targetMonth, targetDay));
    setFocusedDay(targetDay);
    if (typeof activeTab !== 'number') {
      setActiveTab(targetMonth);
    }
    if (workspaceOwnerId && isAdmin) {
      void runCloudWrite(() =>
        updateUserProfilePreferences(workspaceOwnerId, { selectedYear: safeYear })
      );
    }
  };

  const handleSelectManualDate = useCallback((dateStr: string) => {
    const parsed = parseIsoDateString(dateStr);
    setSelectedYear(parsed.year);
    setActiveTab(parsed.monthIndex);
    setSelectedDateStr(
      formatIsoDateString(parsed.year, parsed.monthIndex, parsed.day)
    );
    setFocusedDay(parsed.day);
    setJumpToTodaySignal((c) => c + 1);
  }, []);

  const handleModalityChange = (newModality: Modality) => {
    setSelectedModality(newModality);
    if (workspaceOwnerId && isAdmin) {
      void runCloudWrite(() =>
        updateUserProfilePreferences(workspaceOwnerId, { selectedModality: newModality })
      );
    }
  };

  const handleBranchChange = (newBranch: BranchFilter) => {
    if (!isAdmin || !workspaceOwnerId) return;
    const safe = sanitizeBranchFilter(newBranch);
    setSelectedBranch(safe);
    void runCloudWrite(() =>
      updateUserProfilePreferences(workspaceOwnerId, { selectedBranch: safe })
    );
  };

  const handleLogoChange = (dataUrl: string | null) => {
    if (!isAdmin) return;
    setLogoDataUrl(dataUrl);
    saveLocalLogo(dataUrl);
    void runCloudWrite(() => saveGlobalClubLogo(dataUrl))
      .then(() => {
        showToast(
          dataUrl
            ? 'Insignia global del club guardada en la nube ✓'
            : 'Insignia predeterminada restaurada para todos los dispositivos'
        );
      })
      .catch(() => {
        showToast('No se pudo guardar la insignia en la nube');
      });
  };

  const recordMovement = useCallback(
    (params: {
      branch: BranchId;
      type: MovementType;
      modality: Modality;
      year: number;
      monthIndex: MonthIndex;
      day: number;
      subject: string;
      amount: number;
      receiptNumber?: string;
      studentId?: string;
      paymentMethod?: PaymentMethod;
      evidence?: EvidenceDraft;
    }) => {
      if (!workspaceOwnerId) return;
      const cleanAmount = roundCurrency(params.amount);
      if (cleanAmount <= 0) return;

      const safeBranch = lockedBranch ?? sanitizeBranchId(params.branch);
      const now = new Date();
      const movementId = generateId('mov');

      let evidenceId = '';
      let evidenceName = '';
      let evidenceMimeType = '';

      if (params.evidence) {
        evidenceId = generateId('ev');
        evidenceName = params.evidence.fileName;
        evidenceMimeType = params.evidence.mimeType;
        const ev = params.evidence;
        void runCloudWrite(() =>
          createEvidenceDoc(workspaceOwnerId, {
            id: evidenceId,
            branch: safeBranch,
            movementId,
            fileName: ev.fileName,
            mimeType: ev.mimeType,
            sizeBytes: ev.sizeBytes,
            dataUrl: ev.dataUrl,
          })
        );
      }

      const movement: Omit<MovementRecord, 'ownerId'> = {
        id: movementId,
        branch: safeBranch,
        type: params.type,
        modality: params.modality,
        year: params.year,
        monthIndex: params.monthIndex,
        day: params.day,
        dateLabel: formatDateLabel(params.year, params.monthIndex, params.day),
        timeLabel: formatExactTimeLabel(now),
        recordedAtMs: now.getTime(),
        subject: params.subject.trim().slice(0, 200),
        amount: cleanAmount,
        receiptNumber: (params.receiptNumber ?? '').trim().slice(0, 40),
        studentId: (params.studentId ?? '').trim().slice(0, 128),
        paymentMethod: params.paymentMethod ?? 'Efectivo',
        recordedBy: activeOperator.fullName,
        ...(evidenceId
          ? {
              evidenceId,
              evidenceName,
              evidenceMimeType,
            }
          : {}),
      };
      void runCloudWrite(() => createMovementDoc(workspaceOwnerId, movement));
    },
    [activeOperator.fullName, lockedBranch, runCloudWrite, workspaceOwnerId]
  );

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      await exportClubYearToExcel(
        selectedYear,
        activeYearData,
        selectedModality,
        movementDocs,
        effectiveBranchFilter
      );
      showToast(
        `Excel ${selectedModality} (${getBranchFilterLabel(
          effectiveBranchFilter
        )}) ${selectedYear} descargado`
      );
    } catch {
      showToast('No se pudo generar el archivo Excel');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportJsonBackup = () => {
    if (!isAdmin) return;
    const backupPayload: ClubStoreData = {
      clubName: 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
      logoDataUrl,
      selectedYear,
      selectedModality,
      selectedBranch: effectiveBranchFilter,
      modalities,
      movements: movementDocs,
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Respaldo_Club_Voleibol_${selectedYear}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Copia de seguridad (.json) descargada');
  };

  const handleImportJsonBackup = (file: File) => {
    if (!workspaceOwnerId || !isAdmin) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<ClubStoreData>;
        if (!parsed || typeof parsed !== 'object' || (!parsed.modalities && !('years' in parsed))) {
          showToast('El archivo seleccionado no es válido');
          return;
        }
        if (parsed.logoDataUrl !== undefined) {
          setLogoDataUrl(parsed.logoDataUrl ?? null);
          saveLocalLogo(parsed.logoDataUrl ?? null);
        }
        const fallbackBranch =
          effectiveBranchFilter === 'ALL' ? DEFAULT_BRANCH : effectiveBranchFilter;
        void runCloudWrite(async () => {
          await restoreBackupToFirestore(
            workspaceOwnerId,
            parsed,
            selectedModality,
            fallbackBranch
          );
          showToast('Copia de seguridad restaurada en la nube ✓');
        });
      } catch {
        showToast('Error al leer el archivo de respaldo');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmClearAll = async () => {
    if (!workspaceOwnerId || !isAdmin) return;
    setConfirmClearOpen(false);
    await runCloudWrite(() => clearAllUserDocs(workspaceOwnerId));
    showToast('Todos los registros han sido vaciados');
  };

  const handleJumpToToday = useCallback(() => {
    const now = new Date();
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth() as MonthIndex;
    const todayDay = now.getDate();

    if (todayYear !== selectedYear) {
      setSelectedYear(todayYear);
      if (workspaceOwnerId && isAdmin) {
        void runCloudWrite(() =>
          updateUserProfilePreferences(workspaceOwnerId, { selectedYear: todayYear })
        );
      }
    }
    setActiveTab(todayMonth);
    setSelectedDateStr(formatIsoDateString(todayYear, todayMonth, todayDay));
    setFocusedDay(todayDay);
    setJumpToTodaySignal((c) => c + 1);
  }, [isAdmin, runCloudWrite, selectedYear, workspaceOwnerId]);

  const handleSaveQuickPayment = useCallback(
    ({
      targetBranch,
      targetYear,
      targetMonthIndex,
      day,
      studentId,
      studentName,
      dni,
      phone,
      categoryShift,
      guardianName,
      photoKey,
      pension,
      amount,
      receiptNumber,
      paymentMethod,
      evidence,
    }: {
      targetBranch: BranchId;
      targetYear: number;
      targetMonthIndex: MonthIndex;
      day: number;
      studentId?: string;
      studentName: string;
      dni?: string;
      phone?: string;
      categoryShift?: string;
      guardianName?: string;
      photoKey?: string;
      pension: number;
      amount: number;
      receiptNumber: string;
      paymentMethod: PaymentMethod;
      evidence?: EvidenceDraft;
    }) => {
      if (!workspaceOwnerId || !canEdit) return;

      const safeBranch = lockedBranch ?? sanitizeBranchId(targetBranch);
      const targetMonthStudents =
        modalities[selectedModality][targetYear]?.[targetMonthIndex]?.students ?? [];

      const normalizedName = studentName.trim().toLowerCase();
      const cleanDni = (dni ?? '').replace(/\D/g, '');
      const existing = targetMonthStudents.find(
        (s) =>
          sanitizeBranchId(s.branch) === safeBranch &&
          ((studentId && s.id === studentId) ||
            (cleanDni.length === 8 && (s.dni ?? '') === cleanDni) ||
            s.fullName.trim().toLowerCase() === normalizedName)
      );

      let linkedStudentId = existing?.id ?? '';

      if (existing) {
        const prevAmount = existing.dailyPayments[day] || 0;
        const nextAmount = roundCurrency(prevAmount + amount);
        const nextDaily = {
          ...existing.dailyPayments,
          [day]: nextAmount,
        };
        void runCloudWrite(() =>
          updateStudentDoc(workspaceOwnerId, existing.id, { dailyPayments: nextDaily })
        );
      } else {
        const newId = generateId('stu');
        linkedStudentId = newId;
        const newStudent: StudentPaymentRow = {
          id: newId,
          branch: safeBranch,
          boleta: '',
          fullName: studentName,
          dni: cleanDni.length === 8 ? cleanDni : '',
          phone: (phone ?? '').replace(/\D/g, '').slice(0, 9),
          categoryShift: (categoryShift ?? '').trim().slice(0, 80),
          guardianName: (guardianName ?? '').trim().slice(0, 120),
          photoKey: (photoKey ?? '').trim().slice(0, 128),
          pension,
          dailyPayments: { [day]: roundCurrency(amount) },
        };
        const maxOrder = targetMonthStudents.reduce(
          (acc, s) => Math.max(acc, s.order ?? 0),
          targetMonthStudents.length
        );
        void runCloudWrite(() =>
          createStudentDoc(
            workspaceOwnerId,
            safeBranch,
            selectedModality,
            targetYear,
            targetMonthIndex,
            newStudent,
            maxOrder + 1
          )
        );
      }

      if (selectedYear !== targetYear) {
        setSelectedYear(targetYear);
        if (isAdmin && targetYear <= getCurrentYear()) {
          void runCloudWrite(() =>
            updateUserProfilePreferences(workspaceOwnerId, { selectedYear: targetYear })
          );
        }
      }
      if (activeTab !== targetMonthIndex) {
        setActiveTab(targetMonthIndex);
      }
      setSelectedDateStr(formatIsoDateString(targetYear, targetMonthIndex, day));
      setFocusedDay(day);
      setJumpToTodaySignal((c) => c + 1);

      recordMovement({
        branch: safeBranch,
        type: 'INGRESO',
        modality: selectedModality,
        year: targetYear,
        monthIndex: targetMonthIndex,
        day,
        subject: studentName,
        amount,
        receiptNumber,
        studentId: linkedStudentId,
        paymentMethod,
        evidence,
      });

      const receiptPart = receiptNumber ? ` · Boleta ${receiptNumber}` : '';
      const evPart = evidence ? ' · Con evidencia adjunta' : '';
      showToast(
        `Pago (${paymentMethod}) de ${formatSoles(amount)} registrado a ${studentName}${receiptPart}${evPart}`
      );
    },
    [
      activeTab,
      canEdit,
      isAdmin,
      lockedBranch,
      modalities,
      recordMovement,
      runCloudWrite,
      selectedModality,
      selectedYear,
      showToast,
      workspaceOwnerId,
    ]
  );

  const handleSaveStudentPhoto = useCallback(
    async ({
      targetBranch,
      dni,
      docIds,
      currentPhotoKey,
      dataUrl,
      sizeBytes,
    }: {
      targetBranch: BranchId;
      dni: string;
      docIds: string[];
      currentPhotoKey: string;
      dataUrl: string;
      sizeBytes: number;
    }): Promise<string | null> => {
      if (!workspaceOwnerId || !canEdit) return null;
      const safeBranch = lockedBranch ?? sanitizeBranchId(targetBranch);
      const uniqueIds = Array.from(new Set(docIds.filter(Boolean)));
      const primaryDocId = uniqueIds[0] || generateId('stu');
      const nextPhotoKey =
        currentPhotoKey.trim() || computeStudentPhotoKey(dni, primaryDocId);

      // Update in-memory cache immediately so cards and previews show the photo without delay
      setCachedStudentPhoto(nextPhotoKey, dataUrl);

      await runCloudWrite(async () => {
        await saveStudentPhotoDoc(
          workspaceOwnerId,
          safeBranch,
          nextPhotoKey,
          dataUrl,
          sizeBytes
        );
        const editableIds = uniqueIds.filter((id) => {
          const found = studentDocs.find((d) => d.id === id);
          if (!found) return false;
          if (lockedBranch && sanitizeBranchId(found.branch) !== lockedBranch) {
            return false;
          }
          return (found.photoKey ?? '') !== nextPhotoKey;
        });
        await Promise.all(
          editableIds.map((id) =>
            updateStudentDoc(workspaceOwnerId, id, { photoKey: nextPhotoKey })
          )
        );
      });
      showToast('Foto del alumno guardada en la nube ✓');
      return nextPhotoKey;
    },
    [canEdit, lockedBranch, runCloudWrite, showToast, studentDocs, workspaceOwnerId]
  );

  const handleDeleteStudentPhoto = useCallback(
    async ({
      docIds,
      currentPhotoKey,
    }: {
      docIds: string[];
      currentPhotoKey: string;
    }): Promise<void> => {
      if (!workspaceOwnerId || !canEdit) return;
      const cleanKey = currentPhotoKey.trim();
      if (cleanKey) {
        setCachedStudentPhoto(cleanKey, null);
      }
      const uniqueIds = Array.from(new Set(docIds.filter(Boolean)));

      await runCloudWrite(async () => {
        if (cleanKey) {
          await deleteStudentPhotoDoc(workspaceOwnerId, cleanKey);
        }
        const editableIds = uniqueIds.filter((id) => {
          const found = studentDocs.find((d) => d.id === id);
          if (!found) return false;
          if (lockedBranch && sanitizeBranchId(found.branch) !== lockedBranch) {
            return false;
          }
          return Boolean(found.photoKey);
        });
        await Promise.all(
          editableIds.map((id) =>
            updateStudentDoc(workspaceOwnerId, id, { photoKey: '' })
          )
        );
      });
      showToast('Foto del alumno eliminada');
    },
    [canEdit, lockedBranch, runCloudWrite, showToast, studentDocs, workspaceOwnerId]
  );

  const monthIncomeMovements = useMemo(() => {
    if (typeof activeTab !== 'number') return [];
    return movementDocs.filter(
      (m) =>
        m.type === 'INGRESO' &&
        m.modality === selectedModality &&
        m.year === selectedYear &&
        m.monthIndex === activeTab &&
        (effectiveBranchFilter === 'ALL' ||
          sanitizeBranchId(m.branch) === effectiveBranchFilter)
    );
  }, [
    movementDocs,
    selectedModality,
    selectedYear,
    activeTab,
    effectiveBranchFilter,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">
          Conectando con la nube...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        logoDataUrl={logoDataUrl}
        externalError={authError}
        onClearExternalError={() => setAuthError(null)}
      />
    );
  }

  if (!profileReady || !workspaceOwnerId || pendingStaffResolve) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">
          Sincronizando datos de {selectedModality}...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col relative">
      {/* Subtle Centered Dynamic Branch Logo Watermark */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-[156px] bottom-0 z-[25] pointer-events-none flex items-center justify-center overflow-hidden p-8"
      >
        <img
          key={getBranchLogo(effectiveBranchFilter)}
          src={getBranchLogo(effectiveBranchFilter)}
          alt=""
          className="w-[300px] h-[300px] sm:w-[440px] sm:h-[440px] object-contain opacity-[0.06] mix-blend-multiply select-none transition-opacity duration-300"
        />
      </div>

      <ClubHeader
        selectedYear={selectedYear}
        onYearChange={handleYearChange}
        selectedDateStr={selectedDateStr}
        onSelectManualDate={handleSelectManualDate}
        onJumpToToday={handleJumpToToday}
        selectedModality={selectedModality}
        onModalityChange={handleModalityChange}
        selectedBranch={effectiveBranchFilter}
        onBranchChange={handleBranchChange}
        activeTab={activeTab}
        onTabChange={(nextTab) => {
          setActiveTab(nextTab);
          if (typeof nextTab === 'number') {
            const parsed = parseIsoDateString(selectedDateStr);
            const nextDay =
              selectedYear === getCurrentYear() && nextTab === getCurrentMonthIndex()
                ? new Date().getDate()
                : parsed.day;
            setSelectedDateStr(formatIsoDateString(selectedYear, nextTab, nextDay));
            setFocusedDay(nextDay);
          }
        }}
        logoDataUrl={logoDataUrl}
        onLogoChange={handleLogoChange}
        onExportExcel={handleExportExcel}
        isExporting={isExporting}
        onOpenDailyClosing={() => setDailyClosingOpen(true)}
        onExportJsonBackup={handleExportJsonBackup}
        onImportJsonBackup={handleImportJsonBackup}
        onClearAllData={() => {
          if (isAdmin) setConfirmClearOpen(true);
        }}
        cloudStatus={cloudStatus}
        userEmail={isPrimaryGoogleSession ? user.email : activeOperator.usernameOrEmail}
        activeOperator={activeOperator}
        canSwitchOperator={isWorkspaceAdminAccount}
        onOpenUsersManagement={() => {
          if (isAdmin) setUsersModalOpen(true);
        }}
        onOpenSwitchOperator={() => {
          if (isWorkspaceAdminAccount) setSwitchOperatorModalOpen(true);
        }}
        onSignOut={() => void signOut(auth)}
      />

      <main className="relative z-10 flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeTab === 'ANNUAL' ? (
          <AnnualSummaryView
            year={selectedYear}
            modality={selectedModality}
            selectedBranch={effectiveBranchFilter}
            yearData={activeYearData}
            branchYearDataMap={branchYearDataMap}
            onSelectMonth={(m) => setActiveTab(m)}
          />
        ) : activeTab === 'HISTORY' ? (
          <MovementHistoryView
            movements={movementDocs}
            selectedYear={selectedYear}
            selectedModality={selectedModality}
            selectedBranch={effectiveBranchFilter}
            userRole={activeOperator.role}
            onDeleteMovement={(movementId, evidenceId) => {
              if (!isAdmin) return;
              void runCloudWrite(() =>
                deleteMovementDoc(workspaceOwnerId, movementId, evidenceId)
              );
              showToast('Registro eliminado del historial');
            }}
            onViewEvidence={(mov) => setPreviewEvidenceMovement(mov)}
          />
        ) : (
          <MonthlyView
            workspaceOwnerId={workspaceOwnerId}
            year={selectedYear}
            modality={selectedModality}
            selectedBranch={effectiveBranchFilter}
            monthIndex={activeTab}
            ledger={activeYearData?.[activeTab] ?? createEmptyMonthLedger()}
            yearsData={activeYearsData}
            allStudentDocs={studentDocs}
            allMovements={movementDocs}
            monthIncomeMovements={monthIncomeMovements}
            userRole={activeOperator.role}
            onUpdateStudentField={(studentId, field, value) => {
              if (!canEdit) return;
              void runCloudWrite(() =>
                updateStudentDoc(workspaceOwnerId, studentId, {
                  [field]: value,
                })
              );
            }}
            onUpdateStudentContact={(
              studentId,
              dni,
              phone,
              categoryShift,
              guardianName
            ) => {
              if (!canEdit) return;
              void runCloudWrite(() =>
                updateStudentDoc(workspaceOwnerId, studentId, {
                  dni,
                  phone,
                  categoryShift,
                  guardianName,
                })
              );
              showToast('Datos del alumno actualizados ✓');
            }}
            onDeleteStudent={(studentId) => {
              if (!isAdmin) return;
              void runCloudWrite(() =>
                deleteStudentDoc(workspaceOwnerId, studentId)
              );
              showToast('Alumno eliminado del mes');
            }}
            onAddStudent={({
              targetBranch,
              boleta,
              fullName,
              dni,
              phone,
              categoryShift,
              guardianName,
              pension,
              initialYear,
              initialMonthIndex,
              initialDay,
              initialAmount,
              initialReceiptNumber,
              initialPaymentMethod,
              initialEvidence,
              photoDraft,
            }): StudentDirectoryEntry | null => {
              if (!canEdit) return null;
              const safeBranch = lockedBranch ?? sanitizeBranchId(targetBranch);
              const hasInit = Boolean(
                initialDay && initialAmount && initialAmount > 0
              );
              const targetYear =
                hasInit && initialYear !== undefined ? initialYear : selectedYear;
              const targetMonthIndex =
                hasInit && initialMonthIndex !== undefined
                  ? initialMonthIndex
                  : activeTab;

              const targetStudents =
                modalities[selectedModality][targetYear]?.[targetMonthIndex]
                  ?.students ?? [];
              const maxOrder = targetStudents.reduce(
                (acc, s) => Math.max(acc, s.order ?? 0),
                targetStudents.length
              );
              const cleanDni = dni.replace(/\D/g, '');
              const cleanPhone = phone.replace(/\D/g, '');
              const cleanCategory = categoryShift.trim().slice(0, 80);
              const cleanGuardian = guardianName.trim().slice(0, 120);
              const newId = generateId('stu');
              const photoKey = photoDraft
                ? computeStudentPhotoKey(cleanDni, newId)
                : '';
              const newStudent: StudentPaymentRow = {
                id: newId,
                branch: safeBranch,
                boleta,
                fullName,
                dni: cleanDni,
                phone: cleanPhone,
                categoryShift: cleanCategory,
                guardianName: cleanGuardian,
                photoKey,
                pension,
                dailyPayments:
                  hasInit && initialDay && initialAmount
                    ? { [initialDay]: initialAmount }
                    : {},
              };
              if (photoDraft && photoKey) {
                setCachedStudentPhoto(photoKey, photoDraft.dataUrl);
                void runCloudWrite(() =>
                  saveStudentPhotoDoc(
                    workspaceOwnerId,
                    safeBranch,
                    photoKey,
                    photoDraft.dataUrl,
                    photoDraft.sizeBytes
                  )
                );
              }
              void runCloudWrite(() =>
                createStudentDoc(
                  workspaceOwnerId,
                  safeBranch,
                  selectedModality,
                  targetYear,
                  targetMonthIndex,
                  newStudent,
                  maxOrder + 1
                )
              );
              if (hasInit && initialDay && initialAmount) {
                recordMovement({
                  branch: safeBranch,
                  type: 'INGRESO',
                  modality: selectedModality,
                  year: targetYear,
                  monthIndex: targetMonthIndex,
                  day: initialDay,
                  subject: fullName,
                  amount: initialAmount,
                  receiptNumber: initialReceiptNumber,
                  studentId: newStudent.id,
                  paymentMethod: initialPaymentMethod ?? 'Efectivo',
                  evidence: initialEvidence,
                });
              }
              if (selectedYear !== targetYear) {
                setSelectedYear(targetYear);
                if (isAdmin && targetYear <= getCurrentYear()) {
                  void runCloudWrite(() =>
                    updateUserProfilePreferences(workspaceOwnerId, {
                      selectedYear: targetYear,
                    })
                  );
                }
              }
              if (activeTab !== targetMonthIndex) {
                setActiveTab(targetMonthIndex);
              }
              if (hasInit && initialDay) {
                setSelectedDateStr(
                  formatIsoDateString(targetYear, targetMonthIndex, initialDay)
                );
                setFocusedDay(initialDay);
                setJumpToTodaySignal((c) => c + 1);
              }
              showToast(
                `${fullName} agregado a ${getBranchLabel(safeBranch)} · ${selectedModality} · ${MONTH_NAMES[targetMonthIndex]}`
              );
              const newFirestoreDoc: FirestoreStudentDoc = {
                id: newStudent.id,
                ownerId: workspaceOwnerId,
                branch: safeBranch,
                modality: selectedModality,
                year: targetYear,
                monthIndex: targetMonthIndex,
                scopeKey: `${selectedModality}_${targetYear}`,
                boleta,
                fullName,
                dni: cleanDni,
                phone: cleanPhone,
                categoryShift: cleanCategory,
                guardianName: cleanGuardian,
                photoKey,
                pension,
                dailyPayments: newStudent.dailyPayments,
                order: maxOrder + 1,
              };
              const entryKey =
                cleanDni.length === 8
                  ? `dni:${cleanDni}`
                  : `name:${safeBranch}:${fullName.trim().toLowerCase()}`;
              return {
                key: entryKey,
                latestDocId: newStudent.id,
                fullName: fullName.trim(),
                dni: cleanDni,
                phone: cleanPhone,
                categoryShift: cleanCategory,
                guardianName: cleanGuardian,
                photoKey,
                branch: safeBranch,
                modality: selectedModality,
                boleta,
                usualPension: roundCurrency(pension),
                latestYear: targetYear,
                latestMonthIndex: targetMonthIndex,
                records: [newFirestoreDoc],
                recordIds: new Set([newStudent.id]),
                lastPayment: null,
              };
            }}
            onSaveStudentPhoto={handleSaveStudentPhoto}
            onDeleteStudentPhoto={handleDeleteStudentPhoto}
            onImportStudents={(importedList, targetBranch) => {
              if (!canEdit) return;
              const safeBranch = lockedBranch ?? sanitizeBranchId(targetBranch);
              const currentStudents =
                activeYearData?.[activeTab]?.students ?? [];
              const startNum = currentStudents.length;
              const baseOrder = currentStudents.reduce(
                (acc, s) => Math.max(acc, s.order ?? 0),
                startNum
              );
              const items = importedList.map((item, i) => ({
                student: {
                  id: generateId('stu'),
                  branch: safeBranch,
                  boleta: '',
                  fullName: item.fullName,
                  dni: item.dni ?? '',
                  phone: item.phone ?? '',
                  categoryShift: item.categoryShift ?? '',
                  guardianName: item.guardianName ?? '',
                  photoKey: item.photoKey ?? '',
                  pension: item.pension,
                  dailyPayments: {},
                } as StudentPaymentRow,
                order: baseOrder + i + 1,
              }));
              void runCloudWrite(() =>
                createStudentsBatch(
                  workspaceOwnerId,
                  safeBranch,
                  selectedModality,
                  selectedYear,
                  activeTab,
                  items
                )
              );
              showToast(
                `${importedList.length} ${
                  importedList.length === 1 ? 'alumno importado' : 'alumnos importados'
                } a ${getBranchLabel(safeBranch)}`
              );
            }}
            onUpdateStudentInstallment={(
              studentId,
              movement,
              nextAmount,
              nextReceiptNumber,
              nextPaymentMethod
            ) => {
              if (!isAdmin) return;
              const currentStudents =
                activeYearData?.[activeTab]?.students ?? [];
              const target = currentStudents.find((s) => s.id === studentId);
              if (target) {
                const delta = roundCurrency(nextAmount - movement.amount);
                const prevDayTotal = target.dailyPayments[movement.day] || 0;
                const nextDayTotal = roundCurrency(Math.max(0, prevDayTotal + delta));
                const nextDaily = { ...target.dailyPayments };
                if (nextDayTotal <= 0) {
                  delete nextDaily[movement.day];
                } else {
                  nextDaily[movement.day] = nextDayTotal;
                }
                void runCloudWrite(() =>
                  updateStudentDoc(workspaceOwnerId, studentId, {
                    dailyPayments: nextDaily,
                  })
                );
              }
              void runCloudWrite(() =>
                updateMovementDoc(workspaceOwnerId, movement.id, {
                  amount: nextAmount,
                  receiptNumber: nextReceiptNumber,
                  paymentMethod: nextPaymentMethod,
                })
              );
              showToast('Abono, método y N° de Boleta actualizados ✓');
            }}
            onDeleteStudentInstallment={(studentId, movement) => {
              if (!isAdmin) return;
              const currentStudents =
                activeYearData?.[activeTab]?.students ?? [];
              const target = currentStudents.find((s) => s.id === studentId);
              if (target) {
                const prevDayTotal = target.dailyPayments[movement.day] || 0;
                const nextDayTotal = roundCurrency(
                  Math.max(0, prevDayTotal - movement.amount)
                );
                const nextDaily = { ...target.dailyPayments };
                if (nextDayTotal <= 0) {
                  delete nextDaily[movement.day];
                } else {
                  nextDaily[movement.day] = nextDayTotal;
                }
                void runCloudWrite(() =>
                  updateStudentDoc(workspaceOwnerId, studentId, {
                    dailyPayments: nextDaily,
                  })
                );
              }
              void runCloudWrite(() =>
                deleteMovementDoc(workspaceOwnerId, movement.id, movement.evidenceId)
              );
              showToast('Abono eliminado del estado de cuenta');
            }}
            onUpdateExpenseConcept={(expenseId, concept) => {
              if (!canEdit) return;
              void runCloudWrite(() =>
                updateExpenseDoc(workspaceOwnerId, expenseId, { concept })
              );
            }}
            onUpdateDailyExpense={(expenseId, day, amount) => {
              if (!canEdit) return;
              const currentExpenses =
                activeYearData?.[activeTab]?.expenses ?? [];
              const target = currentExpenses.find((e) => e.id === expenseId);
              if (!target) return;
              const prevAmount = target.dailyAmounts[day] || 0;
              const nextDaily = { ...target.dailyAmounts };
              if (amount <= 0) {
                delete nextDaily[day];
              } else {
                nextDaily[day] = amount;
              }
              void runCloudWrite(() =>
                updateExpenseDoc(workspaceOwnerId, expenseId, {
                  dailyAmounts: nextDaily,
                })
              );
              const delta = roundCurrency(amount - prevAmount);
              if (delta > 0) {
                const expBranch =
                  lockedBranch ?? sanitizeBranchId(target.branch);
                recordMovement({
                  branch: expBranch,
                  type: 'EGRESO',
                  modality: selectedModality,
                  year: selectedYear,
                  monthIndex: activeTab,
                  day,
                  subject: target.concept,
                  amount: delta,
                  paymentMethod: 'Efectivo',
                });
              }
            }}
            onDeleteExpense={(expenseId) => {
              if (!isAdmin) return;
              void runCloudWrite(() => deleteExpenseDoc(workspaceOwnerId, expenseId));
              showToast('Egreso eliminado');
            }}
            onAddExpense={({
              targetBranch,
              targetYear,
              targetMonthIndex,
              day,
              concept,
              amount,
              paymentMethod,
            }) => {
              if (!canEdit) return;
              const safeBranch = lockedBranch ?? sanitizeBranchId(targetBranch);
              const targetExpenses =
                modalities[selectedModality][targetYear]?.[targetMonthIndex]
                  ?.expenses ?? [];
              const normalizedConcept = concept.trim().toLowerCase();
              const existingExpense = targetExpenses.find(
                (e) =>
                  sanitizeBranchId(e.branch) === safeBranch &&
                  e.concept.trim().toLowerCase() === normalizedConcept
              );

              if (existingExpense) {
                if (amount && amount > 0) {
                  const prevAmount = existingExpense.dailyAmounts[day] || 0;
                  const nextDaily = {
                    ...existingExpense.dailyAmounts,
                    [day]: roundCurrency(prevAmount + amount),
                  };
                  void runCloudWrite(() =>
                    updateExpenseDoc(workspaceOwnerId, existingExpense.id, {
                      dailyAmounts: nextDaily,
                    })
                  );
                }
              } else {
                const maxOrder = targetExpenses.reduce(
                  (acc, e) => Math.max(acc, e.order ?? 0),
                  targetExpenses.length
                );
                const newExpense: ExpenseRow = {
                  id: generateId('exp'),
                  branch: safeBranch,
                  concept,
                  dailyAmounts: amount && amount > 0 ? { [day]: amount } : {},
                };
                void runCloudWrite(() =>
                  createExpenseDoc(
                    workspaceOwnerId,
                    safeBranch,
                    selectedModality,
                    targetYear,
                    targetMonthIndex,
                    newExpense,
                    maxOrder + 1
                  )
                );
              }

              if (amount && amount > 0) {
                recordMovement({
                  branch: safeBranch,
                  type: 'EGRESO',
                  modality: selectedModality,
                  year: targetYear,
                  monthIndex: targetMonthIndex,
                  day,
                  subject: concept,
                  amount,
                  paymentMethod,
                });
              }

              if (selectedYear !== targetYear) {
                setSelectedYear(targetYear);
                if (isAdmin && targetYear <= getCurrentYear()) {
                  void runCloudWrite(() =>
                    updateUserProfilePreferences(workspaceOwnerId, {
                      selectedYear: targetYear,
                    })
                  );
                }
              }
              if (activeTab !== targetMonthIndex) {
                setActiveTab(targetMonthIndex);
              }
              setSelectedDateStr(formatIsoDateString(targetYear, targetMonthIndex, day));
              setFocusedDay(day);
              setJumpToTodaySignal((c) => c + 1);

              showToast(
                amount && amount > 0
                  ? `Egreso (${paymentMethod}) de ${formatSoles(amount)} registrado en ${getBranchLabel(safeBranch)}`
                  : `Egreso "${concept}" registrado en ${getBranchLabel(safeBranch)}`
              );
            }}
            onSaveQuickPayment={handleSaveQuickPayment}
            onViewEvidence={(mov) => setPreviewEvidenceMovement(mov)}
            onJumpToToday={handleJumpToToday}
            jumpToTodaySignal={jumpToTodaySignal}
            focusedDay={focusedDay}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-slate-200 bg-white py-3 px-6 text-xs text-slate-500">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            Club de Voleibol de Alto Rendimiento · {getBranchFilterLabel(effectiveBranchFilter)} · {selectedModality} ({selectedYear})
          </span>
          <span>
            Operador: {activeOperator.fullName} · Consejo: usa Enter para bajar de fila o Tab para avanzar al siguiente día.
          </span>
        </div>
      </footer>

      {/* Global Evidence Preview Modal */}
      {previewEvidenceMovement && (
        <EvidencePreviewModal
          isOpen={Boolean(previewEvidenceMovement)}
          uid={workspaceOwnerId}
          movement={previewEvidenceMovement}
          onClose={() => setPreviewEvidenceMovement(null)}
        />
      )}

      {/* Daily Closing Report Modal */}
      {dailyClosingOpen && (
        <DailyClosingModal
          isOpen={dailyClosingOpen}
          movements={movementDocs}
          selectedBranch={effectiveBranchFilter}
          activeModality={selectedModality}
          onClose={() => setDailyClosingOpen(false)}
        />
      )}

      {/* Users & Permissions Modal (Any Active Administrator) */}
      {isAdmin && usersModalOpen && (
        <UsersManagementModal
          isOpen={usersModalOpen}
          isExactPrimaryAdminSession={Boolean(
            isPrimaryGoogleSession &&
              !activeStaffId &&
              user.email?.trim().toLowerCase() === ADMIN_EMAIL
          )}
          primaryOwnerEmail={ADMIN_EMAIL}
          primaryOwnerName={
            isPrimaryGoogleSession
              ? user.displayName || 'Administrador Principal'
              : 'Administrador Principal'
          }
          staffUsers={staffUsers}
          activeOperator={activeOperator}
          onClose={() => setUsersModalOpen(false)}
          onCreateUser={async (payload) => {
            let authUid: string | undefined;
            let existingEmailFallback = false;

            try {
              authUid = await createStaffAuthAccount(
                payload.usernameOrEmail,
                payload.password,
                payload.fullName
              );
            } catch (err) {
              const code =
                typeof err === 'object' && err !== null && 'code' in err
                  ? String((err as { code?: unknown }).code)
                  : '';
              const isRealEmail =
                payload.usernameOrEmail.includes('@') &&
                !payload.usernameOrEmail.endsWith(`@${STAFF_EMAIL_DOMAIN}`);
              if (
                code.includes('auth/email-already-in-use') &&
                payload.role === 'ADMINISTRADOR' &&
                isRealEmail
              ) {
                existingEmailFallback = true;
              } else {
                throw err;
              }
            }

            const staffId = authUid ?? generateId('adm');
            await runCloudWrite(() =>
              createStaffUserDoc(workspaceOwnerId, {
                id: staffId,
                ...(authUid ? { authUid } : {}),
                fullName: payload.fullName,
                usernameOrEmail: payload.usernameOrEmail,
                loginAlias: payload.loginAlias,
                role: payload.role,
                assignedBranch: payload.assignedBranch,
                active: true,
              })
            );

            if (existingEmailFallback) {
              showToast(
                `Administrador "${payload.fullName}" registrado. Podrá ingresar con Google (${payload.usernameOrEmail}).`
              );
            } else if (payload.role === 'ADMINISTRADOR') {
              showToast(
                `Administrador "${payload.fullName}" creado con acceso a Todas las Sedes`
              );
            } else {
              showToast(
                `Encargado "${payload.fullName}" creado para ${getBranchLabel(
                  payload.assignedBranch
                )}`
              );
            }
          }}
          onUpdateUser={async (staffId, authUid, patch) => {
            await runCloudWrite(() =>
              updateStaffUserDoc(workspaceOwnerId, staffId, {
                ...patch,
                authUid,
              })
            );
            showToast('Permisos y sede de usuario actualizados ✓');
          }}
          onDeleteUser={async (staffId, authUid, usernameOrEmail) => {
            if (usernameOrEmail.trim().toLowerCase() === ADMIN_EMAIL) {
              showToast('El Administrador Principal está protegido y no puede eliminarse.');
              return;
            }
            await runCloudWrite(() =>
              deleteStaffUserDoc(workspaceOwnerId, staffId, authUid, usernameOrEmail)
            );
            if (activeStaffId === staffId) {
              setActiveStaffId(null);
            }
            showToast('Usuario eliminado');
          }}
          onOpenSwitchOperator={() => setSwitchOperatorModalOpen(true)}
        />
      )}

      {/* Preview Staff View Modal (Any Active Administrator) */}
      {isWorkspaceAdminAccount && switchOperatorModalOpen && (
        <SwitchOperatorModal
          isOpen={switchOperatorModalOpen}
          staffUsers={staffUsers}
          activeOperator={activeOperator}
          primaryOwnerEmail={
            isPrimaryGoogleSession ? user.email ?? ADMIN_EMAIL : activeOperator.usernameOrEmail
          }
          isPreviewing={Boolean(activeStaffId)}
          onClose={() => setSwitchOperatorModalOpen(false)}
          onSelectStaffOperator={selectStaffOperator}
          onRestorePrimaryAdmin={restorePrimaryAdmin}
        />
      )}

      {/* Confirm Clear Modal */}
      {isAdmin && confirmClearOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-[#0B1F44]">
                ¿Vaciar todos los registros?
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Esta acción eliminará todos los alumnos, pagos, evidencias y egresos de{' '}
                <strong>las 3 sedes</strong> en <strong>ACADEMIA</strong> y <strong>VACACIONES</strong>. Si deseas conservarlos antes, descarga una copia de seguridad (.json).
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClearAll()}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg cursor-pointer"
              >
                Sí, vaciar todo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#0B1F44] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg border border-blue-800"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

