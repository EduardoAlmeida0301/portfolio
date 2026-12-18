import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { ApiRequestError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminApi } from "./adminApi";

export const LoginPage = ({ notice, onSuccess }: { notice?: string; onSuccess: (email: string) => void }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const session = await adminApi.login(email.trim(), password);
      setPassword("");
      onSuccess(session.email ?? email.trim());
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 429) {
        const seconds = Number(error.details.retryAfterSeconds ?? 900);
        setProblem(`Demasiadas tentativas. Tenta novamente dentro de ${Math.max(1, Math.ceil(seconds / 60))} min.`);
      } else if (error instanceof ApiRequestError && error.status === 401) {
        setProblem("Email ou palavra-passe incorretos.");
      } else if (error instanceof ApiRequestError) {
        setProblem(error.message);
      } else {
        setProblem("Não foi possível entrar. Tenta novamente.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Lock className="h-6 w-6" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">Área reservada</h1>
          <p className="text-sm text-muted-foreground">Entra para editar o conteúdo do site.</p>
        </div>

        {notice && (
          <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            {notice}
          </p>
        )}

        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-6" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="admin-email">Email</Label>
            <Input
              id="admin-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(problem)}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-password">Palavra-passe</Label>
            <div className="relative">
              <Input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(problem)}
                aria-describedby={problem ? "admin-login-error" : undefined}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Esconder palavra-passe" : "Mostrar palavra-passe"}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {problem && (
            <p id="admin-login-error" role="alert" className="text-sm font-medium text-destructive">
              {problem}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={busy || email.trim() === "" || password === ""}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {busy ? "A entrar…" : "Entrar"}
          </Button>
        </form>
      </div>
    </main>
  );
};
