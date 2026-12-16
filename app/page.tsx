import { PhilippinesMap } from "@/components/map/philippines-map";
import { en } from "@/messages/en";

export default function Home() {
  return (
    <div className="flex h-dvh flex-col">
      <header className="px-4 pt-4 pb-2 sm:px-6 sm:pt-5">
        <h1 className="text-balance text-xl font-bold tracking-tight sm:text-2xl">
          {en.app.title}
        </h1>
        <p className="mt-0.5 max-w-prose text-pretty text-sm text-muted-foreground sm:text-base">
          {en.app.tagline}
        </p>
      </header>

      {/* The map is the hero: it takes every pixel the header leaves. */}
      <main className="min-h-0 flex-1 px-2 pb-2 sm:px-4 sm:pb-4">
        <PhilippinesMap className="h-full w-full" />
      </main>
    </div>
  );
}
