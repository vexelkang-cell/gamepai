interface SpeciesSkeletonProps {
  count?: number;
}

export function SpeciesSkeleton({ count = 10 }: SpeciesSkeletonProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col overflow-hidden rounded-xl border border-[#e4e1d8] bg-white"
          aria-hidden="true"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-[#eceae2]" />
          <div className="flex flex-col gap-2 px-3 py-3 sm:px-3.5 sm:py-3.5">
            <div className="h-4 w-3/4 animate-pulse rounded bg-[#e8e6dd]" />
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#eceae2]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[#f0eee7]" />
          </div>
        </div>
      ))}
    </>
  );
}
