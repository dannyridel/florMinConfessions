export default function PreviewMedia({ kind, title }: { kind: "video" | "song"; title: string }) {
  return (
    <div
      className={`${kind === "video" ? "aspect-video" : "min-h-[152px] mt-5"} flex flex-col items-center justify-center gap-3 rounded-xl border border-violet-200/15 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,.2),transparent_75%)] p-6 text-center`}
    >
      <span aria-hidden="true" className="text-3xl text-cyan-100">
        {kind === "video" ? "▷" : "♫"}
      </span>
      <p className="text-sm text-violet-100/80">{title}</p>
      <p className="text-xs text-violet-100/45">Sample {kind} · no external media loaded</p>
    </div>
  );
}
