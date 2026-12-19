import Link from "next/link";
export default function About(){return <main className="mx-auto h-dvh max-w-2xl space-y-4 overflow-y-auto p-6 text-sm leading-6">
  <Link href="/ph-stats-map/public" className="underline">← Back to the map</Link><h1 className="text-2xl font-semibold">About this map</h1>
  <p>Describe a statistic and an AI workflow looks for published provincial figures, prioritising official Philippine sources such as the PSA and COMELEC, then colours the map with the result.</p>
  <h2 className="font-semibold">Data policy</h2><p>Figures are never estimated or filled in. A province with no published figure is shown as unavailable (hatched), which is different from a real value of zero. Every dataset states its source and reference year; check the original source before relying on a number.</p>
  <h2 className="font-semibold">Boundaries</h2><p>The map uses 81 provinces, including Metropolitan Manila as one area, Compostela Valley (now Davao de Oro) and an undivided Maguindanao. Newer boundaries may be merged into their former provinces.</p></main>}
