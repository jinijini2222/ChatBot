import Workspace from "@/components/Workspace";
import { authEnabled } from "@/lib/auth";
import { imageSettingsFromEnv } from "@/lib/images";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <Workspace demoMode={!process.env.ANTHROPIC_API_KEY} authEnabled={authEnabled()} imageSettings={imageSettingsFromEnv()} />
  );
}
