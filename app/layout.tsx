import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "상세페이지 챗봇",
  description: "제품 정보로 상세페이지 기획·카피·이미지를 만드는 챗봇",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preload" href="/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
