import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { clearContentCache } from "@/content/ContentProvider";
import { adminApi } from "./adminApi";
import { Dashboard } from "./Dashboard";
import { LoginPage } from "./LoginPage";

type Auth =
  | { status: "loading" }
  | { status: "error" }
  | { status: "anonymous"; notice?: string }
  | { status: "authenticated"; email: string };

/** A área de administração não deve aparecer em motores de pesquisa. */
const useNoIndex = () => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Administração";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      document.title = previousTitle;
      meta.remove();
    };
  }, []);
};

const AdminApp = () => {
  useNoIndex();
  const [auth, setAuth] = useState<Auth>({ status: "loading" });

  const check = useCallback(() => {
    setAuth({ status: "loading" });
    adminApi
      .session()
      .then((session) =>
        setAuth(session.authenticated && session.email ? { status: "authenticated", email: session.email } : { status: "anonymous" }),
      )
      .catch(() => setAuth({ status: "error" }));
  }, []);

  useEffect(check, [check]);

  const expired = useCallback(
    () => setAuth({ status: "anonymous", notice: "A tua sessão expirou. Entra de novo: o que estavas a editar fica guardado neste separador." }),
    [],
  );

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } finally {
      clearContentCache();
      setAuth({ status: "anonymous" });
    }
  }, []);

  return (
    <>
      <Toaster />
      {auth.status === "loading" && (
        <div role="status" className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
          <span className="sr-only">A carregar…</span>
        </div>
      )}
      {auth.status === "error" && (
        <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6 text-center">
          <p role="alert">Não foi possível contactar o servidor.</p>
          <Button onClick={check}>Tentar novamente</Button>
        </main>
      )}
      {auth.status === "anonymous" && <LoginPage notice={auth.notice} onSuccess={(email) => setAuth({ status: "authenticated", email })} />}
      {auth.status === "authenticated" && <Dashboard email={auth.email} onSessionExpired={expired} onLogout={logout} />}
    </>
  );
};

export default AdminApp;
