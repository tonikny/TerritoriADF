import { inputClass, selectClass } from "@/styles/uiStyles";
import type { AnnouncementFilter } from "./announcementFilters";

/** Controls de la llista de comunicats: cerca per text i filtre de llegits. */
export function AnnouncementFilters({
  filter,
  search,
  onFilterChange,
  onSearchChange,
}: {
  filter: AnnouncementFilter;
  search: string;
  onFilterChange: (filter: AnnouncementFilter) => void;
  onSearchChange: (search: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <input
        type="search"
        aria-label="Cerca comunicats"
        placeholder="Cerca per títol o text"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        className={inputClass}
      />
      <select
        aria-label="Filtre de comunicats"
        value={filter}
        onChange={(event) => onFilterChange(event.target.value as AnnouncementFilter)}
        className={selectClass}
      >
        <option value="all">Tots els comunicats</option>
        <option value="unread">Només els no llegits</option>
      </select>
    </div>
  );
}
