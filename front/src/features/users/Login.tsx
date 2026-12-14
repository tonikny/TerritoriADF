import type { SessionResponse } from "@territoriadf/contracts/users";
import type React from "react";
import { useState } from "react";
import { toast } from "react-toastify";

import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage, request } from "@/shared/api/client";
import { inputClass, primaryButtonClass } from "@/styles/uiStyles";
import { PasswordInput } from "@/shared/ui/PasswordInput";
import { APP_NAME } from "@/utils/appInfo";

/**
 * Entrada amb usuari i contrasenya. Els dos camps són `required`: el navegador
 * ja atura l'enviament, enfoca el camp buit i l'anuncia. Un error de
 * credencials no és d'un camp, i va per toast.
 */
export const Login: React.FC = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
            onChange={(e) => setUsername(e.target.value)}
            required
            className={`${inputClass} p-2!`}
          />
        </div>

        <div className="flex flex-col gap-1.25">
          <label htmlFor="password" className="text-sm font-semibold">
            Contrasenya
          </label>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className={`${inputClass} p-2!`}
          />
        </div>

        <button type="submit" disabled={loading} className={`${primaryButtonClass} mt-2.5`}>
          {loading ? "Entrant..." : "Inicia sessió"}
        </button>
      </form>
    </div>
  );
};
