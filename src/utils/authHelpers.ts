import type { User } from 'firebase/auth';

export const ADMIN_EMAIL = 'ltorresvargas41@gmail.com';
export const STAFF_EMAIL_DOMAIN = 'voleibol.club';

export function isPrimaryAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL && user.emailVerified;
}

export function normalizeStaffLoginEmail(rawInput: string): string {
  const trimmed = rawInput.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed.replace(/\s+/g, '');
  }
  const cleanLocal = trimmed.replace(/\s+/g, '');
  return `${cleanLocal}@${STAFF_EMAIL_DOMAIN}`;
}

export function validateStaffUsernameInput(rawInput: string): {
  email: string;
  alias: string;
  error: string | null;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      email: '',
      alias: '',
      error: 'Ingresa un nombre de usuario o correo de acceso.',
    };
  }

  const normalizedEmail = normalizeStaffLoginEmail(trimmed);
  if (!trimmed.includes('@')) {
    const localPart = trimmed.trim().toLowerCase().replace(/\s+/g, '');
    if (!/^[a-z0-9._-]{2,64}$/.test(localPart)) {
      return {
        email: '',
        alias: trimmed,
        error:
          'El nombre de usuario solo puede usar letras, números, puntos (.), guiones (-) o guion bajo (_), mínimo 2 caracteres.',
      };
    }
    return {
      email: normalizedEmail,
      alias: localPart,
      error: null,
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
    return {
      email: '',
      alias: trimmed,
      error: 'Ingresa un correo electrónico válido.',
    };
  }

  return {
    email: normalizedEmail,
    alias: normalizedEmail,
    error: null,
  };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const combined = `${code} ${msg}`;

  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Se cerró la ventana de inicio de sesión. Intenta nuevamente.';
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'Ese usuario o correo ya se encuentra registrado en el sistema.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'El formato del usuario o correo ingresado no es válido.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password') ||
    combined.includes('auth/user-not-found')
  ) {
    return 'Usuario/correo o contraseña incorrectos. Verifica tus credenciales.';
  }
  if (combined.includes('auth/user-disabled')) {
    return 'Esta cuenta ha sido deshabilitada por el Administrador.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.';
  }
  if (combined.includes('auth/operation-not-allowed')) {
    return 'El acceso por correo/contraseña aún no está habilitado en Firebase Authentication (Sign-in method).';
  }
  return 'No se pudo completar la autenticación. Verifica tu conexión e intenta de nuevo.';
}
