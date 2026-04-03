import dynamic from "next/dynamic";

// Three.js must be client-only (no SSR)
const SimulationScene = dynamic(() => import("@/components/SimulationScene"), { ssr: false });

export default function SimulationPage() {
  return <SimulationScene />;
}
