import Workspace from "@/components/Workspace";
import { authEnabled } from "@/lib/auth";
import { imageSettingsFromEnv } from "@/lib/images";
import { sheetUrl, sheetsEnabled } from "@/lib/sheets";
import { storageDriver } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "기획전 챗봇" };

// 기획전 페이지 제작: 상세페이지와 따로 (챗봇·작업·작업 목록이 분리됨)
export default function PromoHome() {
  return (
    <Workspace
      kind="promo"
      demoMode={!process.env.ANTHROPIC_API_KEY}
      authEnabled={authEnabled()}
      imageSettings={imageSettingsFromEnv()}
      storage={storageDriver()}
      sheetUrl={sheetsEnabled() ? sheetUrl() : null}
    />
  );
}
