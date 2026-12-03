import { Fragment } from "react";

// 챗봇 답변용 최소 마크다운 렌더러: 제목(###), 목록(-, 1.), 인용(>), **굵게**.
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\[자료 필요[^\]]*\])/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("[자료 필요"))
      return (
        <span key={i} className="rounded bg-amber-100 px-1 text-amber-800">
          {part}
        </span>
      );
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const h = line.match(/^#{1,4}\s+(.*)/);
        if (h) return <p key={i} className="pt-1 font-bold">{inline(h[1])}</p>;
        const ul = line.match(/^\s*[-*]\s+(.*)/);
        if (ul)
          return (
            <p key={i} className="pl-4 -indent-3">
              • {inline(ul[1])}
            </p>
          );
        const ol = line.match(/^\s*(\d+)\.\s+(.*)/);
        if (ol)
          return (
            <p key={i} className="pl-4 -indent-4">
              {ol[1]}. {inline(ol[2])}
            </p>
          );
        const q = line.match(/^>\s?(.*)/);
        if (q)
          return (
            <p key={i} className="border-l-2 border-gray-300 pl-3 text-gray-500">
              {inline(q[1])}
            </p>
          );
        return <p key={i}>{inline(line)}</p>;
      })}
    </div>
  );
}
