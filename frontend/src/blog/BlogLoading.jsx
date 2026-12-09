import { LoadingSkeleton, Shimmer } from '../components/common/LoadingSkeleton';

export function BlogCardsSkeleton({ count, className, label = 'Loading blog articles' }) {
  return (
    <LoadingSkeleton label={label} className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-2.5">
          <Shimmer variant="media" className="aspect-[16/10] w-full rounded-xl" />
          <Shimmer className="mt-3.5 h-5 w-11/12" />
          <Shimmer className="h-5 w-2/3" />
          <Shimmer className="h-4 w-1/2" />
          <Shimmer className="h-12 w-full" />
        </div>
      ))}
    </LoadingSkeleton>
  );
}

export function BlogArticleSkeleton() {
  return (
    <LoadingSkeleton label="Loading article" className="mx-auto max-w-[1180px] px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <Shimmer className="mb-6 h-4 w-40" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8 xl:col-span-9">
          <Shimmer className="h-6 w-28 rounded-full" />
          <Shimmer className="h-9 w-full" />
          <Shimmer className="h-8 w-2/3" />
          <Shimmer className="h-6 w-64 max-w-full" />
          <Shimmer variant="media" className="mt-6 aspect-[16/8.5] w-full rounded-xl sm:aspect-[16/7.5]" />
          <Shimmer className="mt-7 h-16 w-full rounded-xl" />
        </div>
        <div className="space-y-6 lg:col-span-4 xl:col-span-3">
          <Shimmer className="h-16 w-full rounded-xl" />
          <Shimmer className="h-44 w-full rounded-xl" />
          <Shimmer className="h-60 w-full rounded-xl" />
        </div>
      </div>
    </LoadingSkeleton>
  );
}
