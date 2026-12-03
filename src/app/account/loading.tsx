export default function AccountLoading() {
  return (
    <main className="bg-page min-h-[70vh]">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-8 lg:pt-10 pb-24 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 animate-pulse">
        <div className="hidden lg:flex flex-col gap-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-11 rounded-xl bg-tint-2" />)}</div>
        <div className="flex flex-col gap-4"><div className="h-10 w-64 rounded bg-tint-2" /><div className="h-64 rounded-[20px] bg-tint-2" /></div>
      </div>
    </main>
  );
}
