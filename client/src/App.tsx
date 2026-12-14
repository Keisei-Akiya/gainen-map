import {
useCallback,
useEffect,
useMemo,
useRef,
useState,
type PointerEvent as ReactPointerEvent,
type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OneScreen } from "@hatch/space-sdk/client";
import {
ArrowLeftRight,
Check,
ChevronDown,
Copy,
Download,
Layers,
Link2,
List,
Maximize,
Network,
Pencil,
Plus,
Redo2,
Search,
Share,
Sparkles,
Trash2,
Undo2,
X,
ZoomIn,
ZoomOut,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
COLOR_KEYS,
RELATION_PRESETS,
exampleMap,
exportJson,
exportMarkdown,
exportText,
exportTurtle,
paletteOf,
parseImportedJson,
spotNear,
tidyLayout,
uid,
type ConceptEdge,
type ConceptNode,
type MapData,
} from "./graph";

type MapSummary = ApiResponse<typeof api, "listMaps">["maps"][number];

export function App() {
  const queryClient = useQueryClient();
  const mapsQuery = useQuery({
    queryKey: ["maps"],
    queryFn: () => api.listMaps({}),
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const maps = mapsQuery.data?.maps ?? [];
  const activeId =
    selectedId !== null && maps.some((m) => m.id === selectedId)
      ? selectedId
      : (maps[0]?.id ?? null);

  const mapQuery = useQuery({
    queryKey: ["map", activeId],
    queryFn: () => api.getMap({ id: activeId ?? 0 }),
    enabled: activeId !== null,
  });

  const createMap = useMutation({
    mutationFn: (args: { title: string; data: MapData }) => api.createMap(args),
    onError: () => {},
    onSuccess: async (result) => {
      setSelectedId(result.id);
      await queryClient.invalidateQueries({ queryKey: ["maps"] });
    },
  });
  const deleteMap = useMutation({
    mutationFn: (id: number) => api.deleteMap({ id }),
    onError: () => {},
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["maps"] });
    },
  });

  const handleCreate = useCallback(
    async (title: string, data: MapData) => {
      await createMap.mutateAsync({ title, data });
    },
    [createMap],
  );
  const handleDelete = useCallback(
    async (id: number) => {
      if (id === activeId) {
        const fallback = maps.find((m) => m.id !== id);
        setSelectedId(fallback?.id ?? null);
      }
      await deleteMap.mutateAsync(id);
    },
    [activeId, deleteMap, maps],
  );

  if (mapsQuery.isPending) {
    return (
      <OneScreen maxWidth="72rem" className="dot-grid text-[var(--text)]">
        <OneScreen.Fill className="flex items-center justify-center">
          <p className="text-[var(--dim)]">読み込んでいます…</p>
        </OneScreen.Fill>
      </OneScreen>
    );
  }

  if (mapsQuery.error) {
    return (
      <OneScreen maxWidth="72rem" className="dot-grid text-[var(--text)]">
        <OneScreen.Fill className="flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p>マップを読み込めませんでした。</p>
          <button
            type="button"
            onClick={() => void mapsQuery.refetch()}
            className="rounded-full bg-[var(--ink)] px-5 py-2.5 font-semibold text-[var(--bg)]"
          >
            もう一度試す
          </button>
        </OneScreen.Fill>
      </OneScreen>
    );
  }

  if (maps.length === 0) {
    return <Welcome onCreate={handleCreate} creating={createMap.isPending} />;
  }

  const loaded = mapQuery.data?.map;
  if (activeId === null || !loaded || loaded.id !== activeId) {
    return (
      <OneScreen maxWidth="72rem" className="dot-grid text-[var(--text)]">
        <OneScreen.Fill className="flex items-center justify-center">
          <p className="text-[var(--dim)]">
            {mapQuery.error ? "マップを開けませんでした。" : "開いています…"}
          </p>
        </OneScreen.Fill>
      </OneScreen>
    );
  }

  return (
    <Editor
      key={loaded.id}
      mapId={loaded.id}
      initialTitle={loaded.title}
      initialData={loaded.data}
      maps={maps}
      onSelectMap={setSelectedId}
      onCreateMap={handleCreate}
      onDeleteMap={handleDelete}
    />
  );
}

function Welcome({
  onCreate,
  creating,
}: {
  onCreate: (title: string, data: MapData) => Promise<void>;
  creating: boolean;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  const start = async (withExample: boolean) => {
    setError("");
    try {
      if (withExample) {
        await onCreate("例：生物の分類", exampleMap());
      } else {
        await onCreate(title.trim() || "わたしの概念マップ", { nodes: [], edges: [] });
      }
    } catch {
      setError("作成できませんでした。もう一度試してください。");
    }
  };

  return (
    <OneScreen maxWidth="72rem" className="dot-grid text-[var(--text)]">
      <OneScreen.Fill scroll className="flex items-center justify-center px-5 py-8">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-end gap-2" aria-hidden="true">
            <span className="rounded-full bg-[#26365c] px-4 py-2 font-bold text-white">概念</span>
            <span className="pb-1 text-sm font-semibold text-[var(--dim)]">— の一種である →</span>
            <span className="rounded-full bg-[#0e9594] px-4 py-2 font-bold text-white">上位概念</span>
          </div>
          <h1 className="text-3xl font-bold leading-tight">
            思いついた概念を置いて、
            <br />
            線でつなぐ。
          </h1>
          <p className="mt-3 leading-relaxed text-[var(--dim)]">
            概念をタップで置き、関係に名前を付けてつなぐだけの軽いオントロジー作りです。
            書いたものは自動で保存され、テキストやTurtle形式で書き出せます。
          </p>
          <label htmlFor="welcome-title" className="mt-7 block text-sm font-semibold">
            マップのテーマ
          </label>
          <input
            id="welcome-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例：生物の分類、仕事の用語集"
            maxLength={80}
            className="mt-2 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 outline-none focus:border-[var(--accent)]"
          />
          {error && (
            <p role="alert" className="mt-2 text-sm font-semibold text-[var(--accent)]">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={creating}
            onClick={() => void start(false)}
            className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 text-lg font-bold text-white shadow-lg disabled:opacity-50"
          >
            空のマップではじめる
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() => void start(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] py-3 font-bold disabled:opacity-50"
          >
            <Sparkles size={18} aria-hidden="true" />
            例のマップで試す
          </button>
        </div>
      </OneScreen.Fill>
    </OneScreen>
  );
}

/* ---------------------------------- shared bits ---------------------------------- */

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="閉じる"
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />
      <div
        role="dialog"
        aria-label={title}
        className="sheet-up relative flex max-h-[86%] w-full max-w-lg flex-col rounded-t-3xl bg-[var(--surface)] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface2)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-safe-offset-5 pt-2">{children}</div>
      </div>
    </div>
  );
}

function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="色">
      {COLOR_KEYS.map((key) => {
        const palette = paletteOf(key);
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            aria-label={`色：${palette.name}`}
            aria-pressed={selected}
            onClick={() => onChange(key)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white"
            style={{
              backgroundColor: palette.bg,
              outline: selected ? "3px solid var(--accent)" : "none",
              outlineOffset: 2,
            }}
          >
            {selected && <Check size={18} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

const inputClass =
  "w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3 outline-none focus:border-[var(--accent)]";
const primaryBtn =
  "w-full rounded-full bg-[var(--accent)] py-3.5 text-base font-bold text-white shadow disabled:opacity-50";
const ghostBtn =
  "rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-bold disabled:opacity-50";

/* ---------------------------------- editor ---------------------------------- */

type SheetState =
  | { kind: "add"; x: number; y: number }
  | { kind: "related"; parentId: string }
  | { kind: "editNode"; id: string }
  | { kind: "connectLabel"; from: string; to: string }
  | { kind: "editEdge"; id: string }
  | { kind: "list" }
  | { kind: "export" }
  | { kind: "maps" }
  | { kind: "rename" }
  | null;

interface Viewport {
  x: number;
  y: number;
  k: number;
}

interface Snapshot {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

type Gesture =
  | { type: "pan"; startX: number; startY: number; view: Viewport; moved: boolean; at: number }
  | {
      type: "node";
      id: string;
      startX: number;
      startY: number;
      nodeX: number;
      nodeY: number;
      moved: boolean;
      snapshot: Snapshot;
    }
  | {
      type: "pinch";
      dist: number;
      midX: number;
      midY: number;
      view: Viewport;
    }
  | { type: "dead" };

function Editor({
  mapId,
  initialTitle,
  initialData,
  maps,
  onSelectMap,
  onCreateMap,
  onDeleteMap,
}: {
  mapId: number;
  initialTitle: string;
  initialData: MapData;
  maps: MapSummary[];
  onSelectMap: (id: number) => void;
  onCreateMap: (title: string, data: MapData) => Promise<void>;
  onDeleteMap: (id: number) => Promise<void>;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [nodes, setNodes] = useState<ConceptNode[]>(initialData.nodes);
  const [edges, setEdges] = useState<ConceptEdge[]>(initialData.edges);
  const [view, setView] = useState<Viewport>({ x: 0, y: 0, k: 1 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [undoStack, setUndoStack] = useState<Snapshot[]>([]);
  const [redoStack, setRedoStack] = useState<Snapshot[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<Gesture | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const fittedRef = useRef(false);
  const noticeTimer = useRef<number | undefined>(undefined);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selected = selectedId ? (nodeById.get(selectedId) ?? null) : null;
  const selectedEdge = selectedEdgeId
    ? (edges.find((e) => e.id === selectedEdgeId) ?? null)
    : null;
  const connectFrom = connectFromId ? (nodeById.get(connectFromId) ?? null) : null;

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3200);
  }, []);

  /* ---- autosave ---- */
  const saveMutation = useMutation({
    mutationFn: (args: { title: string; data: MapData }) =>
      api.saveMap({ id: mapId, title: args.title, data: args.data }),
    onError: () => setSaveState("error"),
    onSuccess: () => setSaveState("saved"),
  });
  const saveRef = useRef(saveMutation.mutate);
  saveRef.current = saveMutation.mutate;
  const firstSaveRef = useRef(true);
  useEffect(() => {
    if (firstSaveRef.current) {
      firstSaveRef.current = false;
      return;
    }
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      saveRef.current({ title: title.trim() || initialTitle, data: { nodes, edges } });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [nodes, edges, title, initialTitle]);

  /* ---- history ---- */
  const pushHistory = useCallback(
    (snapshot?: Snapshot) => {
      setUndoStack((stack) => [...stack.slice(-49), snapshot ?? { nodes, edges }]);
      setRedoStack([]);
    },
    [nodes, edges],
  );
  const undo = () => {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    setRedoStack((stack) => [...stack, { nodes, edges }]);
    setUndoStack((stack) => stack.slice(0, -1));
    setNodes(previous.nodes);
    setEdges(previous.edges);
    setSelectedId(null);
    setSelectedEdgeId(null);
  };
  const redo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((stack) => [...stack, { nodes, edges }]);
    setRedoStack((stack) => stack.slice(0, -1));
    setNodes(next.nodes);
    setEdges(next.edges);
    setSelectedId(null);
    setSelectedEdgeId(null);
  };

  /* ---- viewport helpers ---- */
  const containerSize = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { w: rect?.width ?? 360, h: rect?.height ?? 560, left: rect?.left ?? 0, top: rect?.top ?? 0 };
  };
  const fitView = useCallback(
    (targetNodes: ConceptNode[] = nodes) => {
      const { w, h } = containerSize();
      if (targetNodes.length === 0) {
        setView({ x: w / 2, y: h / 2, k: 1 });
        return;
      }
      const xs = targetNodes.map((n) => n.x);
      const ys = targetNodes.map((n) => n.y);
      const minX = Math.min(...xs) - 92;
      const maxX = Math.max(...xs) + 92;
      const minY = Math.min(...ys) - 76;
      const maxY = Math.max(...ys) + 76;
      const k = Math.min(Math.max(Math.min(w / (maxX - minX), h / (maxY - minY)), 0.3), 1.15);
      setView({
        k,
        x: w / 2 - ((minX + maxX) / 2) * k,
        y: h / 2 - ((minY + maxY) / 2) * k,
      });
    },
    [nodes],
  );
  useEffect(() => {
    if (fittedRef.current) return;
    fittedRef.current = true;
    fitView(initialData.nodes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const centerOn = (node: ConceptNode) => {
    const { w, h } = containerSize();
    setView((v) => ({ ...v, x: w / 2 - node.x * v.k, y: h / 2 - node.y * v.k }));
  };
  const zoomBy = (factor: number) => {
    const { w, h } = containerSize();
    setView((v) => {
      const k = Math.min(Math.max(v.k * factor, 0.3), 2.4);
      const wx = (w / 2 - v.x) / v.k;
      const wy = (h / 2 - v.y) / v.k;
      return { k, x: w / 2 - wx * k, y: h / 2 - wy * k };
    });
  };

  // Wheel zoom (desktop trackpads/mice); touch pinch is handled below.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      setView((v) => {
        const k = Math.min(Math.max(v.k * Math.exp(-event.deltaY * 0.0016), 0.3), 2.4);
        const wx = (px - v.x) / v.k;
        const wy = (py - v.y) / v.k;
        return { k, x: px - wx * k, y: py - wy * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  /* ---- graph mutations ---- */
  const addNode = (label: string, color: string, note: string, x: number, y: number) => {
    pushHistory();
    const node: ConceptNode = { id: uid(), label, color, note, x, y };
    setNodes((prev) => [...prev, node]);
    setSelectedId(node.id);
    setSelectedEdgeId(null);
    return node;
  };
  const addRelated = (
    parent: ConceptNode,
    label: string,
    color: string,
    relationLabel: string,
    dir: "newToParent" | "parentToNew",
  ) => {
    pushHistory();
    const spot = spotNear(parent, nodes);
    const node: ConceptNode = { id: uid(), label, color, note: "", x: spot.x, y: spot.y };
    const edge: ConceptEdge =
      dir === "newToParent"
        ? { id: uid(), from: node.id, to: parent.id, label: relationLabel }
        : { id: uid(), from: parent.id, to: node.id, label: relationLabel };
    setNodes((prev) => [...prev, node]);
    setEdges((prev) => [...prev, edge]);
    setSelectedId(node.id);
    setSelectedEdgeId(null);
  };
  const connectNodes = (from: string, to: string, label: string) => {
    if (edges.some((e) => e.from === from && e.to === to && e.label === label)) {
      showNotice("同じ関係がすでにあります。");
      return;
    }
    pushHistory();
    setEdges((prev) => [...prev, { id: uid(), from, to, label }]);
    showNotice("つなぎました。");
  };
  const deleteNode = (id: string) => {
    pushHistory();
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id));
    setSelectedId(null);
    showNotice("削除しました。↩で戻せます。");
  };
  const deleteEdge = (id: string) => {
    pushHistory();
    setEdges((prev) => prev.filter((e) => e.id !== id));
    setSelectedEdgeId(null);
    showNotice("関係を削除しました。");
  };
  const tidy = () => {
    if (nodes.length < 2) {
      showNotice("概念が2つ以上あると整列できます。");
      return;
    }
    pushHistory();
    const laid = tidyLayout({ nodes, edges });
    setNodes(laid);
    window.setTimeout(() => fitView(laid), 30);
    showNotice("整列しました。");
  };

  /* ---- pointer gestures ---- */
  const localPoint = (event: ReactPointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    return {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    };
  };
  const toWorld = (px: number, py: number) => ({
    x: (px - view.x) / view.k,
    y: (py - view.y) / view.k,
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = localPoint(event);
    pointersRef.current.set(event.pointerId, point);
    containerRef.current?.setPointerCapture(event.pointerId);

    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (a && b) {
        gestureRef.current = {
          type: "pinch",
          dist: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          view,
        };
      }
      return;
    }
    if (pointersRef.current.size > 2) return;

    const target = event.target as HTMLElement;
    const nodeEl = target.closest<HTMLElement>("[data-node-id]");
    const edgeEl = target.closest<HTMLElement>("[data-edge-id]");

    if (nodeEl?.dataset.nodeId) {
      const id = nodeEl.dataset.nodeId;
      if (connectFromId && id !== connectFromId) {
        const from = connectFromId;
        setConnectFromId(null);
        gestureRef.current = { type: "dead" };
        setSheet({ kind: "connectLabel", from, to: id });
        return;
      }
      const node = nodeById.get(id);
      if (!node) return;
      setSelectedId(id);
      setSelectedEdgeId(null);
      gestureRef.current = {
        type: "node",
        id,
        startX: point.x,
        startY: point.y,
        nodeX: node.x,
        nodeY: node.y,
        moved: false,
        snapshot: { nodes, edges },
      };
      return;
    }
    if (edgeEl?.dataset.edgeId) {
      setSelectedEdgeId(edgeEl.dataset.edgeId);
      setSelectedId(null);
      gestureRef.current = { type: "dead" };
      return;
    }
    gestureRef.current = {
      type: "pan",
      startX: point.x,
      startY: point.y,
      view,
      moved: false,
      at: Date.now(),
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    const point = localPoint(event);
    pointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.type === "pinch" && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (!a || !b) return;
      const dist = Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const k = Math.min(Math.max(gesture.view.k * (dist / gesture.dist), 0.3), 2.4);
      const wx = (gesture.midX - gesture.view.x) / gesture.view.k;
      const wy = (gesture.midY - gesture.view.y) / gesture.view.k;
      setView({ k, x: midX - wx * k, y: midY - wy * k });
      return;
    }
    if (gesture.type === "pan") {
      const dx = point.x - gesture.startX;
      const dy = point.y - gesture.startY;
      if (Math.hypot(dx, dy) > 6) gesture.moved = true;
      if (gesture.moved) {
        setView({ ...gesture.view, x: gesture.view.x + dx, y: gesture.view.y + dy });
      }
      return;
    }
    if (gesture.type === "node") {
      const dx = (point.x - gesture.startX) / view.k;
      const dy = (point.y - gesture.startY) / view.k;
      if (!gesture.moved && Math.hypot(point.x - gesture.startX, point.y - gesture.startY) > 7) {
        gesture.moved = true;
        pushHistory(gesture.snapshot);
      }
      if (gesture.moved) {
        setNodes((prev) =>
          prev.map((n) =>
            n.id === gesture.id ? { ...n, x: gesture.nodeX + dx, y: gesture.nodeY + dy } : n,
          ),
        );
      }
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = localPoint(event);
    pointersRef.current.delete(event.pointerId);
    const gesture = gestureRef.current;
    if (pointersRef.current.size > 0) {
      // One finger remains after a pinch: wait for it to lift, don't jump.
      if (gesture?.type === "pinch") gestureRef.current = { type: "dead" };
      return;
    }
    gestureRef.current = null;
    if (gesture?.type === "pan" && !gesture.moved && Date.now() - gesture.at < 400) {
      const now = Date.now();
      const last = lastTapRef.current;
      if (last && now - last.at < 380 && Math.hypot(point.x - last.x, point.y - last.y) < 44) {
        lastTapRef.current = null;
        const world = toWorld(point.x, point.y);
        setSheet({ kind: "add", x: world.x, y: world.y });
      } else {
        lastTapRef.current = { at: now, x: point.x, y: point.y };
        setSelectedId(null);
        setSelectedEdgeId(null);
        if (connectFromId) setConnectFromId(null);
      }
    }
  };

  const openAddAtCenter = () => {
    const { w, h } = containerSize();
    const offset = (nodes.length % 5) * 36 - 72;
    const world = toWorld(w / 2 + offset, h / 2 + offset * 0.6);
    setSheet({ kind: "add", x: world.x, y: world.y });
  };

  return (
    <OneScreen maxWidth="72rem" className="text-[var(--text)]">
      {/* top bar */}
      <header className="flex items-center gap-2 bg-[var(--bg)] px-3 pb-2 pt-safe-offset-2">
        <button
          type="button"
          onClick={() => setSheet({ kind: "maps" })}
          aria-label={`マップ一覧を開く（現在：${title}）`}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-2xl px-2 py-1 text-left active:bg-[var(--surface2)]"
        >
          <span className="min-w-0">
            <span className="block truncate text-lg font-bold leading-tight">{title}</span>
            <span className="block text-xs text-[var(--dim)]">
              概念 {nodes.length} ・ 関係 {edges.length} ・{" "}
              {saveState === "saving"
                ? "保存中…"
                : saveState === "error"
                  ? "保存に失敗しました"
                  : "保存済み"}
            </span>
          </span>
          <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-[var(--dim)]" />
        </button>
        <button
          type="button"
          aria-label="マップ名を変更"
          onClick={() => setSheet({ kind: "rename" })}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
        >
          <Pencil size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="元に戻す"
          disabled={undoStack.length === 0}
          onClick={undo}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm disabled:opacity-35"
        >
          <Undo2 size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="やり直す"
          disabled={redoStack.length === 0}
          onClick={redo}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm disabled:opacity-35"
        >
          <Redo2 size={20} aria-hidden="true" />
        </button>
      </header>

      {/* canvas */}
      <OneScreen.Fill className="relative">
        <div
          ref={containerRef}
          role="application"
          aria-label="概念マップのキャンバス。空きをダブルタップで概念を追加、ドラッグで移動、ピンチで拡大縮小できます。"
          className="dot-grid absolute inset-0 touch-none overflow-hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transformOrigin: "0 0",
            }}
          >
            <svg
              className="absolute left-0 top-0 overflow-visible"
              width={1}
              height={1}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: "var(--edge)" }} />
                </marker>
                <marker
                  id="arrow-selected"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: "var(--accent)" }} />
                </marker>
              </defs>
              {edges.map((edge) => {
                const from = nodeById.get(edge.from);
                const to = nodeById.get(edge.to);
                if (!from || !to) return null;
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const dist = Math.max(Math.hypot(dx, dy), 1);
                const trim = Math.min(52, dist * 0.32);
                const ux = dx / dist;
                const uy = dy / dist;
                const isSelected = edge.id === selectedEdgeId;
                return (
                  <g key={edge.id}>
                    <line
                      x1={from.x + ux * trim}
                      y1={from.y + uy * trim}
                      x2={to.x - ux * trim}
                      y2={to.y - uy * trim}
                      stroke="transparent"
                      strokeWidth={30}
                      data-edge-id={edge.id}
                      style={{ pointerEvents: "stroke", cursor: "pointer" }}
                    />
                    <line
                      x1={from.x + ux * trim}
                      y1={from.y + uy * trim}
                      x2={to.x - ux * trim}
                      y2={to.y - uy * trim}
                      strokeWidth={isSelected ? 4.5 : 3}
                      strokeLinecap="round"
                      markerEnd={isSelected ? "url(#arrow-selected)" : "url(#arrow)"}
                      style={{ stroke: isSelected ? "var(--accent)" : "var(--edge)" }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* edge labels */}
            {edges.map((edge) => {
              const from = nodeById.get(edge.from);
              const to = nodeById.get(edge.to);
              if (!from || !to || !edge.label) return null;
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2;
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const dist = Math.max(Math.hypot(dx, dy), 1);
              const ox = (-dy / dist) * 16;
              const oy = (dx / dist) * 16;
              const isSelected = edge.id === selectedEdgeId;
              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  data-edge-id={edge.id}
                  aria-label={`関係「${from.label} ${edge.label} ${to.label}」を選択`}
                  className="absolute w-max whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-bold shadow-sm"
                  style={{
                    left: 0,
                    top: 0,
                    transform: `translate(${mx + ox}px, ${my + oy}px) translate(-50%, -50%)`,
                    backgroundColor: isSelected ? "var(--accent)" : "var(--surface)",
                    color: isSelected ? "#fff" : "var(--dim)",
                    border: `1.5px solid ${isSelected ? "var(--accent)" : "var(--border)"}`,
                  }}
                >
                  {edge.label}
                </button>
              );
            })}

            {/* nodes */}
            {nodes.map((node) => {
              const palette = paletteOf(node.color);
              const isSelected = node.id === selectedId;
              const isConnectFrom = node.id === connectFromId;
              return (
                <button
                  key={node.id}
                  type="button"
                  data-node-id={node.id}
                  aria-label={`概念「${node.label}」${node.note ? `。メモ：${node.note}` : ""}`}
                  aria-pressed={isSelected}
                  className="absolute w-max max-w-[200px] rounded-[26px] px-4 py-2.5 text-center text-[15px] font-bold leading-snug shadow-md"
                  style={{
                    left: 0,
                    top: 0,
                    transform: `translate(${node.x}px, ${node.y}px) translate(-50%, -50%)${isSelected ? " scale(1.07)" : ""}`,
                    backgroundColor: palette.bg,
                    color: palette.fg,
                    outline: isConnectFrom
                      ? "3.5px dashed var(--accent)"
                      : isSelected
                        ? "3.5px solid var(--accent)"
                        : "none",
                    outlineOffset: 3,
                    cursor: "grab",
                    touchAction: "none",
                  }}
                >
                  {node.label}
                  {node.note && (
                    <span
                      aria-hidden="true"
                      className="ml-1.5 inline-block h-2 w-2 rounded-full align-middle"
                      style={{ backgroundColor: palette.fg, opacity: 0.75 }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* empty state */}
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
              <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-[var(--surface)]/92 p-6 text-center shadow-xl backdrop-blur">
                <p className="text-lg font-bold">最初の概念を置きましょう</p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  中心になる言葉を1つ置くと、そこから「関連概念」を生やして広げられます。
                  空き場所のダブルタップでも置けます。
                </p>
                <button type="button" onClick={openAddAtCenter} className={`${primaryBtn} mt-4`}>
                  概念を追加
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pushHistory();
                    const example = exampleMap();
                    setNodes(example.nodes);
                    setEdges(example.edges);
                    window.setTimeout(() => fitView(example.nodes), 30);
                  }}
                  className={`${ghostBtn} mt-3 w-full`}
                >
                  例のマップを入れる
                </button>
              </div>
            </div>
          )}

          {/* connect-mode banner */}
          {connectFrom && (
            <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full bg-[var(--ink)] py-2 pl-4 pr-2 text-sm font-bold text-[var(--bg)] shadow-lg">
              「{connectFrom.label}」のつなぎ先をタップ
              <button
                type="button"
                onClick={() => setConnectFromId(null)}
                className="rounded-full bg-[var(--accent)] px-3 py-1 text-white"
              >
                やめる
              </button>
            </div>
          )}

          {/* zoom controls */}
          <div className="absolute right-3 top-3 flex flex-col gap-2">
            <button
              type="button"
              aria-label="拡大"
              onClick={() => zoomBy(1.3)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow"
            >
              <ZoomIn size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="縮小"
              onClick={() => zoomBy(1 / 1.3)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow"
            >
              <ZoomOut size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="全体を表示"
              onClick={() => fitView()}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow"
            >
              <Maximize size={19} aria-hidden="true" />
            </button>
          </div>

          {/* notice */}
          {notice && (
            <div
              role="status"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-bold text-[var(--bg)] shadow-lg"
            >
              {notice}
            </div>
          )}
        </div>
      </OneScreen.Fill>

      {/* selection action bar */}
      {selected && !sheet && (
        <div className="flex items-center gap-2 bg-[var(--bg)] px-3 pb-1 pt-2">
          <span
            className="max-w-[34%] truncate rounded-full px-3 py-2 text-sm font-bold"
            style={{
              backgroundColor: paletteOf(selected.color).bg,
              color: paletteOf(selected.color).fg,
            }}
          >
            {selected.label}
          </span>
          <button
            type="button"
            onClick={() => setSheet({ kind: "related", parentId: selected.id })}
            className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] py-2.5 font-bold text-white shadow"
          >
            <Plus size={18} aria-hidden="true" />
            関連を追加
          </button>
          <button
            type="button"
            onClick={() => setConnectFromId(selected.id)}
            aria-label={`「${selected.label}」を既存の概念とつなぐ`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
          >
            <Link2 size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "editNode", id: selected.id })}
            aria-label={`「${selected.label}」を編集`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
          >
            <Pencil size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      {selectedEdge && !sheet && (
        <div className="flex items-center gap-2 bg-[var(--bg)] px-3 pb-1 pt-2">
          <span className="min-w-0 flex-1 truncate rounded-full bg-[var(--surface)] px-3 py-2 text-sm font-bold shadow-sm">
            {nodeById.get(selectedEdge.from)?.label} —{selectedEdge.label || "関係"}→{" "}
            {nodeById.get(selectedEdge.to)?.label}
          </span>
          <button
            type="button"
            aria-label="関係の向きを反転"
            onClick={() => {
              pushHistory();
              setEdges((prev) =>
                prev.map((e) =>
                  e.id === selectedEdge.id ? { ...e, from: e.to, to: e.from } : e,
                ),
              );
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
          >
            <ArrowLeftRight size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "editEdge", id: selectedEdge.id })}
            aria-label="関係の名前を編集"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
          >
            <Pencil size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => deleteEdge(selectedEdge.id)}
            aria-label="この関係を削除"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent)] shadow-sm"
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* bottom toolbar */}
      <nav
        aria-label="操作"
        className="flex items-end justify-around bg-[var(--bg)] px-2 pb-2 pt-1"
      >
        <ToolbarButton label="一覧" onClick={() => setSheet({ kind: "list" })}>
          <List size={22} aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton label="整列" onClick={tidy}>
          <Network size={22} aria-hidden="true" />
        </ToolbarButton>
        <button
          type="button"
          onClick={openAddAtCenter}
          aria-label="概念を追加"
          className="flex flex-col items-center gap-0.5"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-lg">
            <Plus size={30} aria-hidden="true" />
          </span>
          <span className="text-[11px] font-bold">概念</span>
        </button>
        <ToolbarButton label="書き出し" onClick={() => setSheet({ kind: "export" })}>
          <Share size={21} aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton label="マップ" onClick={() => setSheet({ kind: "maps" })}>
          <Layers size={22} aria-hidden="true" />
        </ToolbarButton>
      </nav>

      {/* sheets */}
      {sheet?.kind === "add" && (
        <Sheet title="概念を追加" onClose={() => setSheet(null)}>
          <AddConceptForm
            onSubmit={(label, color, note) => {
              addNode(label, color, note, sheet.x, sheet.y);
              setSheet(null);
            }}
          />
        </Sheet>
      )}
      {sheet?.kind === "related" &&
        (() => {
          const parent = nodeById.get(sheet.parentId);
          if (!parent) return null;
          return (
            <Sheet title={`「${parent.label}」の関連概念`} onClose={() => setSheet(null)}>
              <RelatedForm
                parent={parent}
                onSubmit={(label, color, relationLabel, dir) => {
                  addRelated(parent, label, color, relationLabel, dir);
                  setSheet(null);
                }}
              />
            </Sheet>
          );
        })()}
      {sheet?.kind === "editNode" &&
        (() => {
          const node = nodeById.get(sheet.id);
          if (!node) return null;
          return (
            <Sheet title="概念を編集" onClose={() => setSheet(null)}>
              <EditNodeForm
                node={node}
                onSave={(label, color, note) => {
                  pushHistory();
                  setNodes((prev) =>
                    prev.map((n) => (n.id === node.id ? { ...n, label, color, note } : n)),
                  );
                  setSheet(null);
                }}
                onDelete={() => {
                  deleteNode(node.id);
                  setSheet(null);
                }}
              />
            </Sheet>
          );
        })()}
      {sheet?.kind === "connectLabel" &&
        (() => {
          const from = nodeById.get(sheet.from);
          const to = nodeById.get(sheet.to);
          if (!from || !to) return null;
          return (
            <Sheet title="関係に名前を付ける" onClose={() => setSheet(null)}>
              <ConnectForm
                from={from}
                to={to}
                onSubmit={(label) => {
                  connectNodes(from.id, to.id, label);
                  setSheet(null);
                }}
              />
            </Sheet>
          );
        })()}
      {sheet?.kind === "editEdge" &&
        (() => {
          const edge = edges.find((e) => e.id === sheet.id);
          const from = edge ? nodeById.get(edge.from) : undefined;
          const to = edge ? nodeById.get(edge.to) : undefined;
          if (!edge || !from || !to) return null;
          return (
            <Sheet title="関係を編集" onClose={() => setSheet(null)}>
              <ConnectForm
                from={from}
                to={to}
                initialLabel={edge.label}
                submitLabel="保存する"
                onSubmit={(label) => {
                  pushHistory();
                  setEdges((prev) =>
                    prev.map((e) => (e.id === edge.id ? { ...e, label } : e)),
                  );
                  setSheet(null);
                }}
              />
            </Sheet>
          );
        })()}
      {sheet?.kind === "list" && (
        <Sheet title="概念と関係の一覧" onClose={() => setSheet(null)}>
          <ListView
            nodes={nodes}
            edges={edges}
            onPick={(node) => {
              setSheet(null);
              setSelectedId(node.id);
              setSelectedEdgeId(null);
              centerOn(node);
            }}
          />
        </Sheet>
      )}
      {sheet?.kind === "export" && (
        <Sheet title="書き出し" onClose={() => setSheet(null)}>
          <ExportView title={title} data={{ nodes, edges }} onNotice={showNotice} />
        </Sheet>
      )}
      {sheet?.kind === "maps" && (
        <Sheet title="マップ一覧" onClose={() => setSheet(null)}>
          <MapsView
            maps={maps}
            currentId={mapId}
            onSelect={(id) => {
              setSheet(null);
              onSelectMap(id);
            }}
            onCreate={onCreateMap}
            onDelete={onDeleteMap}
          />
        </Sheet>
      )}
      {sheet?.kind === "rename" && (
        <Sheet title="マップ名を変更" onClose={() => setSheet(null)}>
          <RenameForm
            initial={title}
            onSave={(next) => {
              setTitle(next);
              setSheet(null);
            }}
          />
        </Sheet>
      )}
    </OneScreen>
  );
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex w-16 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[var(--dim)]"
    >
      {children}
      <span className="text-[11px] font-bold">{label}</span>
    </button>
  );
}

/* ---------------------------------- forms ---------------------------------- */

function AddConceptForm({
  onSubmit,
}: {
  onSubmit: (label: string, color: string, note: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [color, setColor] = useState("ink");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!label.trim()) {
          setError("概念の名前を入力してください。");
          return;
        }
        onSubmit(label.trim(), color, note.trim());
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <label htmlFor="add-label" className="mb-1.5 block text-sm font-bold">
          概念の名前
        </label>
        <input
          id="add-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="例：犬、光合成、所有権"
          maxLength={120}
          autoFocus
          className={inputClass}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--accent)]">
            {error}
          </p>
        )}
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-bold">色</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      <div>
        <label htmlFor="add-note" className="mb-1.5 block text-sm font-bold">
          メモ（任意）
        </label>
        <textarea
          id="add-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="定義や補足を一言"
          maxLength={1000}
          rows={2}
          className={inputClass}
        />
      </div>
      <button type="submit" className={primaryBtn}>
        置く
      </button>
    </form>
  );
}

function RelatedForm({
  parent,
  onSubmit,
}: {
  parent: ConceptNode;
  onSubmit: (
    label: string,
    color: string,
    relationLabel: string,
    dir: "newToParent" | "parentToNew",
  ) => void;
}) {
  const [label, setLabel] = useState("");
  const [color, setColor] = useState(parent.color === "ink" ? "teal" : "ink");
  const [relation, setRelation] = useState(RELATION_PRESETS[0]!.label);
  const [dir, setDir] = useState<"newToParent" | "parentToNew">(RELATION_PRESETS[0]!.dir);
  const [custom, setCustom] = useState(false);
  const [error, setError] = useState("");

  const subject = dir === "newToParent" ? label.trim() || "新しい概念" : parent.label;
  const object = dir === "newToParent" ? parent.label : label.trim() || "新しい概念";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!label.trim()) {
          setError("概念の名前を入力してください。");
          return;
        }
        onSubmit(label.trim(), color, relation.trim(), dir);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <label htmlFor="related-label" className="mb-1.5 block text-sm font-bold">
          新しい概念
        </label>
        <input
          id="related-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="例：犬"
          maxLength={120}
          autoFocus
          className={inputClass}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--accent)]">
            {error}
          </p>
        )}
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-bold">関係</span>
        <div className="flex flex-wrap gap-2">
          {RELATION_PRESETS.map((preset) => {
            const active = !custom && relation === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCustom(false);
                  setRelation(preset.label);
                  setDir(preset.dir);
                }}
                className="rounded-full px-3.5 py-2 text-sm font-bold"
                style={{
                  backgroundColor: active ? "var(--ink)" : "var(--surface2)",
                  color: active ? "var(--bg)" : "var(--text)",
                }}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={custom}
            onClick={() => {
              setCustom(true);
              setRelation("");
            }}
            className="rounded-full px-3.5 py-2 text-sm font-bold"
            style={{
              backgroundColor: custom ? "var(--ink)" : "var(--surface2)",
              color: custom ? "var(--bg)" : "var(--text)",
            }}
          >
            自分で書く
          </button>
        </div>
        {custom && (
          <div className="mt-3 flex flex-col gap-2">
            <input
              aria-label="関係の名前"
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              placeholder="例：を食べる、に依存する"
              maxLength={80}
              className={inputClass}
            />
            <div className="flex gap-2" role="group" aria-label="矢印の向き">
              <button
                type="button"
                aria-pressed={dir === "newToParent"}
                onClick={() => setDir("newToParent")}
                className="flex-1 rounded-full px-3 py-2 text-sm font-bold"
                style={{
                  backgroundColor: dir === "newToParent" ? "var(--ink)" : "var(--surface2)",
                  color: dir === "newToParent" ? "var(--bg)" : "var(--text)",
                }}
              >
                新概念 → 「{parent.label}」
              </button>
              <button
                type="button"
                aria-pressed={dir === "parentToNew"}
                onClick={() => setDir("parentToNew")}
                className="flex-1 rounded-full px-3 py-2 text-sm font-bold"
                style={{
                  backgroundColor: dir === "parentToNew" ? "var(--ink)" : "var(--surface2)",
                  color: dir === "parentToNew" ? "var(--bg)" : "var(--text)",
                }}
              >
                「{parent.label}」 → 新概念
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="rounded-2xl bg-[var(--surface2)] px-4 py-3 text-center font-bold" aria-live="polite">
        「{subject}」は「{object}」{relation.trim() || "…"}
      </p>
      <div>
        <span className="mb-1.5 block text-sm font-bold">色</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      <button type="submit" className={primaryBtn}>
        つないで置く
      </button>
    </form>
  );
}

function EditNodeForm({
  node,
  onSave,
  onDelete,
}: {
  node: ConceptNode;
  onSave: (label: string, color: string, note: string) => void;
  onDelete: () => void;
}) {
  const [label, setLabel] = useState(node.label);
  const [color, setColor] = useState(node.color);
  const [note, setNote] = useState(node.note);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!label.trim()) {
          setError("概念の名前を入力してください。");
          return;
        }
        onSave(label.trim(), color, note.trim());
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <label htmlFor="edit-label" className="mb-1.5 block text-sm font-bold">
          概念の名前
        </label>
        <input
          id="edit-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={120}
          className={inputClass}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--accent)]">
            {error}
          </p>
        )}
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-bold">色</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      <div>
        <label htmlFor="edit-note" className="mb-1.5 block text-sm font-bold">
          メモ（任意）
        </label>
        <textarea
          id="edit-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="定義や補足を一言"
          maxLength={1000}
          rows={3}
          className={inputClass}
        />
      </div>
      <button type="submit" className={primaryBtn}>
        保存する
      </button>
      {confirmDelete ? (
        <button
          type="button"
          onClick={onDelete}
          className="w-full rounded-full bg-[var(--accent)] py-3 font-bold text-white"
        >
          本当に削除する（つながる関係も消えます）
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="flex w-full items-center justify-center gap-2 rounded-full py-2.5 font-bold text-[var(--accent)]"
        >
          <Trash2 size={17} aria-hidden="true" />
          この概念を削除
        </button>
      )}
    </form>
  );
}

function ConnectForm({
  from,
  to,
  initialLabel = "",
  submitLabel = "つなぐ",
  onSubmit,
}: {
  from: ConceptNode;
  to: ConceptNode;
  initialLabel?: string;
  submitLabel?: string;
  onSubmit: (label: string) => void;
}) {
  const [label, setLabel] = useState(initialLabel);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(label.trim());
      }}
      className="flex flex-col gap-4"
    >
      <p className="rounded-2xl bg-[var(--surface2)] px-4 py-3 text-center font-bold" aria-live="polite">
        「{from.label}」は「{to.label}」{label.trim() || "…"}
      </p>
      <div className="flex flex-wrap gap-2">
        {RELATION_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={label === preset.label}
            onClick={() => setLabel(preset.label)}
            className="rounded-full px-3.5 py-2 text-sm font-bold"
            style={{
              backgroundColor: label === preset.label ? "var(--ink)" : "var(--surface2)",
              color: label === preset.label ? "var(--bg)" : "var(--text)",
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="connect-label" className="mb-1.5 block text-sm font-bold">
          関係の名前（空でも可）
        </label>
        <input
          id="connect-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="例：を食べる、に依存する"
          maxLength={80}
          className={inputClass}
        />
      </div>
      <button type="submit" className={primaryBtn}>
        {submitLabel}
      </button>
    </form>
  );
}

function RenameForm({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (title: string) => void;
}) {
  const [title, setTitle] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) {
          setError("マップ名を入力してください。");
          return;
        }
        onSave(title.trim());
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <label htmlFor="rename-title" className="mb-1.5 block text-sm font-bold">
          マップ名
        </label>
        <input
          id="rename-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          autoFocus
          className={inputClass}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-[var(--accent)]">
            {error}
          </p>
        )}
      </div>
      <button type="submit" className={primaryBtn}>
        保存する
      </button>
    </form>
  );
}

/* ---------------------------------- list / export / maps ---------------------------------- */

function ListView({
  nodes,
  edges,
  onPick,
}: {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  onPick: (node: ConceptNode) => void;
}) {
  const [query, setQuery] = useState("");
  const degree = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of edges) {
      map.set(e.from, (map.get(e.from) ?? 0) + 1);
      map.set(e.to, (map.get(e.to) ?? 0) + 1);
    }
    return map;
  }, [edges]);
  const filtered = nodes
    .filter(
      (n) =>
        !query.trim() ||
        n.label.includes(query.trim()) ||
        n.note.includes(query.trim()),
    )
    .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0));
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? "?";

  if (nodes.length === 0) {
    return <p className="py-6 text-center text-[var(--dim)]">まだ概念がありません。</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--dim)]"
        />
        <input
          aria-label="概念を検索"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="概念を検索"
          className={`${inputClass} pl-11`}
        />
      </div>
      <ul className="flex flex-col">
        {filtered.map((node) => (
          <li key={node.id}>
            <button
              type="button"
              onClick={() => onPick(node)}
              aria-label={`「${node.label}」へ移動`}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-[var(--surface2)]"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full"
                style={{ backgroundColor: paletteOf(node.color).bg }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{node.label}</span>
                {node.note && (
                  <span className="block truncate text-sm text-[var(--dim)]">{node.note}</span>
                )}
              </span>
              <span className="shrink-0 text-sm font-semibold text-[var(--dim)]">
                関係 {degree.get(node.id) ?? 0}
              </span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="py-4 text-center text-[var(--dim)]">見つかりませんでした。</li>
        )}
      </ul>
      {edges.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-[var(--dim)]">関係（{edges.length}）</h3>
          <ul className="flex flex-col gap-1.5">
            {edges.map((edge) => (
              <li
                key={edge.id}
                className="rounded-xl bg-[var(--surface2)] px-3.5 py-2 text-sm font-semibold"
              >
                {labelOf(edge.from)}
                <span className="mx-1.5 text-[var(--dim)]">—{edge.label || "関係"}→</span>
                {labelOf(edge.to)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type ExportFormat = "text" | "markdown" | "turtle" | "json";
const EXPORT_FORMATS: { key: ExportFormat; label: string; ext: string }[] = [
  { key: "text", label: "テキスト", ext: "txt" },
  { key: "markdown", label: "Markdown", ext: "md" },
  { key: "turtle", label: "Turtle", ext: "ttl" },
  { key: "json", label: "JSON", ext: "json" },
];

function ExportView({
  title,
  data,
  onNotice,
}: {
  title: string;
  data: MapData;
  onNotice: (message: string) => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("text");
  const text = useMemo(() => {
    switch (format) {
      case "markdown":
        return exportMarkdown(title, data);
      case "turtle":
        return exportTurtle(title, data);
      case "json":
        return exportJson(title, data);
      default:
        return exportText(title, data);
    }
  }, [format, title, data]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onNotice("コピーしました。");
    } catch {
      onNotice("コピーできませんでした。下のテキストを選択してください。");
    }
  };
  const download = () => {
    const ext = EXPORT_FORMATS.find((f) => f.key === format)?.ext ?? "txt";
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="書き出し形式">
        {EXPORT_FORMATS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={format === f.key}
            onClick={() => setFormat(f.key)}
            className="rounded-full px-4 py-2 text-sm font-bold"
            style={{
              backgroundColor: format === f.key ? "var(--ink)" : "var(--surface2)",
              color: format === f.key ? "var(--bg)" : "var(--text)",
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        {format === "markdown" && "Mermaid図つき。GitHubやNotionなどに貼ると図として表示されます。"}
        {format === "turtle" && "RDF/Turtle形式。Protégéなど本格的なオントロジーツールへの橋渡しに。"}
        {format === "json" && "このアプリの保存形式。「マップ」画面から取り込んで復元できます。"}
        {format === "text" && "概念と関係をそのまま読める形で書き出します。"}
      </p>
      <textarea
        aria-label="書き出したテキスト"
        value={text}
        readOnly
        rows={10}
        className="w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-mono text-[13px] leading-relaxed outline-none"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 font-bold text-white shadow"
        >
          <Copy size={17} aria-hidden="true" />
          コピー
        </button>
        <button
          type="button"
          onClick={download}
          className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-[var(--border)] py-3 font-bold"
        >
          <Download size={17} aria-hidden="true" />
          ファイル保存
        </button>
      </div>
    </div>
  );
}

function MapsView({
  maps,
  currentId,
  onSelect,
  onCreate,
  onDelete,
}: {
  maps: MapSummary[];
  currentId: number;
  onSelect: (id: number) => void;
  onCreate: (title: string, data: MapData) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [newTitle, setNewTitle] = useState("");
  const [importText, setImportText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const run = async (action: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch {
      setError("うまくいきませんでした。もう一度試してください。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            onCreate(newTitle.trim() || "新しい概念マップ", { nodes: [], edges: [] }),
          );
        }}
        className="flex flex-col gap-3 rounded-3xl bg-[var(--surface2)] p-4"
      >
        <label htmlFor="new-map-title" className="text-base font-bold">
          新しいマップの名前
        </label>
        <input
          id="new-map-title"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="例：仕事の用語集（空でも作れます）"
          maxLength={80}
          className={inputClass}
        />
        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-4 text-lg font-bold text-white shadow disabled:opacity-50"
        >
          <Plus size={22} aria-hidden="true" />
          新しいマップを作る
        </button>
      </form>

      <div>
        <h3 className="mb-1 text-sm font-bold text-[var(--dim)]">
          保存済みのマップ（{maps.length}）
        </h3>
        <ul className="flex flex-col">
        {maps.map((map) => (
          <li key={map.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelect(map.id)}
              aria-label={`マップ「${map.title}」を開く`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-[var(--surface2)]"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {map.title}
                  {map.id === currentId && (
                    <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                      表示中
                    </span>
                  )}
                </span>
                <span className="block text-sm text-[var(--dim)]">
                  概念 {map.nodeCount} ・ 関係 {map.edgeCount} ・{" "}
                  {new Date(map.updated_at).toLocaleDateString("ja-JP", {
                    month: "numeric",
                    day: "numeric",
                  })}
                  更新
                </span>
              </span>
            </button>
            {confirmDeleteId === map.id ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => onDelete(map.id))}
                aria-label={`マップ「${map.title}」を本当に削除`}
                className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-bold text-white"
              >
                削除する
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(map.id)}
                aria-label={`マップ「${map.title}」を削除`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
              >
                <Trash2 size={17} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
        </ul>
      </div>

      <div>
        <label htmlFor="import-json" className="mb-1.5 block text-sm font-bold">
          JSONから取り込む
        </label>
        <textarea
          id="import-json"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="書き出したJSONを貼り付け"
          rows={4}
          className={`${inputClass} font-mono text-[13px]`}
        />
        <button
          type="button"
          disabled={busy || !importText.trim()}
          onClick={() => {
            const parsed = parseImportedJson(importText);
            if (!parsed) {
              setError("JSONの形が読み取れませんでした。書き出したJSONをそのまま貼ってください。");
              return;
            }
            void run(() => onCreate(parsed.title, parsed.data));
          }}
          className={`${ghostBtn} mt-2 w-full`}
        >
          取り込んで新しいマップにする
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-[var(--accent)]">
          {error}
        </p>
      )}
    </div>
  );
}
