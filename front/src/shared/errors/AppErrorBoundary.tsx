import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

import { reportClientError } from "./clientErrorReporter";

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * L'últim recurs de la interfície: un error de render que arriba fins aquí ha
 * fet caure l'arbre sencer de React. Es queda una pantalla mínima que convida a
 * recarregar i l'error va al monitoratge com a `boundary` (`CLIENT_RENDER_ERROR`),
 * amb la pila traduïda pel backend com qualsevol altre error del navegador.
 *
 * El que cau en un gestor d'esdeveniments o en una promesa no passa per aquí:
 * ho recullen `window.onerror` i `unhandledrejection`
 * (`installClientErrorReporting()`).
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Informar no pot fer caure res més: el reporter no llança mai.
    reportClientError("boundary", error);
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console -- diagnòstic de desenvolupament
      console.error("[app] error de render", error, info.componentStack);
    }
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="map-loading" role="alert">
          Hi ha hagut un error inesperat. Recarrega la pàgina.
        </div>
      );
    }
    return this.props.children;
  }
}
