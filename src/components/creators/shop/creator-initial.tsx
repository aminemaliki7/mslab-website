/** First letter of the creator's name (no photo is shown until avatars are reviewed). */
export function CreatorInitial({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={
        large
          ? "bg-sand-200 text-fg grid size-20 shrink-0 place-items-center rounded-full text-3xl font-semibold"
          : "bg-sand-200 text-fg grid size-12 shrink-0 place-items-center rounded-full text-lg font-semibold"
      }
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? "·"}
    </span>
  );
}
