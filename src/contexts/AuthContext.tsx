import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateEmail,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  getSecondaryAuth,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  CSRoleType,
  PlanningRoleType,
  QualityPermissionKey,
  QualityRoleType,
  User,
  WarehousePermissionKey,
  WarehouseRoleType,
} from '../types';
import { getUserPermissions, UserPermissions } from '../utils/rbac';

export interface AdminUserSyncPayload {
  uid: string;
  name: string;
  username?: string;
  email: string;
  department: string;
  planningRole: PlanningRoleType;
  csRole: CSRoleType;
  warehouseRole?: WarehouseRoleType;
  warehousePermissions?: WarehousePermissionKey[];
  qualityRole?: QualityRoleType;
  qualityPermissions?: QualityPermissionKey[];
  status: 'Active' | 'Inactive';
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: User | null;
  realUser: User | null;
  isAuthReady: boolean;
  isAdmin: boolean;
  realIsAdmin: boolean;
  permissions: UserPermissions;
  isImpersonating: boolean;
  isSigningIn: boolean;
  authError: string | null;
  authNotice: string | null;
  signInWithUsernameOrEmail: (identifier: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  requestPasswordReset: (identifier: string) => Promise<void>;
  updateOwnPassword: (newPassword: string) => Promise<void>;
  updateOwnEmail: (newEmail: string) => Promise<void>;
  linkPasswordToCurrentAccount: (password: string) => Promise<void>;
  adminCreateAuthUser: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ uid: string | null; createdInAuth: boolean; warning?: string }>;
  adminSyncUserRecord: (payload: AdminUserSyncPayload) => Promise<void>;
  signOut: () => Promise<void>;
  setActiveDisplayUser: (u: User | null) => void;
  clearAuthFeedback: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function computeInitials(name: string, email: string): string {
  const source = (name || email || 'PT').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function resolveLoginEmail(identifier: string): string {
  const cleaned = (identifier || '').trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@packtec-eg.com`;
}

function mapAuthError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'اسم المستخدم أو كلمة المرور غير صحيحة. تأكد من البيانات أو اضغط استعادة كلمة المرور.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'تسجيل الدخول بـ Email/Password غير مفعل في Firebase Console. يرجى تفعيله من Authentication > Sign-in method.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تم حظر المحاولات مؤقتاً لكثرة المحاولات الخاطئة. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'هذا البريد الإلكتروني مسجل بالفعل.';
  }
  if (code === 'auth/weak-password') {
    return 'كلمة المرور ضعيفة، يجب أن تكون 6 أحرف على الأقل.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'لتحديث كلمة المرور أو البريد يرجى تسجيل الخروج وإعادة الدخول حديثاً.';
  }
  return err?.message || 'حدث خطأ في تسجيل الدخول. حاول مرة أخرى.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [realUser, setRealUser] = useState<User | null>(null);
  const [impersonatedUser, setImpersonatedUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [realIsAdmin, setRealIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setRealUser(null);
        setImpersonatedUser(null);
        setRealIsAdmin(false);
        setIsAuthReady(true);
        return;
      }

      setFirebaseUser(fbUser);
      const email = fbUser.email || '';
      const defaultUsername = email.split('@')[0] || 'user';
      const displayName = fbUser.displayName || defaultUsername;
      const initials = computeInitials(displayName, email);
      const isBootstrapAdmin =
        fbUser.emailVerified && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      const userRef = doc(db, 'users', fbUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const planningRole: PlanningRoleType = isBootstrapAdmin ? 'Admin' : 'Viewer';
          const csRole: CSRoleType = isBootstrapAdmin ? 'Admin' : 'None (Planning Only)';
          const warehouseRole: WarehouseRoleType = isBootstrapAdmin ? 'ERP Administrator' : 'None';
          const qualityRole: QualityRoleType = isBootstrapAdmin ? 'QA Manager' : 'None';
          const role = isBootstrapAdmin ? 'Admin' : 'Viewer';

          await setDoc(userRef, {
            uid: fbUser.uid,
            name: displayName,
            username: defaultUsername.toLowerCase(),
            email: email.toLowerCase(),
            initials,
            role,
            planningRole,
            csRole,
            warehouseRole,
            qualityRole,
            department: isBootstrapAdmin ? 'Admin / Management' : 'Operations',
            status: 'Active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (isBootstrapAdmin) {
            await setDoc(doc(db, 'admins', fbUser.uid), {
              uid: fbUser.uid,
              email: email.toLowerCase(),
              createdAt: serverTimestamp(),
            });
          }

          setRealUser({
            uid: fbUser.uid,
            name: displayName,
            username: defaultUsername.toLowerCase(),
            email: email.toLowerCase(),
            role,
            planningRole,
            csRole,
            warehouseRole,
            qualityRole,
            department: isBootstrapAdmin ? 'Admin / Management' : 'Operations',
            status: 'Active',
            initials,
          });
          setRealIsAdmin(isBootstrapAdmin);
        } else {
          const data = snap.data();
          const status = (data.status as 'Active' | 'Inactive') || 'Active';

          if (status === 'Inactive' && !isBootstrapAdmin) {
            setAuthError('تم إيقاف هذا الحساب من قبل مسؤول النظام (Suspended).');
            await firebaseSignOut(auth);
            setFirebaseUser(null);
            setRealUser(null);
            setRealIsAdmin(false);
            setIsAuthReady(true);
            return;
          }

          const planningRole = (data.planningRole as PlanningRoleType) || (data.role as PlanningRoleType) || (isBootstrapAdmin ? 'Admin' : 'Viewer');
          const csRole = (data.csRole as CSRoleType) || (isBootstrapAdmin ? 'Admin' : 'None (Planning Only)');
          const warehouseRole = (data.warehouseRole as WarehouseRoleType) || (isBootstrapAdmin ? 'ERP Administrator' : 'None');
          const warehousePermissions = Array.isArray(data.warehousePermissions)
            ? (data.warehousePermissions as WarehousePermissionKey[])
            : undefined;
          const qualityRole = (data.qualityRole as QualityRoleType) || (isBootstrapAdmin ? 'QA Manager' : 'None');
          const qualityPermissions = Array.isArray(data.qualityPermissions)
            ? (data.qualityPermissions as QualityPermissionKey[])
            : undefined;
          const role = (data.role as string) || planningRole;
          const adminCheck =
            isBootstrapAdmin ||
            role === 'Admin' ||
            planningRole === 'Admin' ||
            csRole === 'Admin' ||
            warehouseRole === 'ERP Administrator';

          setRealUser({
            uid: fbUser.uid,
            name: (data.name as string) || displayName,
            username: (data.username as string) || defaultUsername.toLowerCase(),
            email: (data.email as string) || email,
            role,
            planningRole,
            csRole,
            warehouseRole,
            warehousePermissions,
            qualityRole,
            qualityPermissions,
            department: (data.department as string) || 'Operations',
            status,
            initials: (data.initials as string) || initials,
          });
          setRealIsAdmin(adminCheck);
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
        }
        setRealUser({
          uid: fbUser.uid,
          name: displayName,
          username: defaultUsername.toLowerCase(),
          email,
          role: isBootstrapAdmin ? 'Admin' : 'Viewer',
          planningRole: isBootstrapAdmin ? 'Admin' : 'Viewer',
          csRole: isBootstrapAdmin ? 'Admin' : 'None (Planning Only)',
          warehouseRole: isBootstrapAdmin ? 'ERP Administrator' : 'None',
          qualityRole: isBootstrapAdmin ? 'QA Manager' : 'None',
          department: isBootstrapAdmin ? 'Admin / Management' : 'Operations',
          status: 'Active',
          initials,
        });
        setRealIsAdmin(isBootstrapAdmin);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithUsernameOrEmail = async (identifier: string, password: string) => {
    setIsSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const email = resolveLoginEmail(identifier);
      if (!email || !password) {
        setAuthError('يرجى إدخال اسم المستخدم/البريد وكلمة المرور.');
        return;
      }
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const requestPasswordReset = async (identifier: string) => {
    setAuthError(null);
    setAuthNotice(null);
    const email = resolveLoginEmail(identifier);
    if (!email) {
      setAuthError('اكتب اسم المستخدم أو البريد الإلكتروني أولاً لإرسال رابط تعيين كلمة المرور.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`تم إرسال رابط تعيين/تغيير كلمة المرور إلى ${email}.`);
    } catch (err: any) {
      setAuthError(mapAuthError(err));
    }
  };

  const updateOwnPassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not signed in');
    const hasPasswordProvider = auth.currentUser.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (!hasPasswordProvider && auth.currentUser.email) {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, newPassword);
      await linkWithCredential(auth.currentUser, cred);
      setAuthNotice('تم ربط كلمة المرور بحسابك بنجاح، يمكنك الدخول بها من الآن.');
      return;
    }
    await updatePassword(auth.currentUser, newPassword);
  };

  const updateOwnEmail = async (newEmail: string) => {
    if (!auth.currentUser) throw new Error('Not signed in');
    await updateEmail(auth.currentUser, newEmail);
  };

  const linkPasswordToCurrentAccount = async (password: string) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No active authenticated email account.');
    }
    const cred = EmailAuthProvider.credential(auth.currentUser.email, password);
    await linkWithCredential(auth.currentUser, cred);
    setAuthNotice('تم ربط كلمة المرور بحسابك بنجاح، يمكنك الدخول بها من الآن.');
  };

  const adminCreateAuthUser = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<{ uid: string | null; createdInAuth: boolean; warning?: string }> => {
    const secondaryAuth = getSecondaryAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email.trim().toLowerCase(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      const uid = cred.user.uid;
      await firebaseSignOut(secondaryAuth);
      return { uid, createdInAuth: true };
    } catch (err: any) {
      try {
        await firebaseSignOut(secondaryAuth);
      } catch {
        // ignore
      }
      if (err?.code === 'auth/operation-not-allowed') {
        return {
          uid: null,
          createdInAuth: false,
          warning: 'Email/Password sign-in is disabled in Firebase Console. User directory record saved, please enable Email/Password provider in Firebase Authentication.',
        };
      }
      if (err?.code === 'auth/email-already-in-use') {
        return {
          uid: null,
          createdInAuth: false,
          warning: 'Email already exists in Firebase Auth; directory permissions updated.',
        };
      }
      throw new Error(mapAuthError(err));
    }
  };

  const adminSyncUserRecord = async (payload: AdminUserSyncPayload) => {
    if (!payload.uid) return;
    const isAdminRole =
      payload.planningRole === 'Admin' ||
      payload.csRole === 'Admin' ||
      payload.warehouseRole === 'ERP Administrator';
    const userRef = doc(db, 'users', payload.uid);
    const snap = await getDoc(userRef);

    const record: Record<string, any> = {
      uid: payload.uid,
      name: payload.name.trim(),
      username: (payload.username || payload.email.split('@')[0] || 'user').trim().toLowerCase(),
      email: payload.email.trim().toLowerCase(),
      initials: computeInitials(payload.name, payload.email),
      role: isAdminRole ? 'Admin' : payload.planningRole,
      planningRole: payload.planningRole,
      csRole: payload.csRole,
      warehouseRole: payload.warehouseRole || 'None',
      qualityRole: payload.qualityRole || 'None',
      department: payload.department.trim() || 'Operations',
      status: payload.status,
      updatedAt: serverTimestamp(),
    };
    if (payload.warehousePermissions && payload.warehousePermissions.length > 0) {
      record.warehousePermissions = payload.warehousePermissions;
    }
    if (payload.qualityPermissions && payload.qualityPermissions.length > 0) {
      record.qualityPermissions = payload.qualityPermissions;
    }

    if (!snap.exists()) {
      await setDoc(userRef, {
        ...record,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, record);
    }

    const adminRef = doc(db, 'admins', payload.uid);
    if (isAdminRole) {
      await setDoc(adminRef, {
        uid: payload.uid,
        email: record.email,
        createdAt: serverTimestamp(),
      });
    } else if (record.email !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
      try {
        await deleteDoc(adminRef);
      } catch {
        // ignore if not present
      }
    }
  };

  const signOut = async () => {
    setImpersonatedUser(null);
    await firebaseSignOut(auth);
  };

  const effectiveUser = impersonatedUser || realUser;
  const isImpersonating = Boolean(impersonatedUser);
  const permissions = useMemo(
    () => getUserPermissions(effectiveUser, realIsAdmin && !isImpersonating),
    [effectiveUser, realIsAdmin, isImpersonating]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user: effectiveUser,
        realUser,
        isAuthReady,
        isAdmin: permissions.isAdmin,
        realIsAdmin,
        permissions,
        isImpersonating,
        isSigningIn,
        authError,
        authNotice,
        signInWithUsernameOrEmail,
        signInWithGoogle,
        requestPasswordReset,
        updateOwnPassword,
        updateOwnEmail,
        linkPasswordToCurrentAccount,
        adminCreateAuthUser,
        adminSyncUserRecord,
        signOut,
        setActiveDisplayUser: setImpersonatedUser,
        clearAuthFeedback: () => {
          setAuthError(null);
          setAuthNotice(null);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
