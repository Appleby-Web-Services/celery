import { formatCurrency } from "@/lib/calculate";
import {
  MARK_COLORS,
  MARK_LEAF_PATH,
  MARK_LEAVES,
  MARK_OFFSET,
  MARK_RIB_PATH,
  MARK_RIB_WIDTH,
  MARK_SIZE,
  MARK_STALK_PATH,
} from "@/lib/mark";
import type { StubModel, StubRow } from "@/lib/stub";

/*
  The pay stub as a PNG, drawn straight onto a canvas.

  Serialising the DOM (html-to-image and friends) would mean a dependency and
  a copy of the page's CSS and fonts inlined into an SVG. The stub is a dozen
  lines of text and a few rules, so it is drawn by hand from the same model
  the page renders. The image is always the light, paper version, whatever
  theme the page is in: it is going to be pasted somewhere else.
*/

const W = 720;
const MARGIN = 40;
const PAD = 36;
const SCALE = 2;

const FIGURE =
  '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
const TEXT = '"Satoshi", "Helvetica Neue", Arial, sans-serif';

const COLOR = {
  page: MARK_COLORS.cream,
  paper: "#ffffff",
  edge: "#c1bdb5",
  rule: "#d4d1ca",
  ink: MARK_COLORS.ink,
  soft: MARK_COLORS.soft,
  green: MARK_COLORS.stalk,
};

type Line =
  | { type: "row"; row: StubRow; soft?: boolean; bold?: boolean }
  | { type: "rule"; double?: boolean }
  | { type: "gap"; size: number };

function drawMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  const k = size / MARK_SIZE;
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((-7 * Math.PI) / 180);
  ctx.translate(-size / 2, -size / 2);
  ctx.scale(k, k);
  ctx.translate(MARK_OFFSET.x, MARK_OFFSET.y);
  ctx.fillStyle = MARK_COLORS.leaf;
  for (const leaf of MARK_LEAVES) {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate((leaf.rotate * Math.PI) / 180);
    ctx.scale(leaf.scale, leaf.scale);
    ctx.fill(new Path2D(MARK_LEAF_PATH));
    ctx.restore();
  }
  ctx.fillStyle = MARK_COLORS.stalk;
  ctx.fill(new Path2D(MARK_STALK_PATH));
  ctx.strokeStyle = MARK_COLORS.leaf;
  ctx.lineWidth = MARK_RIB_WIDTH;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D(MARK_RIB_PATH));
  ctx.restore();
}

/** The slip's outline: punched along the top, torn to a zigzag below. */
function paperPath(x: number, y: number, w: number, h: number): Path2D {
  const path = new Path2D();
  const hole = 5;
  const pitch = 20;
  const holes = Math.floor(w / pitch);
  const first = x + (w - (holes - 1) * pitch) / 2;
  path.moveTo(x, y);
  for (let i = 0; i < holes; i++) {
    const cx = first + i * pitch;
    path.lineTo(cx - hole, y);
    path.arc(cx, y, hole, Math.PI, 0, true);
  }
  path.lineTo(x + w, y);
  path.lineTo(x + w, y + h);
  const teeth = Math.round(w / 16);
  const tooth = w / teeth;
  for (let i = 0; i < teeth; i++) {
    path.lineTo(x + w - (i + 0.5) * tooth, y + h - tooth / 2);
    path.lineTo(x + w - (i + 1) * tooth, y + h);
  }
  path.closePath();
  return path;
}

async function loadFonts() {
  if (!("fonts" in document)) return;
  try {
    await Promise.all([
      document.fonts.load(`700 40px ${FIGURE}`),
      document.fonts.load(`500 16px ${FIGURE}`),
      document.fonts.load(`500 16px ${TEXT}`),
      document.fonts.load(`700 16px ${TEXT}`),
    ]);
  } catch {
    /* Draw with whatever is available. */
  }
}

export async function renderStubImage(stub: StubModel): Promise<Blob> {
  await loadFonts();

  const home = stub.homeCurrency;
  const lines: Line[] = [];
  const row = (r: StubRow, opts: { soft?: boolean; bold?: boolean } = {}) =>
    lines.push({ type: "row", row: r, ...opts });

  if (stub.currenciesDiffer) {
    row(
      {
        label: `Gross pay, in ${stub.payCurrency}`,
        amount: formatCurrency(stub.grossPay, stub.payCurrency, {
          showCode: false,
        }),
      },
      { soft: true },
    );
  }
  row({
    label: stub.currenciesDiffer ? `Gross pay, in ${home}` : "Gross pay",
    amount: formatCurrency(stub.gross, home, { showCode: false }),
  });
  if (stub.taxed) {
    lines.push({ type: "gap", size: 6 });
    for (const d of stub.deductions) row(d, { soft: true });
    if (stub.totalTax) {
      lines.push({ type: "rule" });
      row(stub.totalTax);
    }
  }
  lines.push({ type: "rule", double: true });

  const ROW = 30;
  const bodyHeight = lines.reduce(
    (h, l) => h + (l.type === "row" ? ROW : l.type === "rule" ? 16 : l.size),
    0,
  );
  const HEADER = 118;
  const NET = 118;
  const TOTALS = stub.totals.length > 0 ? stub.totals.length * ROW + 12 : 0;
  const COUNTERFOIL = 96;
  const paperH = 22 + HEADER + bodyHeight + NET + TOTALS + COUNTERFOIL + 22;
  const H = MARGIN + paperH + 56;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, W, H);

  // Paper
  const px = MARGIN;
  const py = MARGIN;
  const pw = W - MARGIN * 2;
  const paper = paperPath(px, py, pw, paperH);
  ctx.save();
  ctx.shadowColor = "rgba(60, 55, 30, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = COLOR.paper;
  ctx.fill(paper);
  ctx.restore();
  ctx.strokeStyle = COLOR.edge;
  ctx.lineWidth = 1;
  ctx.stroke(paper);

  const left = px + PAD;
  const right = px + pw - PAD;
  let y = py + 22;

  // Header: stamp, wordmark, what and where
  drawMark(ctx, left - 6, y + 2, 56);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COLOR.green;
  ctx.font = `700 30px ${FIGURE}`;
  ctx.fillText("celery", left + 58, y + 40);
  ctx.textAlign = "right";
  ctx.fillStyle = COLOR.ink;
  ctx.font = `600 17px ${TEXT}`;
  ctx.fillText(`${stub.kind}, ${stub.rate}`, right, y + 26);
  ctx.fillStyle = COLOR.soft;
  ctx.font = `500 15px ${TEXT}`;
  ctx.fillText(
    stub.year === null ? stub.place : `${stub.place}, ${stub.year}`,
    right,
    y + 48,
  );
  ctx.textAlign = "left";
  y += 78;
  ctx.strokeStyle = COLOR.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += HEADER - 78;

  // Ledger
  for (const line of lines) {
    if (line.type === "gap") {
      y += line.size;
    } else if (line.type === "rule") {
      ctx.strokeStyle = line.double ? COLOR.ink : COLOR.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, y + 4);
      ctx.lineTo(right, y + 4);
      if (line.double) {
        ctx.moveTo(left, y + 8);
        ctx.lineTo(right, y + 8);
      }
      ctx.stroke();
      y += 16;
    } else {
      ctx.fillStyle = line.soft ? COLOR.soft : COLOR.ink;
      ctx.font = `500 16px ${TEXT}`;
      ctx.textAlign = "left";
      ctx.fillText(line.row.label, left, y + 8);
      const labelW = ctx.measureText(line.row.label).width;
      ctx.font = `500 16px ${FIGURE}`;
      ctx.textAlign = "right";
      ctx.fillText(line.row.amount, right, y + 8);
      const amountW = ctx.measureText(line.row.amount).width;
      // Dotted leader between the two
      ctx.save();
      ctx.strokeStyle = COLOR.rule;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([1.5, 5]);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(left + labelW + 10, y + 5);
      ctx.lineTo(right - amountW - 10, y + 5);
      ctx.stroke();
      ctx.restore();
      y += ROW;
    }
  }

  // Net
  ctx.textAlign = "left";
  ctx.fillStyle = COLOR.ink;
  ctx.font = `600 17px ${TEXT}`;
  ctx.fillText("Take-home pay", left, y + 30);
  ctx.fillStyle = COLOR.green;
  ctx.font = `700 52px ${FIGURE}`;
  const netText = formatCurrency(stub.net, home, { showCode: false });
  ctx.fillText(netText, left - 2, y + 86);
  const netW = ctx.measureText(netText).width;
  ctx.fillStyle = COLOR.soft;
  ctx.font = `500 16px ${FIGURE}`;
  ctx.fillText(`${home} /year`, left + netW + 12, y + 86);
  y += NET;

  if (stub.totals.length > 0) {
    for (const t of stub.totals) {
      ctx.fillStyle = COLOR.soft;
      ctx.font = `500 16px ${TEXT}`;
      ctx.textAlign = "left";
      ctx.fillText(t.label, left, y + 8);
      ctx.fillStyle = COLOR.ink;
      ctx.font = `500 16px ${FIGURE}`;
      ctx.textAlign = "right";
      ctx.fillText(t.amount, right, y + 8);
      y += ROW;
    }
    y += 12;
  }

  // Perforation and counterfoil
  ctx.save();
  ctx.strokeStyle = COLOR.edge;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(px + 1, y);
  ctx.lineTo(px + pw - 1, y);
  ctx.stroke();
  ctx.restore();
  const colW = (right - left) / stub.periods.length;
  stub.periods.forEach((p, i) => {
    const cx = left + colW * i;
    ctx.textAlign = "left";
    ctx.fillStyle = COLOR.soft;
    ctx.font = `500 14px ${TEXT}`;
    ctx.fillText(p.label, cx, y + 36);
    ctx.fillStyle = COLOR.ink;
    ctx.font = `600 19px ${FIGURE}`;
    ctx.fillText(p.amount, cx, y + 62);
  });

  // Credit, on the page below the slip
  const footY = py + paperH + 34;
  ctx.textAlign = "left";
  ctx.fillStyle = COLOR.soft;
  ctx.font = `500 13px ${TEXT}`;
  ctx.fillText(
    stub.year === null
      ? "Pay before tax."
      : stub.approximate
        ? `${stub.year} brackets, single filer. Approximate for this place.`
        : `${stub.year} brackets, single filer. An estimate, not tax advice.`,
    px,
    footY,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = COLOR.green;
  ctx.font = `700 14px ${FIGURE}`;
  ctx.fillText("celery.info", px + pw, footY);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/png",
    );
  });
}

/** Saves the image as a file: the fallback when the clipboard refuses it. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Puts the image on the clipboard. Resolves false where the browser has no
 * image clipboard or refuses the write, so the caller can download instead.
 */
export async function copyBlobToClipboard(
  blob: Promise<Blob>,
): Promise<boolean> {
  if (
    typeof ClipboardItem === "undefined" ||
    !navigator.clipboard ||
    !("write" in navigator.clipboard)
  ) {
    return false;
  }
  try {
    /* Safari only accepts the write inside the click if the item is created
       synchronously, so the pending image is handed over as a promise. */
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}
