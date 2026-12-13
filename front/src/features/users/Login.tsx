import type { SessionResponse } from "@territoriadf/contracts/users";
import type React from "react";
import { useRef, useState } from "react";
import { toast } from "react-toastify";

import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage, request } from "@/shared/api/client";
import { inputClass, primaryButtonClass } from "@/styles/uiStyles";
import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import { FieldError } from "@/shared/ui/FieldError";
import { PasswordInput } from "@/shared/ui/PasswordInput";
import { APP_NAME } from "@/utils/appInfo";

export const Login: React.FC = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, errors);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: FieldErrors = {};
    if (!username.trim()) {
      next.username = "Escriu l'usuari.";
    }
    if (!password) {
      next.password = "Escriu la contrasenya.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      return;
    }
    setLoading(true);

    try {
      const data = await request<SessionResponse>("/api/auth/login", {
        method: "POST",
        body: { username, password },
      });
      login(data.user);
      toast.success(`Benvingut, ${data.user.username}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "No es pot connectar amb el servidor"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-2.5">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="flex flex-col gap-3.75"
      >
        <h2 className="text-center m-0 mb-2.5 text-lg">Accés a {APP_NAME}</h2>

        <div className="flex flex-col gap-1.25">
          <label htmlFor="username" className="text-sm font-semibold">
            Usuari
          </label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setErrors({});
            }}
            required
            className={`${inputClass} p-2!`}
            {...fieldErrorProps("username", errors)}
          />
          <FieldError field="username" errors={errors} />
        </div>

        <div className="flex flex-col gap-1.25">
          <label htmlFor="password" className="text-sm font-semibold">
            Contrasenya
          </label>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors({});
            }}
            required
            className={`${inputClass} p-2!`}
            {...fieldErrorProps("password", errors)}
          />
          <FieldError field="password" errors={errors} />
        </div>

        <button type="submit" disabled={loading} className={`${primaryButtonClass} mt-2.5`}>
          {loading ? "Entrant..." : "Inicia sessió"}
        </button>
      </form>
    </div>
  );
};
