// Context d'autenticació: gestor de sessió via cookie httpOnly, exposa user/login/logout.
// Permet a un admin "veure com" un altre rol (coordinador/voluntari) sense canviar la sessió.
import type { Adf } from "@territoriadf/contracts/adfs";
import { federationPermissionsFor } from "@territoriadf/contracts/permissions";
import type { SessionResponse, SessionUser } from "@territoriadf/contracts/users";
import { hashKey, useQuery, useQueryClient } from "@tanstack/react-query";
import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { useAppConfig } from "@/contexts/AppConfigContext";
import { ApiError, request } from "@/shared/api/client";
import { queryKeys } from "@/shared/query/keys";
import { queryClient } from "@/shared/query/queryClient";
import { clearOfflineData } from "@/utils/offlineData";
import { storageKey } from "@/utils/storageKeys";

/** Usuari de la sessió (contracte compartit amb el backend). */
type User = SessionUser;

/** Vista «veure com» de l'admin; `admin` no es desa (és la vista real). */
export type ViewRole = "admin" | "coordinador" | "voluntari" | "public";

const VIEW_ROLE_KEY = storageKey("view_role");
const ADFS_QUERY_HASH = hashKey(queryKeys.adfs);

/** Escriu la vista «veure com» a `localStorage`, d'on la llegeix `request`. */
function persistViewRole(role: ViewRole | null): void {
  if (role) {
    localStorage.setItem(VIEW_ROLE_KEY, role);
  } else {
    localStorage.removeItem(VIEW_ROLE_KEY);
  }
}

/**
 * Federació efectiva d'un usuari en vista «veure com»: la de l'ADF efectiva,
 * com la de qualsevol usuari real d'aquella ADF. Si l'ADF efectiva és la del
 * mateix admin, n'hi ha prou amb la federació que ja porta la sessió.
 */
function federationForViewAs(
  rawUser: User,
  adfId: number | null,
  adfs: readonly Pick<Adf, "id" | "federation_id">[] | undefined,
): number | null {
  if (adfId === null) {
    return null;
  }
  if (adfId === rawUser.adf_id) {
    return rawUser.federation_id;
  }
  return adfs?.find((adf) => adf.id === adfId)?.federation_id ?? null;
}

/**
 * Sessió real (cookie httpOnly). Un 401 no és un error: vol dir "sense sessió"
 * i es resol amb `null` perquè no es reintenti. La resta de fallades (xarxa)
 * queden com a error i deixen l'usuari a `null`.
 */
async function fetchSession(): Promise<SessionResponse | null> {
  try {
    return await request<SessionResponse>("/api/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

/** Escriu la sessió a la mateixa entrada de caché que llegeix la consulta. */
function writeSession(session: SessionResponse | null): void {
  queryClient.setQueryData(queryKeys.session, session);
}

/**
 * Consultes que no depenen de l'usuari i no s'han de purgar en tancar sessió:
 * `session` (esborrar-la faria que el mateix observador la tornés a demanar i el
 * 401 es repetís en bucle), `config` i `adfs` (públiques; la llista pot estar en
 * vol en un 401 inicial i treure-la en duplicaria la petició).
 */
const PUBLIC_KEYS: ReadonlySet<string> = new Set([
  queryKeys.session[0],
  queryKeys.config[0],
  queryKeys.adfs[0],
]);

function clearQueryCache(): void {
  queryClient.removeQueries({ predicate: (query) => !PUBLIC_KEYS.has(String(query.queryKey[0])) });
}

interface AuthContextType {
  user: User | null;
  /** Usuari de la sessió real, encara que la vista «veure com» el substitueixi. */
  actualUser: User | null;
  actualRole: string | null;
  viewRole: ViewRole | null;
  setViewRole: (role: ViewRole | null) => void;
  setActiveAdfId: (id: number | null) => void;
  login: (user: User) => void;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { rolePermissions } = useAppConfig();
  const sessionQuery = useQuery({
    queryKey: queryKeys.session,
    queryFn: fetchSession,
    retry: false,
  });
  // El catàleg d'ADFs el carrega `AdfProvider`; aquí se n'observa la caché
  // perquè la vista «veure com» pugui derivar la federació de l'ADF efectiva
  // sense fer una segona petició ni esperar que el provider hagi acabat.
  const queryClient = useQueryClient();
  const subscribeAdfs = useCallback(
    (onStoreChange: () => void) =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.query.queryHash === ADFS_QUERY_HASH) {
          onStoreChange();
        }
      }),
    [queryClient],
  );
  const adfs = useSyncExternalStore(subscribeAdfs, () =>
    queryClient.getQueryData<Adf[]>(queryKeys.adfs),
  );
  const rawUser = sessionQuery.data?.user ?? null;

  const [viewRole, setViewRoleState] = useState<ViewRole | null>(() => {
    const saved = localStorage.getItem(VIEW_ROLE_KEY);
    return saved === "admin" ||
      saved === "coordinador" ||
      saved === "voluntari" ||
      saved === "public"
      ? saved
      : null;
  });

  /**
   * Canvia la vista «veure com» desant-la **abans** de tocar l'estat. `request`
   * llegeix `view_role` de `localStorage` en el moment de la petició, i les
   * consultes de la signatura nova (`viewerKey`) es disparen en els effects
   * dels fills, que s'executen abans que els del provider: si el desat anés
   * només a l'effect de sota, la primera petició del rol nou sortiria amb la
   * capçalera del rol anterior i enverinaria la caché (un coordinador tornat a
   * admin veuria només els usuaris de la seva ADF fins a recarregar).
   */
  const setViewRole = useCallback((role: ViewRole | null) => {
    persistViewRole(role);
    setViewRoleState(role);
  }, []);
  const [activeAdfId, setActiveAdfId] = useState<number | null>(() => {
    const saved = localStorage.getItem("active_adf_id");
    return saved ? Number(saved) : null;
  });
  const [prevRawUser, setPrevRawUser] = useState<User | null>(null);

  // Els usuaris no-admin no poden mantenir la vista "com": s'ajusta en render, sense setState a l'effect.
  if (rawUser !== prevRawUser) {
    setPrevRawUser(rawUser);
    if (!rawUser || rawUser.role !== "admin") {
      // No passa pel setter: l'effect de sota buida l'emmagatzematge.
      setViewRoleState(null);
    }
  }

  // Una sessió buida (401 o logout) no pot deixar dades privades: s'esborren
  // sempre les còpies persistents del service worker i les consultes de memòria,
  // tret de les públiques.
  useEffect(() => {
    if (sessionQuery.data !== null) {
      return;
    }
    void clearOfflineData().catch(() => {});
    clearQueryCache();
  }, [sessionQuery.data]);

  // Manté l'emmagatzematge d'acord amb l'estat per als ajustos que no passen
  // pel setter (l'ajust en render de dalt); el setter ja hi escriu abans.
  useEffect(() => {
    persistViewRole(viewRole);
  }, [viewRole]);

  // La mateixa entrada que llegeix la consulta: entrar no ha de tornar a demanar `/auth/me`.
  const login = (newUser: User) => {
    writeSession({ user: newUser });
    setViewRole(null);
  };
  const logout = async () => {
    try {
      await request<void>("/api/auth/logout", { method: "POST", body: {} });
    } catch {
      /* ignore */
    }
    setViewRole(null);
    // L'effect de sobre neteja la resta en veure la sessió buida.
    writeSession(null);
  };

  // Usuari efectiu: si l'admin "veu com" un altre rol, s'apliquen el rol i permisos d'aquell rol
  // i l'ADF activa passa a ser la seva (com a membre d'aquesta ADF), amb la federació
  // d'aquella ADF. El rol additiu de federació es conserva si l'ADF efectiva és de la
  // mateixa federació; la vista «públic» deixa l'usuari efectiu sense sessió, com un visitant.
  const viewAsRole = viewRole === "coordinador" || viewRole === "voluntari" ? viewRole : null;
  const viewAsAdfId = rawUser ? (activeAdfId ?? rawUser.adf_id ?? null) : null;
  const viewAsFederationId = rawUser ? federationForViewAs(rawUser, viewAsAdfId, adfs) : null;
  const viewAsFederationRole =
    rawUser && viewAsFederationId === rawUser.federation_id ? rawUser.federation_role : null;
  const user =
    viewRole === "public"
      ? null
      : rawUser && viewAsRole
        ? {
            ...rawUser,
            role: viewAsRole,
            permissions: [
              ...new Set([
                ...(rolePermissions?.[viewAsRole] ?? []),
                ...federationPermissionsFor(viewAsFederationRole),
              ]),
            ],
            adf_id: viewAsAdfId,
            federation_id: viewAsFederationId,
            federation_role: viewAsFederationRole,
          }
        : rawUser;

  return (
    <AuthContext.Provider
      value={{
        user,
        actualUser: rawUser,
        actualRole: rawUser?.role ?? null,
        viewRole,
        setViewRole,
        setActiveAdfId,
        login,
        logout: () => {
          void logout();
        },
        loading: sessionQuery.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- el hook ha de viure amb el context (patró canònic React)
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
