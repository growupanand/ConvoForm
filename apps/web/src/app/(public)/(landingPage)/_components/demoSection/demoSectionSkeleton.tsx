import Spinner from "@/components/common/spinner";

export const DemoSectionSkeleton = () => {
  return (
    <div className="flex h-full min-h-[640px] items-center justify-center">
      <Spinner size="lg" label="Initializing Demo" labelClassName="text-xl" />
    </div>
  );
};
