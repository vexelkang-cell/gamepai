import type { FilterDefinition, FilterId } from '../types/species';
import { HABITAT_FILTERS, TAXONOMY_FILTERS } from '../utils/catalog';

interface FilterBarProps {
  activeFilter: FilterId;
  onSelect: (filter: FilterId) => void;
}

function FilterButton({
  filter,
  isActive,
  onSelect,
}: {
  filter: FilterDefinition;
  isActive: boolean;
  onSelect: (id: FilterId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(filter.id)}
      aria-pressed={isActive}
      className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a] ${
        isActive
          ? 'bg-[#1b5e3a] text-white'
          : 'bg-transparent text-[#3d413b] hover:bg-[#ebf2ed] hover:text-[#14482c]'
      }`}
    >
      {filter.label}
    </button>
  );
}

export function FilterBar({ activeFilter, onSelect }: FilterBarProps) {
  return (
    <nav
      aria-label="Filter kelompok hewan"
      className="no-scrollbar -mx-4 flex items-center gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-col sm:gap-1.5 sm:overflow-visible sm:px-0"
    >
      <div className="flex shrink-0 items-center gap-1 sm:flex-wrap sm:justify-center">
        {TAXONOMY_FILTERS.map((filter) => (
          <FilterButton
            key={filter.id}
            filter={filter}
            isActive={activeFilter === filter.id}
            onSelect={onSelect}
          />
        ))}
      </div>

      <span
        className="mx-1 h-5 w-px shrink-0 bg-[#dcd8ce] sm:hidden"
        aria-hidden="true"
      />

      <div className="flex shrink-0 items-center gap-1 sm:flex-wrap sm:justify-center">
        {HABITAT_FILTERS.map((filter) => (
          <FilterButton
            key={filter.id}
            filter={filter}
            isActive={activeFilter === filter.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </nav>
  );
}
