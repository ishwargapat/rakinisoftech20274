import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bold,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileText,
  Highlighter,
  Minus,
  MousePointer2,
  Pen,
  Pencil,
  Plus,
  Redo2,
  Save,
  Send,
  Square,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  Trash2,
} from "lucide-react";
import { readWhiteboardDocument, writeWhiteboardDocument } from "./whiteboardStorage.js";

const BOARD_WIDTH = 1600;
const BOARD_HEIGHT = 900;
const COLORS = ["#292b40", "#675fd2", "#db6559", "#338764", "#dc9844", "#3979bc"];
export const getWhiteboardStorageKey = (sessionId) => `rakini.whiteboard.${sessionId}`;
const TOOLS = [
  { id: "select", label: "Select and move", icon: MousePointer2 },
  { id: "pen", label: "Pen", icon: Pen },
  { id: "pencil", label: "Pencil", icon: Pencil },
  { id: "highlighter", label: "Highlighter", icon: Highlighter },
  { id: "eraser", label: "Eraser", icon: Eraser },
  { id: "text", label: "Text", icon: Type },
  { id: "line", label: "Line", icon: Minus },
  { id: "arrow", label: "Arrow", icon: ArrowRight },
  { id: "rectangle", label: "Rectangle", icon: Square },
];

export async function downloadNotesPdf(pages, title) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [BOARD_WIDTH, BOARD_HEIGHT] });
  pages.forEach((image, index) => {
    if (index > 0) pdf.addPage([BOARD_WIDTH, BOARD_HEIGHT], "landscape");
    if (image) pdf.addImage(image, "PNG", 0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  });
  pdf.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "lecture-notes"}.pdf`);
}

function blankBoard(context, canvas) {
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
}

export default function InteractiveWhiteboard({
  sessionId,
  readOnly = false,
  allowDownload = false,
  title,
  documentLabel = "Lecture notes",
  initialDocument,
  notifyOnRestore = false,
  onPublishNotes,
  onDocumentChange,
}) {
  const canvasRef = useRef(null);
  const selectionCanvasRef = useRef(null);
  const uploadRef = useRef(null);
  const pointerRef = useRef(null);
  const selectionRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const pageImagesRef = useRef({});
  const pageNumberRef = useRef(1);
  const boardReadyRef = useRef(false);
  const broadcastRef = useRef(null);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(6);
  const [zoom, setZoom] = useState(100);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [textPosition, setTextPosition] = useState(null);
  const [selection, setSelection] = useState(null);
  const [textValue, setTextValue] = useState("");
  const [boldText, setBoldText] = useState(false);
  const [message, setMessage] = useState("");
  const documentChangeRef = useRef(onDocumentChange);
  const initialDocumentRef = useRef(initialDocument);
  const notifyOnRestoreRef = useRef(notifyOnRestore);
  const storageKey = getWhiteboardStorageKey(sessionId);

  useEffect(() => {
    documentChangeRef.current = onDocumentChange;
  }, [onDocumentChange]);

  function drawImage(data, onLoaded) {
    const canvas = canvasRef.current;
    if (!canvas) {
      onLoaded?.();
      return;
    }
    const context = canvas.getContext("2d");
    blankBoard(context, canvas);
    if (!data) {
      onLoaded?.();
      return;
    }
    const image = new Image();
    image.onload = () => {
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      onLoaded?.();
    };
    image.onerror = () => {
      setMessage("A saved whiteboard page could not be opened.");
      onLoaded?.();
    };
    image.src = data;
  }

  function persistDocument(nextPages, nextCount, nextPage = pageNumberRef.current) {
    pageImagesRef.current = nextPages;
    pageNumberRef.current = nextPage;
    setPageCount(nextCount);
    setPageNumber(nextPage);
    const updatedAt = new Date().toISOString();
    const document = { pages: nextPages, pageCount: nextCount, updatedAt };
    writeWhiteboardDocument(storageKey, document).then(() => {
      documentChangeRef.current?.(
        { pageCount: nextCount, pageNumber: nextPage, updatedAt },
        document,
      );
      window.dispatchEvent(new CustomEvent("rakini-notebook-updated", {
        detail: { sessionId, pageCount: nextCount, updatedAt },
      }));
      broadcastRef.current?.postMessage({ key: storageKey, document });
      setMessage(readOnly ? "Live board · updates sync in this browser" : "Saved automatically");
    }).catch((error) => {
      console.error("Could not save whiteboard to this device.", error);
      setMessage("Autosave failed. Export your notes to keep a copy.");
    });
  }

  function commitCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return "";
    const floatingSelection = selectionRef.current;
    if (floatingSelection?.imageData) {
      canvas.getContext("2d").putImageData(floatingSelection.imageData, floatingSelection.x, floatingSelection.y);
      selectionRef.current = null;
      setSelection(null);
    }
    const image = canvas.toDataURL("image/png");
    const currentPage = pageNumberRef.current;
    const nextPages = { ...pageImagesRef.current, [currentPage]: image };
    persistDocument(nextPages, pageCount, currentPage);
    return image;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    boardReadyRef.current = false;
    selectionRef.current = null;
    setSelection(null);
    let active = true;
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("rakini-whiteboard");
    broadcastRef.current = channel;
    if (channel) {
      channel.onmessage = (event) => {
        if (!active || event.data?.key !== storageKey || !event.data.document) return;
        const document = event.data.document;
        pageImagesRef.current = document.pages || {};
        setPageCount(Math.max(1, document.pageCount || 1));
        drawImage(pageImagesRef.current[pageNumberRef.current]);
        setMessage("Board updated in another tab");
      };
    }
    readWhiteboardDocument(storageKey).then((saved) => {
      if (!active) return;
      const restored = initialDocumentRef.current || saved;
      if (restored?.pages) {
        pageImagesRef.current = restored.pages;
        pageNumberRef.current = 1;
        setPageNumber(1);
        setPageCount(Math.max(1, restored.pageCount || 1));
        documentChangeRef.current?.(
          { pageCount: restored.pageCount || 1, updatedAt: restored.updatedAt || null },
          notifyOnRestoreRef.current ? restored : undefined,
        );
        drawImage(restored.pages[1], () => { boardReadyRef.current = active; });
      } else {
        blankBoard(canvas.getContext("2d"), canvas);
        pageImagesRef.current = {};
        pageNumberRef.current = 1;
        setMessage("Autosave is on");
        boardReadyRef.current = true;
      }
    }).catch((error) => {
      console.error("Could not restore the saved whiteboard.", error);
      setMessage("Saved whiteboard data could not be restored.");
      boardReadyRef.current = true;
    });
    return () => {
      active = false;
      if (broadcastRef.current === channel) broadcastRef.current = null;
      channel?.close();
    };
  }, [storageKey]);

  useEffect(() => {
    const overlay = selectionCanvasRef.current;
    if (!overlay) return;
    const context = overlay.getContext("2d");
    context.clearRect(0, 0, overlay.width, overlay.height);
    if (!selection) return;
    context.setLineDash([10, 7]);
    context.strokeStyle = "#625ec1";
    context.lineWidth = 3;
    if (selection.imageData) {
      context.putImageData(selection.imageData, selection.x, selection.y);
      context.strokeRect(selection.x, selection.y, selection.width, selection.height);
    } else {
      context.strokeRect(selection.x, selection.y, selection.width, selection.height);
    }
    context.setLineDash([]);
  }, [selection]);

  function getPoint(event) {
    const canvas = canvasRef.current;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(canvas.width, (event.clientX - bounds.left) * (canvas.width / bounds.width))),
      y: Math.max(0, Math.min(canvas.height, (event.clientY - bounds.top) * (canvas.height / bounds.height))),
    };
  }

  function saveUndoSnapshot(context) {
    undoRef.current.push(context.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
    if (undoRef.current.length > 30) undoRef.current.shift();
    redoRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function beginDrawing(event) {
    if (readOnly || !boardReadyRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const point = getPoint(event);
    if (tool === "select") {
      const currentSelection = selectionRef.current;
      if (currentSelection?.imageData
        && point.x >= currentSelection.x && point.x <= currentSelection.x + currentSelection.width
        && point.y >= currentSelection.y && point.y <= currentSelection.y + currentSelection.height) {
        canvas.setPointerCapture(event.pointerId);
        pointerRef.current = {
          mode: "move-selection",
          pointerId: event.pointerId,
          start: point,
          before: currentSelection.original,
          selectionStart: { x: currentSelection.x, y: currentSelection.y },
        };
        return;
      }
      if (currentSelection?.imageData) commitCanvas();
      canvas.setPointerCapture(event.pointerId);
      pointerRef.current = { mode: "select-area", pointerId: event.pointerId, start: point, last: point };
      setSelection({ x: point.x, y: point.y, width: 0, height: 0 });
      return;
    }
    if (selectionRef.current?.imageData) commitCanvas();
    if (tool === "text") {
      setTextPosition(point);
      setTextValue("");
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    const context = canvas.getContext("2d");
    const before = context.getImageData(0, 0, canvas.width, canvas.height);
    saveUndoSnapshot(context);
    pointerRef.current = { start: point, last: point, before, pointerId: event.pointerId };
    context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    context.globalAlpha = tool === "highlighter" ? 0.26 : tool === "pencil" ? 0.72 : 1;
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = tool === "highlighter" ? size * 4 : tool === "eraser" ? size * 4 : size;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (tool !== "line" && tool !== "arrow" && tool !== "rectangle") {
      const pressure = event.pointerType === "pen" && event.pressure > 0 ? event.pressure : 0.5;
      context.beginPath();
      context.arc(point.x, point.y, Math.max(1, context.lineWidth * pressure) / 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawShape(context, start, end) {
    context.beginPath();
    if (tool === "rectangle") {
      context.rect(start.x, start.y, end.x - start.x, end.y - start.y);
      context.stroke();
      return;
    }
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
    if (tool === "arrow") {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const headLength = Math.max(16, size * 3);
      context.beginPath();
      context.moveTo(end.x, end.y);
      context.lineTo(end.x - headLength * Math.cos(angle - Math.PI / 6), end.y - headLength * Math.sin(angle - Math.PI / 6));
      context.moveTo(end.x, end.y);
      context.lineTo(end.x - headLength * Math.cos(angle + Math.PI / 6), end.y - headLength * Math.sin(angle + Math.PI / 6));
      context.stroke();
    }
  }

  function continueDrawing(event) {
    const action = pointerRef.current;
    const canvas = canvasRef.current;
    if (!action || !canvas || action.pointerId !== event.pointerId) return;
    const context = canvas.getContext("2d");
    if (action.mode === "select-area" || action.mode === "move-selection") {
      const point = getPoint(event);
      action.last = point;
      if (action.mode === "select-area") {
        const x = Math.min(action.start.x, point.x);
        const y = Math.min(action.start.y, point.y);
        setSelection({ x, y, width: Math.abs(point.x - action.start.x), height: Math.abs(point.y - action.start.y) });
      } else {
        const currentSelection = selectionRef.current;
        if (!currentSelection?.imageData) return;
        const next = {
          ...currentSelection,
          x: Math.round(Math.max(0, Math.min(canvas.width - currentSelection.width, action.selectionStart.x + point.x - action.start.x))),
          y: Math.round(Math.max(0, Math.min(canvas.height - currentSelection.height, action.selectionStart.y + point.y - action.start.y))),
        };
        selectionRef.current = next;
        setSelection(next);
      }
      return;
    }
    if (tool === "line" || tool === "arrow" || tool === "rectangle") {
      const point = getPoint(event);
      context.putImageData(action.before, 0, 0);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
      context.strokeStyle = color;
      context.lineWidth = size;
      context.lineCap = "round";
      drawShape(context, action.start, point);
    } else {
      const samples = event.getCoalescedEvents?.() || [];
      for (const sample of samples.length ? samples : [event]) {
        const point = getPoint(sample);
        const pressure = sample.pointerType === "pen" && sample.pressure > 0 ? sample.pressure : 0.5;
        const baseWidth = tool === "highlighter" || tool === "eraser" ? size * 4 : size;
        context.lineWidth = Math.max(1, baseWidth * pressure);
        context.beginPath();
        context.moveTo(action.last.x, action.last.y);
        context.lineTo(point.x, point.y);
        context.stroke();
        action.last = point;
      }
    }
  }

  function finishDrawing(event) {
    const action = pointerRef.current;
    if (!action || action.pointerId !== event.pointerId) return;
    if (action.mode === "select-area") {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return;
      const x = Math.floor(Math.min(action.start.x, action.last.x));
      const y = Math.floor(Math.min(action.start.y, action.last.y));
      const width = Math.ceil(Math.abs(action.last.x - action.start.x));
      const height = Math.ceil(Math.abs(action.last.y - action.start.y));
      if (width < 2 || height < 2) {
        setSelection(null);
      } else {
        const original = context.getImageData(0, 0, canvas.width, canvas.height);
        const imageData = context.getImageData(x, y, width, height);
        context.fillStyle = "#ffffff";
        context.fillRect(x, y, width, height);
        const nextSelection = { imageData, original, x, y, width, height };
        selectionRef.current = nextSelection;
        setSelection(nextSelection);
        setMessage("Selection ready · drag it to move, or tap outside to place it.");
      }
      pointerRef.current = null;
      return;
    }
    if (action.mode === "move-selection") {
      const moved = action.selectionStart.x !== selectionRef.current?.x || action.selectionStart.y !== selectionRef.current?.y;
      if (moved) {
        undoRef.current.push(action.before);
        if (undoRef.current.length > 30) undoRef.current.shift();
        redoRef.current = [];
        setCanUndo(true);
        setCanRedo(false);
      }
      pointerRef.current = null;
      commitCanvas();
      return;
    }
    const context = canvasRef.current?.getContext("2d");
    if (context) {
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
    }
    pointerRef.current = null;
    commitCanvas();
  }

  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > pageCount) return;
    commitCanvas();
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    pageNumberRef.current = nextPage;
    setPageNumber(nextPage);
    drawImage(pageImagesRef.current[nextPage]);
  }

  function addPage() {
    commitCanvas();
    const nextPage = pageCount + 1;
    const nextPages = { ...pageImagesRef.current, [pageNumberRef.current]: canvasRef.current.toDataURL("image/png") };
    pageImagesRef.current = nextPages;
    pageNumberRef.current = nextPage;
    setPageNumber(nextPage);
    setPageCount(nextPage);
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    blankBoard(canvasRef.current.getContext("2d"), canvasRef.current);
    persistDocument(nextPages, nextPage, nextPage);
  }

  function restoreSnapshot(imageData) {
    canvasRef.current.getContext("2d").putImageData(imageData, 0, 0);
    commitCanvas();
  }

  function undo() {
    if (selectionRef.current?.imageData) commitCanvas();
    if (!undoRef.current.length) return;
    selectionRef.current = null;
    setSelection(null);
    const context = canvasRef.current.getContext("2d");
    redoRef.current.push(context.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
    const previous = undoRef.current.pop();
    restoreSnapshot(previous);
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
  }

  function redo() {
    if (selectionRef.current?.imageData) commitCanvas();
    if (!redoRef.current.length) return;
    selectionRef.current = null;
    setSelection(null);
    const context = canvasRef.current.getContext("2d");
    undoRef.current.push(context.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
    const next = redoRef.current.pop();
    restoreSnapshot(next);
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
  }

  function clearBoard() {
    if (readOnly || !window.confirm("Clear this whiteboard page? You can undo this action.")) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (selectionRef.current?.imageData) commitCanvas();
    const context = canvas.getContext("2d");
    saveUndoSnapshot(context);
    blankBoard(context, canvas);
    commitCanvas();
  }

  function addText(event) {
    event.preventDefault();
    if (!textPosition || !textValue.trim()) {
      setTextPosition(null);
      return;
    }
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    saveUndoSnapshot(context);
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.fillStyle = color;
    context.font = `${boldText ? "700" : "500"} ${Math.max(24, size * 5)}px "DM Sans", sans-serif`;
    context.fillText(textValue.trim(), textPosition.x, textPosition.y);
    setCanUndo(true);
    setCanRedo(false);
    setTextPosition(null);
    commitCanvas();
  }

  function insertImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("For this demo, upload an image file to place it on the board.");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      saveUndoSnapshot(context);
      const scale = Math.min(1, 900 / image.width, 600 / image.height);
      context.drawImage(image, 100, 100, image.width * scale, image.height * scale);
      URL.revokeObjectURL(objectUrl);
      commitCanvas();
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setMessage("That image could not be opened.");
    };
    image.src = objectUrl;
  }

  async function exportPdf() {
    try {
      const current = canvasRef.current.toDataURL("image/png");
      const pages = Array.from({ length: pageCount }, (_, index) => pageImagesRef.current[index + 1] || "");
      pages[pageNumber - 1] = current;
      await downloadNotesPdf(pages, `${title} ${documentLabel}`);
      setMessage("Lecture notes downloaded as a PDF.");
    } catch (error) {
      console.error("Could not export lecture notes.", error);
      setMessage("PDF export failed. Try saving the board as an image instead.");
    }
  }

  function publishNotes() {
    const current = canvasRef.current.toDataURL("image/png");
    const pages = Array.from({ length: pageCount }, (_, index) => pageImagesRef.current[index + 1] || "");
    pages[pageNumber - 1] = current;
    onPublishNotes?.({ title, pages, publishedAt: new Date().toISOString() });
    commitCanvas();
  }

  function exportImage() {
    const anchor = document.createElement("a");
    anchor.href = canvasRef.current.toDataURL("image/png");
    anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "whiteboard"}-page-${pageNumber}.png`;
    anchor.click();
  }

  function insertLineBreak(event) {
    if (event.key === "Escape") setTextPosition(null);
  }

  return (
    <section className={`whiteboard ${readOnly ? "whiteboard-readonly" : ""}`}>
      <div className="whiteboard-header">
        <div className="whiteboard-heading">
          <span className="whiteboard-file-icon"><FileText size={17} /></span>
          <span><strong>{title} · {documentLabel}</strong><small>{message || (readOnly ? "Shared class board" : "Autosave is on")}</small></span>
        </div>
        <div className="whiteboard-header-actions">
          <button className="whiteboard-icon-button" onClick={() => setZoom(Math.max(50, zoom - 10))} aria-label="Zoom out" disabled={zoom <= 50}><ZoomOut size={16} /></button>
          <span className="zoom-label">{zoom}%</span>
          <button className="whiteboard-icon-button" onClick={() => setZoom(Math.min(150, zoom + 10))} aria-label="Zoom in" disabled={zoom >= 150}><ZoomIn size={16} /></button>
          {(!readOnly || allowDownload) && <button className="whiteboard-export" onClick={exportPdf}><Download size={15} />Export PDF</button>}
        </div>
      </div>
      {!readOnly && (
        <div className="whiteboard-toolbar">
          <div className="whiteboard-tool-group">
            {TOOLS.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`whiteboard-tool${tool === id ? " whiteboard-tool-active" : ""}`} title={label} aria-label={label} onClick={() => setTool(id)}><Icon size={16} /></button>
            ))}
            <button className="whiteboard-tool" title="Insert image" aria-label="Insert image" onClick={() => uploadRef.current?.click()}><Upload size={16} /></button>
            <input ref={uploadRef} className="file-input-hidden" type="file" accept="image/*" onChange={insertImage} />
          </div>
          <span className="toolbar-divider" />
          <div className="whiteboard-colors" aria-label="Pen color">
            {COLORS.map((value) => <button key={value} className={`color-swatch${color === value ? " color-swatch-active" : ""}`} style={{ "--swatch-color": value }} aria-label={`Set color ${value}`} onClick={() => setColor(value)} />)}
          </div>
          <label className="stroke-size"><span>Size</span><input aria-label="Stroke size" type="range" min="2" max="18" value={size} onChange={(event) => setSize(Number(event.target.value))} /><b>{size}</b></label>
          <button className={`whiteboard-tool bold-tool${boldText ? " whiteboard-tool-active" : ""}`} title="Bold text" aria-label="Bold text" onClick={() => setBoldText(!boldText)}><Bold size={16} /></button>
          <span className="toolbar-divider" />
          <div className="whiteboard-tool-group">
            <button className="whiteboard-tool" title="Undo" aria-label="Undo" onClick={undo} disabled={!canUndo}><Undo2 size={16} /></button>
            <button className="whiteboard-tool" title="Redo" aria-label="Redo" onClick={redo} disabled={!canRedo}><Redo2 size={16} /></button>
            <button className="whiteboard-tool" title="Download page as image" aria-label="Download page as image" onClick={exportImage}><Save size={16} /></button>
            <button className="whiteboard-tool" title="Clear page" aria-label="Clear whiteboard page" onClick={clearBoard}><Trash2 size={16} /></button>
          </div>
          {onPublishNotes && <button className="whiteboard-share" onClick={publishNotes}><Send size={14} />Share notes</button>}
        </div>
      )}
      <div className="whiteboard-viewport">
        <div className="whiteboard-page" style={{ width: `${zoom}%` }}>
          <canvas
            ref={canvasRef}
            className="whiteboard-canvas"
            width={BOARD_WIDTH}
            height={BOARD_HEIGHT}
            onPointerDown={beginDrawing}
            onPointerMove={continueDrawing}
            onPointerUp={finishDrawing}
            onPointerCancel={finishDrawing}
            style={{ cursor: tool === "text" ? "text" : "crosshair" }}
            aria-label={readOnly ? "Shared classroom whiteboard" : "Interactive classroom whiteboard"}
          />
          <canvas
            ref={selectionCanvasRef}
            className="whiteboard-selection-canvas"
            width={BOARD_WIDTH}
            height={BOARD_HEIGHT}
            aria-hidden="true"
          />
          {textPosition && !readOnly && <form className="whiteboard-text-form" onSubmit={addText} onKeyDown={insertLineBreak}>
            <label htmlFor="whiteboard-text">Add board text</label>
            <input id="whiteboard-text" autoFocus value={textValue} onChange={(event) => setTextValue(event.target.value)} placeholder="Type a note..." />
            <button type="submit" className="primary-button">Add text</button>
            <button type="button" className="icon-button" aria-label="Cancel text" onClick={() => setTextPosition(null)}><X size={15} /></button>
          </form>}
        </div>
      </div>
      <div className="whiteboard-footer">
        <span>{readOnly ? "View only · Teacher controls the board" : "Draw, annotate, and save as you teach"}</span>
        <div className="whiteboard-pages">
          {!readOnly && <button className="whiteboard-icon-button" aria-label="Previous page" disabled={pageNumber <= 1} onClick={() => changePage(pageNumber - 1)}><ChevronLeft size={15} /></button>}
          <span>Page {pageNumber} of {pageCount}</span>
          {!readOnly && <><button className="whiteboard-icon-button" aria-label="Next page" disabled={pageNumber >= pageCount} onClick={() => changePage(pageNumber + 1)}><ChevronRight size={15} /></button><button className="whiteboard-add-page" onClick={addPage}><Plus size={14} />Add page</button></>}
        </div>
      </div>
    </section>
  );
}
