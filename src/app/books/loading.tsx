export default function BooksLoading() {
  return (
    <main className="bg-page">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-6 lg:pt-10 pb-24 animate-pulse">
        <div className="h-11 w-52 rounded-lg bg-tint-2 mb-8" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-7 lg:gap-x-6 lg:gap-y-10">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <div className="aspect-[3/4] rounded-xl bg-tint-2" />
              <div className="h-3 w-16 rounded bg-tint-2" /><div className="h-4 w-36 rounded bg-tint-2" /><div className="h-4 w-20 rounded bg-tint-2" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
