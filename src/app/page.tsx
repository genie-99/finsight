import { Landing } from "@/components/landing/landing";
import { isServiceOpen } from "@/services/config";

export const dynamic = "force-dynamic";

export default function Home() {
  return <Landing open={isServiceOpen()} />;
}
