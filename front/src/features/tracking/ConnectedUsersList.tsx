import { timeAgo } from "@/utils/timeAgo";

/** Usuaris amb posició recent; clicar-ne un centra el mapa. */
export function ConnectedUsersList({
  users,
  onCenter,
}: {
  users: { username: string; ts: number }[];
  onCenter: (username: string) => void;
}) {
  return (
    <div className="rounded-lg border border-soft overflow-hidden">
      {users.length === 0 ? (
        <p className="m-0 px-3 py-2 text-sm text-muted">Cap usuari actiu ara mateix.</p>
      ) : (
        <ul className="m-0 p-0 list-none divide-y divide-soft">
          {users.map((p) => (
            <li key={p.username}>
              <button
                type="button"
                onClick={() => onCenter(p.username)}
                className="flex w-full justify-between items-center px-3 py-2.5 cursor-pointer border-0 bg-transparent text-left hover:bg-soft"
                title="Centra el mapa en aquesta posició"
              >
                <span className="text-sm font-medium text-ink">{p.username}</span>
                <span className="text-sm text-muted">{timeAgo(p.ts)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
