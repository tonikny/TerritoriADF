import { useEffect, useState } from "react";

import { useAdf } from "@/contexts/AdfContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { formatAge, getLastSync } from "@/utils/offlineData";

/**
 * Avís discret quan l'app funciona amb dades emmagatzemades: recorda que el que
 * es veu no és l'estat actual del servidor i des de quan és així.
 */
export function OfflineNotice() {
  const online = useOnlineStatus();
  const { activeAdf } = useAdf();
  const [, setTick] = useState(0);

  // Mentre l'avís és visible es repinta cada minut perquè l'antiguitat no es quedi congelada.
  useEffect(() => {
    if (online) {
      return;
    }
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [online]);

  if (online) {
    return null;
  }

  const lastSync = activeAdf ? getLastSync(activeAdf.id) : null;

  return (
    <div className="absolute bottom-15 left-1/2 -translate-x-1/2 max-w-[90%] bg-accent/95 text-ink px-4 py-2 rounded-lg z-990 shadow-control text-sm text-center pointer-events-none">
      Sense connexió · {lastSync ? `dades de ${formatAge(lastSync)}` : "dades emmagatzemades"}
    </div>
  );
}
