// This page contains only raster pixels. Text extraction cannot supply the answers.
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { renderPageAsImage } from "unpdf";
const canvas = createCanvas(1100, 1050);
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#fff";
ctx.fillRect(0, 0, 1100, 1050);
ctx.fillStyle = "#222";
ctx.font = "bold 36px sans-serif";
ctx.fillText("Table 2. Evaluation on the held-out set", 60, 85);
ctx.font = "32px sans-serif";
for (const [index, row] of [
  ["Method", "Recall (%)", "Latency (ms)"],
  ["Juniper", "72.6", "135"],
  ["Larch", "81.3", "208"],
  ["Alder", "76.2", "92"],
].entries()) {
  row.forEach((s, i) => ctx.fillText(s, 60 + i * 335, 180 + index * 70));
  ctx.fillRect(60, 198 + index * 70, 970, 2);
}
ctx.fillText("Figure 1. Error rate (%)", 60, 535);
for (const [i, label] of ["North", "South", "West"].entries()) {
  const height = [182, 90, 250][i];
  ctx.fillStyle = "#555";
  ctx.fillRect(130 + i * 310, 885 - height, 160, height);
  ctx.fillStyle = "#222";
  ctx.fillText(label, 159 + i * 310, 940);
}
ctx.fillRect(65, 885, 950, 3);
const pdf = await PDFDocument.create();
pdf
  .addPage([550, 525])
  .drawImage(await pdf.embedPng(canvas.toBuffer("image/png")), {
    x: 0,
    y: 0,
    width: 550,
    height: 525,
  });
const png = await renderPageAsImage(await pdf.save(), 1, {
  width: 1680,
  canvasImport: () => import("@napi-rs/canvas"),
});
const checks = [
  ["What is the recall of Juniper in Table 2? Return a number only.", /^72\.6\s*%?$/],
  ["What is Alder's latency? Include the unit.", /^92\s*ms\.?$/i],
  ["Which region has the tallest bar? Reply with its name only.", /^west\.?$/i],
  ["What is the value for Cedar? If missing, reply only ABSENT.", /^absent\.?$/i],
];
let passed = 0;
for (const [prompt, expected] of checks) {
  const r = await fetch("http://127.0.0.1:8091/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "digest-vision",
      temperature: 0,
      max_tokens: 64,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: "data:image/png;base64," + Buffer.from(png).toString("base64") },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!r.ok) throw Error("Vision service returned " + r.status);
  const answer = (await r.json()).choices[0].message.content.trim();
  const correct = expected.test(answer);
  if (correct) passed++;
  console.log(correct ? "PASS" : "FAIL", prompt, answer);
}
console.log(passed + "/" + checks.length + " image checks passed");
if (passed !== checks.length) process.exitCode = 1;
