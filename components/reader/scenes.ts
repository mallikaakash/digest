import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { Mark } from "@/lib/annotations";
import { requestJson } from "@/components/api";

export type Scene = {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  revision: number;
};
export type Scenes = Record<number, Scene>;
export type Source = {
  paper: string;
  title: string;
  page: number;
  quote: string;
  image?: string;
  mark?: string;
};
export type Tool =
  "selection" | "freedraw" | "rectangle" | "ellipse" | "arrow" | "text" | "eraser" | "hand";
export type Launch = {
  page: number;
  tool: Tool;
  selected?: string;
  source?: Source;
  insertAt?: [number, number];
  offset?: [number, number];
  scale?: number;
};
export function engine() {
  Object.assign(window, { EXCALIDRAW_ASSET_PATH: "/excalidraw/" });
  return import("@excalidraw/excalidraw");
}
export function readScenes(scope: string) {
  return requestJson<Scenes>("canvases?scope=" + encodeURIComponent(scope), undefined, "GET");
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function preview(scene: Scene) {
  const { getCommonBounds, exportToCanvas, getNonDeletedElements } = await engine();
  const elements = getNonDeletedElements(scene.elements);
  if (!elements.length) return;
  const [x, y, r, b] = getCommonBounds(elements);
  const canvas = await exportToCanvas({
    elements,
    files: scene.files,
    appState: { exportBackground: false },
    exportPadding: 4,
    getDimensions(w: number, h: number) {
      const scale = Math.min(2, 4096 / Math.max(w, h));
      return { width: Math.ceil(w * scale), height: Math.ceil(h * scale), scale };
    },
  });
  return { canvas, x: x - 4, y: y - 4, w: r - x + 8, h: b - y + 8 };
}
export function legacy(m: Mark) {
  return ["Pen", "Box", "Oval", "Arrow"].includes(m.kind);
}
export async function fromLegacy(marks: Mark[]) {
  const { convertToExcalidrawElements } = await engine();
  return marks.filter(legacy).flatMap((m) => {
    const [x, y] = m.points[0],
      [r, b] = m.points.at(-1)!;
    const base = {
      id: m.id,
      strokeColor: m.color,
      roughness: 0,
      strokeWidth: 3,
      customData: { legacy: true },
    };
    return convertToExcalidrawElements(
      [
        m.kind === "Box" || m.kind === "Oval"
          ? {
              ...base,
              type: m.kind === "Box" ? "rectangle" : "ellipse",
              x: Math.min(x, r),
              y: Math.min(y, b),
              width: Math.abs(x - r),
              height: Math.abs(y - b),
            }
          : {
              ...base,
              type: m.kind === "Pen" ? "line" : "arrow",
              x,
              y,
              points: m.points.map(([a, c]) => [a - x, c - y]),
            },
      ],
      { regenerateIds: false },
    );
  });
}
export async function addSource(scene: Scene, source: Source): Promise<Scene> {
  const { convertToExcalidrawElements, getCommonBounds, getDataURL } = await engine();
  const { title, page, paper, quote, mark, image } = source;
  const link =
    location.origin +
    "/papers/" +
    encodeURIComponent(paper) +
    "?page=" +
    page +
    (mark ? "&mark=" + encodeURIComponent(mark) : "");
  const y = scene.elements.length ? getCommonBounds(scene.elements)[3] + 60 : 80;
  const common = {
    x: 80,
    y,
    link,
    customData: { paper, page, mark, title },
    groupIds: [crypto.randomUUID()],
  };
  const files = { ...scene.files };
  const elements = convertToExcalidrawElements([
    {
      ...common,
      type: "text",
      fontFamily: 2,
      fontSize: 18,
      text: [title + " · p. " + page, quote]
        .join("\n")
        .replace(/(.{1,49})(\s+|$)/g, "$1\n")
        .trim(),
    },
  ]);
  if (image) {
    const blob = await (await fetch(image)).blob();
    const bitmap = await createImageBitmap(blob);
    const id = crypto.randomUUID() as BinaryFiles[string]["id"];
    files[id] = {
      id,
      created: Date.now(),
      mimeType: "image/png",
      dataURL: await getDataURL(new File([blob], "figure.png", { type: "image/png" })),
    };
    elements.push(
      ...convertToExcalidrawElements([
        {
          ...common,
          type: "image",
          fileId: id,
          status: "saved",
          width: 460,
          height: (460 * bitmap.height) / bitmap.width,
          y: y + elements[0].height + 10,
        },
      ]),
    );
    bitmap.close();
  }
  return { ...scene, files, elements: [...scene.elements, ...elements] };
}
