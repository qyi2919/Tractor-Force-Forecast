/* Import 20 Hz draft force measurements in the original row order. */
(() => {
  "use strict";

  const dt = 0.05, tolerance = 1e-6, minPoints = 100;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  function number(value, name, line) {
    const s = value.trim();
    if (!numeric.test(s) || !Number.isFinite(Number(s))) {
      throw new Error(`The ${name} value on line ${line} is missing or invalid.`);
    }
    return Number(s);
  }

  // Match whole headers to exclude predictions, side forces and normalized values.
  const key = value => value.normalize("NFKC").toLowerCase().replace(/[\s_()\[\]]/g, "");
  const force = new Set([
    "forcen", "tractionresistancen", "tractionforcen", "measuredforcen", "actualforcen",
    "draftforcen", "measureddraftforcen", "actualdraftforcen",
    "\u7275\u5f15\u963b\u529bn", "\u5b9e\u6d4b\u7275\u5f15\u963b\u529bn", "\u7275\u5f15\u963b\u529b\u5b9e\u6d4b\u503cn", "\u5b9e\u6d4b\u963b\u529bn", "\u963b\u529bn", "\u5b9e\u6d4bn",
    "\u7275\u5f15\u963b\u529b", "\u5b9e\u6d4b\u7275\u5f15\u963b\u529b", "\u5b9e\u6d4b\u963b\u529b", "\u7275\u5f15\u963b\u529b\u725b\u987f", "\u5b9e\u6d4b\u7275\u5f15\u963b\u529b\u725b\u987f"
  ]);
  const time = new Set([
    "timestamp", "timestamps", "times", "time", "t", "ts",
    "\u65f6\u95f4", "\u65f6\u523b", "\u65f6\u95f4\u6233", "\u65f6\u95f4s", "\u65f6\u523bs", "\u65f6\u95f4\u6233s", "\u65f6\u95f4\u79d2", "\u65f6\u523b\u79d2", "\u65f6\u95f4\u6233\u79d2", "\u76ee\u6807\u65f6\u523bs"
  ]);
  const yaw = new Set(["yawangle", "yawangledeg", "yaw", "yawdeg", "yawangle\xb0"]);
  for (const label of ["\u822a\u5411\u89d2", "\u504f\u822a\u89d2", "\u822a\u5411"]) {
    for (const unit of ["", "\u5ea6", "\xb0", "deg"]) yaw.add(label + unit);
  }
  const segment = new Set(["\u6bb5\u53f7", "\u7247\u6bb5\u53f7", "\u8fde\u7eed\u6bb5\u53f7", "segment", "segmentid", "seg"]);
  function column(labels, aliases, name) {
    const first = labels.findIndex(s => aliases.has(s));
    if (first >= 0 && labels.slice(first + 1).some(s => aliases.has(s))) {
      throw new Error(`Multiple ${name} columns found. Keep only one.`);
    }
    return first;
  }

  // Read one record at a time. Quoted fields can contain commas, doubled quotes and line breaks.
  function eachRecord(text, visit) {
    const s = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimEnd();
    if (!s) throw new Error("The CSV file is empty.");
    if (s.includes("\u0000") || s.includes("\uFFFD")) throw new Error("Save the file as a UTF-8 CSV and try again.");
    let i = 0, line = 1, firstLine = 1, row = [];
    while (true) {
      let value = "";
      if (s[i] === '"') {
        i++;
        while (true) {
          const end = s.indexOf('"', i);
          if (end < 0) throw new Error(`A quoted field starting on line ${firstLine} is missing its closing quote.`);
          const part = s.slice(i, end);
          value += part;
          if (part.includes("\n")) line += part.split("\n").length - 1;
          i = end + 1;
          if (s[i] !== '"') break;
          value += '"';
          i++;
        }
        while (s[i] === " " || s[i] === "\t") i++;
        if (i < s.length && s[i] !== "," && s[i] !== "\n") {
          throw new Error(`Unexpected characters after a closing quote on line ${line}.`);
        }
      } else {
        const start = i;
        while (i < s.length && s[i] !== "," && s[i] !== "\n") {
          if (s[i] === '"') throw new Error(`Unexpected quote on line ${line}.`);
          i++;
        }
        value = s.slice(start, i);
      }
      row.push(value);
      if (s[i] === ",") {
        i++;
        continue;
      }
      visit(row, firstLine);
      if (i === s.length) break;
      row = [];
      i++;
      firstLine = ++line;
    }
  }

  function parse(text) {
    if (typeof text !== "string") throw new Error("Provide CSV text.");
    let width = 0, ti = -1, fi = -1, yi = -1, si = -1, count = 0;
    let lastT, lastYaw, lastSegment, part;
    const parts = [];
    eachRecord(text, (row, line) => {
      if (!width) {
        width = row.length;
        if (width === 1 && numeric.test(row[0].trim())) {
          fi = 0;
        } else {
          const labels = row.map(key);
          fi = column(labels, force, "measured force");
          ti = column(labels, time, "time");
          yi = column(labels, yaw, "yaw angle");
          si = column(labels, segment, "segment ID");
          if (fi < 0) throw new Error("No measured force column found. Use force_N, Draft Force (N) or Traction Resistance (N).");
          if (ti < 0 && width > 1) throw new Error("For a CSV with multiple columns, include time_s in seconds.");
          return;
        }
      }
      if (row.length !== width) throw new Error(`Line ${line} has a different number of columns than the first line.`);
      const f = number(row[fi], "measured force", line);
      if (f < 0) throw new Error(`The measured force on line ${line} is below 0 N.`);
      const t = ti < 0 ? count / 20 : number(row[ti], "time", line);
      const angle = yi < 0 ? 0 : number(row[yi], "yaw angle", line);
      const group = si < 0 ? "-" : row[si].trim();
      if (!group) throw new Error(`Missing segment ID on line ${line}.`);
      const angleChange = Math.abs((angle - lastYaw) % 360);
      if (!part || group !== lastSegment || Math.abs(t - lastT - dt) > tolerance ||
          Math.min(angleChange, 360 - angleChange) > 45) {
        if (part && part.f.length >= minPoints) parts.push(part);
        part = { id: part ? part.id + 1 : 1, t: [], f: [] };
      }
      part.t.push(t);
      part.f.push(f);
      count++;
      lastT = t;
      lastYaw = angle;
      lastSegment = group;
    });
    if (part && part.f.length >= minPoints) parts.push(part);
    if (!parts.length) throw new Error("A segment needs at least 100 consecutive samples spaced 0.05 seconds apart. Check the sample count and timestamps.");
    return parts;
  }
  globalThis.ForceCSV = Object.freeze({parse});
})();
