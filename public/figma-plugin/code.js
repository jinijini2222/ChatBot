// 상세페이지 챗봇 → 피그마 가져오기 플러그인
// 챗봇이 내보낸 레이아웃 트리(JSON)를 오토레이아웃 프레임 · 텍스트 레이어 · 이미지 레이어로 만듭니다.
// 규칙은 챗봇의 lib/design.ts 와 같습니다 (자식 기본 STRETCH, hug = 내용 크기, grow = 남은 공간 채움).

figma.showUI(__html__, { width: 320, height: 240 });

const WEIGHT_STYLES = {
  100: ["Thin"],
  200: ["ExtraLight", "Extra Light", "UltraLight"],
  300: ["Light"],
  400: ["Regular", "Normal"],
  500: ["Medium"],
  600: ["SemiBold", "Semi Bold", "DemiBold"],
  700: ["Bold"],
  800: ["ExtraBold", "Extra Bold", "UltraBold"],
  900: ["Black", "Heavy"],
};
// 한글 글꼴 우선순위: Pretendard (설치되어 있으면) → Noto Sans KR (피그마 기본 제공)
const FAMILIES = ["Pretendard", "Pretendard Variable", "Pretendard JP", "Noto Sans KR", "Inter"];

let fontFamily = null;
let familyStyles = [];
const loaded = {};

async function pickFamily() {
  const fonts = await figma.listAvailableFontsAsync();
  for (const family of FAMILIES) {
    const styles = fonts.filter((f) => f.fontName.family === family).map((f) => f.fontName.style);
    if (styles.length) {
      fontFamily = family;
      familyStyles = styles;
      return;
    }
  }
  throw new Error("사용할 수 있는 한글 글꼴이 없어요.");
}

/** 굵기(100~900)에 가장 가까운 스타일 */
function fontFor(weight) {
  const target = Math.min(900, Math.max(100, Math.round(weight / 100) * 100));
  const order = [target];
  for (let d = 100; d <= 800; d += 100) order.push(target + d, target - d);
  for (const w of order) {
    const names = WEIGHT_STYLES[w] || [];
    for (const name of names) if (familyStyles.indexOf(name) >= 0) return { family: fontFamily, style: name };
  }
  return { family: fontFamily, style: familyStyles[0] };
}

async function loadFont(fontName) {
  const key = fontName.family + "/" + fontName.style;
  if (!loaded[key]) loaded[key] = figma.loadFontAsync(fontName);
  return loaded[key];
}

function hex(color) {
  const h = String(color).replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function solid(color, opacity) {
  return [{ type: "SOLID", color: hex(color), opacity: opacity === undefined ? 1 : opacity }];
}

/** 부모 오토레이아웃 안에서 자리 잡는 방식 */
function placeIn(node, spec, parentSpec) {
  if (!parentSpec) return;
  if (spec.grow) {
    node.layoutGrow = 1;
    node.layoutAlign = parentSpec.direction === "vertical" ? "STRETCH" : "INHERIT";
  } else if (parentSpec.direction === "vertical" && !spec.hug) {
    node.layoutAlign = "STRETCH";
  } else {
    node.layoutAlign = "INHERIT";
  }
}

async function makeText(spec, parentSpec) {
  const font = fontFor(spec.weight);
  await loadFont(font);
  const t = figma.createText();
  t.name = spec.name;
  t.fontName = font;
  t.characters = spec.text || " ";
  t.fontSize = spec.size;
  t.lineHeight = { unit: "PERCENT", value: Math.round(spec.lineHeight * 100) };
  t.letterSpacing = { unit: "PERCENT", value: Math.round(spec.letterSpacing * 1000) / 10 };
  t.textAlignHorizontal = spec.align === "center" ? "CENTER" : "LEFT";
  t.fills = solid(spec.color);
  if (spec.opacity !== undefined) t.opacity = spec.opacity;
  t.textAutoResize = spec.hug ? "WIDTH_AND_HEIGHT" : "HEIGHT";
  return t;
}

async function makeImage(spec, width) {
  const ratio = spec.image ? spec.image.width / spec.image.height : spec.aspect;
  const height = Math.round(width / ratio);
  if (spec.image) {
    const rect = figma.createRectangle();
    rect.name = spec.name;
    rect.resize(width, height);
    rect.cornerRadius = spec.radius || 0;
    const image = figma.createImage(figma.base64Decode(spec.image.data));
    rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: "FILL" }];
    return rect;
  }
  // 자리표시: 배경 프레임 + 가운데 안내 글자
  const box = figma.createFrame();
  box.name = spec.name + " (자리표시)";
  box.resize(width, height);
  box.cornerRadius = spec.radius || 0;
  box.fills = solid(spec.fill);
  box.layoutMode = "VERTICAL";
  box.primaryAxisSizingMode = "FIXED";
  box.counterAxisSizingMode = "FIXED";
  box.primaryAxisAlignItems = "CENTER";
  box.counterAxisAlignItems = "CENTER";
  const pad = spec.labelSize * 2;
  box.paddingTop = box.paddingBottom = box.paddingLeft = box.paddingRight = pad;
  const label = await makeText(
    { name: spec.name + " / 안내", text: spec.label, size: spec.labelSize, weight: 400, color: spec.labelColor, lineHeight: 1.6, letterSpacing: 0, align: "center" },
    null,
  );
  box.appendChild(label);
  label.layoutAlign = "STRETCH";
  label.textAutoResize = "HEIGHT";
  return box;
}

/** spec을 그리고, 이 노드의 폭(width)을 기준으로 자식 이미지 크기를 정합니다 */
async function build(spec, width, parentSpec) {
  if (spec.type === "text") return makeText(spec, parentSpec);
  if (spec.type === "image") return makeImage(spec, spec.fixedWidth || width);

  const f = figma.createFrame();
  f.name = spec.name;
  f.layoutMode = spec.direction === "vertical" ? "VERTICAL" : "HORIZONTAL";
  if (spec.wrap) {
    f.layoutWrap = "WRAP";
    f.counterAxisSpacing = spec.gap;
  }
  f.itemSpacing = spec.gap;
  f.paddingTop = spec.padding[0];
  f.paddingRight = spec.padding[1];
  f.paddingBottom = spec.padding[2];
  f.paddingLeft = spec.padding[3];
  f.fills = spec.fill ? solid(spec.fill) : [];
  f.clipsContent = false;
  if (spec.radius) f.cornerRadius = spec.radius;
  if (spec.topLine) {
    f.strokes = solid(spec.topLine);
    f.strokeAlign = "INSIDE";
    f.strokeTopWeight = 1;
    f.strokeRightWeight = 0;
    f.strokeBottomWeight = 0;
    f.strokeLeftWeight = 0;
  }
  // 교차축 / 주축 정렬
  if (spec.direction === "vertical") {
    f.counterAxisAlignItems = spec.align === "center" ? "CENTER" : "MIN";
    f.primaryAxisAlignItems = "MIN";
  } else {
    f.counterAxisAlignItems = spec.align === "center" ? "CENTER" : "MIN";
    f.primaryAxisAlignItems = spec.justify === "center" ? "CENTER" : "MIN";
  }

  const inner = Math.max(1, width - spec.padding[1] - spec.padding[3]);
  for (const childSpec of spec.children) {
    const child = await build(childSpec, inner, spec);
    f.appendChild(child);
    placeIn(child, childSpec, spec);
  }

  // 크기: 세로 길이는 내용에 맞춤. 폭은 hug면 내용, 아니면 고정 폭
  if (spec.hug) {
    f.primaryAxisSizingMode = "AUTO";
    f.counterAxisSizingMode = "AUTO";
  } else if (spec.direction === "vertical") {
    f.resize(width, Math.max(1, f.height));
    f.counterAxisSizingMode = "FIXED";
    f.primaryAxisSizingMode = "AUTO";
  } else {
    f.resize(width, Math.max(1, f.height));
    f.primaryAxisSizingMode = "FIXED";
    f.counterAxisSizingMode = "AUTO";
  }
  return f;
}

figma.ui.onmessage = async (msg) => {
  if (msg.type !== "import") return;
  try {
    const data = msg.data;
    if (!data || data.kind !== "detail-page-chatbot" || !data.root) throw new Error("상세페이지 챗봇 파일이 아니에요.");
    await pickFamily();
    const page = figma.currentPage;
    const frame = await build(data.root, data.width, null);
    frame.name = data.name || frame.name;
    // 기존 프레임 오른쪽에 놓기
    let x = 0;
    for (const n of page.children) x = Math.max(x, n.x + n.width + 200);
    frame.x = x;
    frame.y = 0;
    page.appendChild(frame);
    page.selection = [frame];
    figma.viewport.scrollAndZoomIntoView([frame]);
    const note = fontFamily.indexOf("Pretendard") === 0 ? "" : " (Pretendard가 설치되어 있지 않아 " + fontFamily + "로 만들었어요)";
    figma.ui.postMessage({ type: "done", text: "완료! '" + frame.name + "' 프레임을 만들었어요." + note });
    figma.notify("상세페이지를 가져왔어요" + note);
  } catch (err) {
    figma.ui.postMessage({ type: "error", text: "가져오지 못했어요: " + (err && err.message ? err.message : String(err)) });
  }
};
