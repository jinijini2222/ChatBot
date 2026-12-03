import Workspace from "@/components/Workspace";
import { authEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function Home() {
  return <Workspace demoMode={!process.env.ANTHROPIC_API_KEY} authEnabled={authEnabled()} />;
}
