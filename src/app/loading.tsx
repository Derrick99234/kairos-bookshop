export default function RootLoading() {
  return (
    <main className="bg-page min-h-[60vh] grid place-items-center" role="status" aria-label="Loading">
      <span className="material-symbols-outlined text-[40px] text-primary animate-spin">progress_activity</span>
    </main>
  );
}
