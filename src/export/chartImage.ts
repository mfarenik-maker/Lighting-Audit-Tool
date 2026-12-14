// Draws a donut chart with its legend as a PNG, for placing inside the Excel export.
import type { Slice } from "@/domain/rules";

export const FIXTURE_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#a855f7", "#ec4899", "#84cc16", "#0ea5e9", "#f97316", "#14b8a6", "#eab308", "#8b5cf6"];
export const LAMP_COLORS = ["#f59e0b", "#6366f1", "#22c55e", "#ef4444", "#06b6d4", "#a855f7", "#ec4899", "#84cc16", "#0ea5e9"];

export async function donutPng(title: string, data: Slice[], colors: string[]): Promise<Uint8Array | undefined> {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return undefined;
  const scale = 2; // sharp when zoomed in Excel
  const W = 520, H = 260;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#111827";
  ctx.font = "bold 15px Segoe UI, Arial, sans-serif";
  ctx.fillText(title, 12, 22);

  const cx = 120, cy = 145, r = 95, inner = 55;
  let a = -Math.PI / 2;
  data.forEach((d, i) => {
    const sweep = (d.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a, a + sweep);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    a += sweep;
  });
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#6b7280";
  ctx.font = "12px Segoe UI, Arial, sans-serif";
  ctx.fillText("Total", cx, cy - 6);
  ctx.fillStyle = "#111827";
  ctx.font = "bold 20px Segoe UI, Arial, sans-serif";
  ctx.fillText(total.toLocaleString("en-US"), cx, cy + 18);

  ctx.textAlign = "left";
  ctx.font = "13px Segoe UI, Arial, sans-serif";
  const rows = data.slice(0, 11);
  rows.forEach((d, i) => {
    const y = 55 + i * 19;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(250, y - 10, 11, 11);
    ctx.fillStyle = "#111827";
    ctx.fillText(d.label, 268, y);
    ctx.fillStyle = "#6b7280";
    ctx.textAlign = "right";
    ctx.fillText(`${d.value.toLocaleString("en-US")} · ${((d.value / total) * 100).toFixed(1)}%`, W - 12, y);
    ctx.textAlign = "left";
  });
  if (data.length > rows.length) {
    ctx.fillStyle = "#6b7280";
    ctx.fillText(`+ ${data.length - rows.length} more (see table)`, 268, 55 + rows.length * 19);
  }
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
}
