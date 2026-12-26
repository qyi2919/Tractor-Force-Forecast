/* 20 Hz 牵引阻力导入。按行读取，始终保留原始顺序，仅读取实测值。 */
(() => {
  "use strict";

  const dt = 0.05, tolerance = 1e-6, minPoints = 100;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  function number(value, name, line) {
    const s = value.trim();
    if (!numeric.test(s) || !Number.isFinite(Number(s))) {
      throw new Error(`第 ${line} 行的${name}缺失或不是有效数字。`);
    }
    return Number(s);
  }

  // 完整字段匹配，避免把预测阻力、左右分力、归一化阻力等识别为原始阻力。
  const key = value => value.normalize("NFKC").toLowerCase().replace(/[\s_()\[\]]/g, "");
  const force = new Set([
    "forcen", "tractionresistancen", "tractionforcen", "measuredforcen", "actualforcen",
    "牵引阻力n", "实测牵引阻力n", "牵引阻力实测值n", "实测阻力n", "阻力n", "实测n",
    "牵引阻力", "实测牵引阻力", "实测阻力", "牵引阻力牛顿", "实测牵引阻力牛顿"
  ]);
  const time = new Set([
    "timestamp", "timestamps", "times", "time", "t", "ts",
    "时间", "时刻", "时间戳", "时间s", "时刻s", "时间戳s", "时间秒", "时刻秒", "时间戳秒", "目标时刻s"
  ]);
  const yaw = new Set(["yawangle", "yawangledeg", "yaw", "yawdeg", "yawangle°"]);
  for (const label of ["航向角", "偏航角", "航向"]) {
    for (const unit of ["", "度", "°", "deg"]) yaw.add(label + unit);
  }
  const segment = new Set(["段号", "片段号", "连续段号", "segment", "segmentid", "seg"]);
  function column(labels, aliases, name) {
    const first = labels.findIndex(s => aliases.has(s));
    if (first >= 0 && labels.slice(first + 1).some(s => aliases.has(s))) {
      throw new Error(`有多个${name}列，请只保留一个。`);
    }
    return first;
  }

  // CSV 引号内允许逗号、双写引号和换行。逐条处理，不缓存其他传感器列。
  function eachRecord(text, visit) {
    const s = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimEnd();
    if (!s) throw new Error("CSV 没有数据。");
    if (s.includes("\u0000") || s.includes("\uFFFD")) throw new Error("请将文件另存为 UTF-8 CSV。");
    let i = 0, line = 1, firstLine = 1, row = [];
    while (true) {
      let value = "";
      if (s[i] === '"') {
        i++;
        while (true) {
          const end = s.indexOf('"', i);
          if (end < 0) throw new Error(`第 ${firstLine} 行的双引号未闭合。`);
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
          throw new Error(`第 ${line} 行的双引号后有多余字符。`);
        }
      } else {
        const start = i;
        while (i < s.length && s[i] !== "," && s[i] !== "\n") {
          if (s[i] === '"') throw new Error(`第 ${line} 行的双引号位置有误。`);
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
    if (typeof text !== "string") throw new Error("请传入 CSV 文本。");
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
          fi = column(labels, force, "实测阻力");
          ti = column(labels, time, "时间");
          yi = column(labels, yaw, "航向角");
          si = column(labels, segment, "段号");
          if (fi < 0) throw new Error("未找到实测阻力列，请使用 force_N 或 Traction Resistance (N)。");
          if (ti < 0 && width > 1) throw new Error("多列 CSV 需要时间列 time_s，单位为秒。");
          return;
        }
      }
      if (row.length !== width) throw new Error(`第 ${line} 行的列数和首行不一致。`);
      const f = number(row[fi], "实测阻力", line);
      if (f < 0) throw new Error(`第 ${line} 行的实测阻力小于 0 N。`);
      const t = ti < 0 ? count / 20 : number(row[ti], "时间", line);
      const angle = yi < 0 ? 0 : number(row[yi], "航向角", line);
      const group = si < 0 ? "-" : row[si].trim();
      if (!group) throw new Error(`第 ${line} 行缺少段号。`);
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
    if (!parts.length) throw new Error("需要同一段内连续 100 个采样点，请检查数据长度和采样间隔（0.05 秒）。");
    return parts;
  }
  globalThis.ForceCSV = Object.freeze({parse});
})();
