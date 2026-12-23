(function () {
  "use strict";
  const host = document.getElementById("tkpr-app");
  if (!host) return;
  ("use strict");
  const PriceReview = (() => {
    const trim = (x) => String(x ?? "").trim();
    function check(good, msg) {
      if (!good) throw Error(msg);
    }
    function parseCSV(source) {
      const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
      check(
        !text.includes("\ufffd") && !text.includes("\0"),
        "Save the file as UTF-8 CSV.",
      );
      const sample = text.split("\n").find((s) => s.trim()) || "";
      const sep = [",", "\t", ";"].sort(
        (a, b) => sample.split(b).length - sample.split(a).length,
      )[0];
      const rows = [];
      let value = "",
        row = [],
        quoted = false,
        ended = false;
      for (let i = 0; i <= text.length; i++) {
        const ch = text[i] ?? "\n";
        if (quoted) {
          if (ch === '"') {
            if (text[i + 1] === '"') {
              value += '"';
              i++;
            } else {
              quoted = false;
              ended = true;
            }
          } else value += ch;
        } else if (ch === sep || ch === "\n") {
          row.push(trim(value));
          check(row.length <= 256, "Use 256 columns or fewer.");
          value = "";
          ended = false;
          if (ch === "\n") {
            if (row.some(Boolean)) rows.push(row);
            row = [];
          }
        } else if (ch === '"' && !value && !ended) quoted = true;
        else {
          check(
            !ended || !ch.trim(),
            "Unexpected text after a quoted field. Check the delimiter.",
          );
          value += ch;
        }
      }
      check(!quoted, "Unclosed quoted field.");
      return rows;
    }
    function number(value) {
      const s = trim(value);
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,6})?$/.test(s)) return null;
      const v = Number(s.replace(/,/g, ""));
      return v <= 1e9 ? v : null;
    }
    function indexOfRows(items) {
      const m = new Map();
      for (const [i, r] of items.entries()) {
        let id = trim(r.sku);
        check(
          id && id !== "#FORMULA!" && id !== "#INVALID!",
          "Missing or invalid SKU at data row " +
            (i + 1) +
            ". Use text values for item codes.",
        );
        if (!m.has(id)) m.set(id, []);
        m.get(id).push(r);
      }
      return m;
    }
    function analyze(files, margin = 25, currency = "USD") {
      check(
        Number.isFinite(margin) && margin >= 0 && margin <= 95,
        "Use a target between 0% and 95%.",
      );
      check(
        files.old?.length && files.fresh?.length,
        "Select both cost lists.",
      );
      const a = indexOfRows(files.old),
        b = indexOfRows(files.fresh),
        sales = indexOfRows(files.sales || []),
        kits = indexOfRows(files.kits || []);
      const base = new Map(),
        result = [];
      function cost(o) {
        if (o.currency && trim(o.currency).toUpperCase() !== currency)
          return "Currency mismatch";
        const p = trim(o.pack) === "" ? 1 : number(o.pack),
          v = number(o.cost);
        if (!Number.isInteger(p) || p < 1) return "Invalid pack size";
        if (v === null || v === 0) return "Missing or invalid cost";
        return { unit: v / p, pack: p };
      }
      for (const sku of new Set([...a.keys(), ...b.keys()])) {
        let prev = a.get(sku) || [],
          next = b.get(sku) || [],
          o = prev[0],
          n = next[0],
          x = o && cost(o),
          y = n && cost(n);
        let reason =
          prev.length > 1 || next.length > 1
            ? "Duplicate SKU in cost list"
            : typeof x === "string"
              ? x
              : typeof y === "string"
                ? y
                : !o
                  ? "New SKU"
                  : !n
                    ? "Missing from new list"
                    : x.pack !== y.pack
                      ? "Pack size changed"
                      : null;
        base.set(sku, {
          sku,
          name: trim(n?.name || o?.name),
          old: prev.length === 1 ? x?.unit : null,
          new: next.length === 1 ? y?.unit : null,
          packOld: x?.pack,
          packNew: y?.pack,
          reason,
        });
      }
      for (const [sku, lines] of kits) {
        if (base.has(sku)) {
          base.get(sku).reason = "Kit SKU also in cost list";
          continue;
        }
        let old = 0,
          fresh = 0,
          reason = null,
          seen = new Set();
        for (const l of lines) {
          const k = trim(l.component),
            c = base.get(k),
            qty = number(l.qty);
          if (!c || c.reason || kits.has(k) || !qty || seen.has(k)) {
            reason = "Check kit component " + (k || "(blank)");
            break;
          }
          seen.add(k);
          old += qty * c.old;
          fresh += qty * c.new;
        }
        base.set(sku, {
          sku,
          name: trim(lines[0].name) || "Kit",
          kit: true,
          reason,
          old: reason ? null : old,
          new: reason ? null : fresh,
        });
      }
      for (const id of sales.keys())
        if (!base.has(id))
          base.set(id, { sku: id, reason: "No supplier cost record" });
      for (const [sku, item] of base) {
        const list = sales.get(sku) || [{}],
          cnt = new Map();
        for (const s of list) {
          let k = trim(s.customer).toLowerCase();
          cnt.set(k, (cnt.get(k) || 0) + 1);
        }
        const mixed = list.length > 1 && cnt.has("");
        for (const s of list) {
          const r = {
            ...item,
            customer: trim(s.customer),
            name: item.name || trim(s.name),
            target: margin,
          };
          let flag = trim(s.locked).toLowerCase(),
            locked = ["yes", "y", "1", "true", "fixed"].includes(flag);
          const vol = number(s.units),
            price = number(s.price);
          if (!r.reason && sales.has(sku)) {
            if (cnt.get(r.customer.toLowerCase()) > 1 || mixed)
              r.reason = "Duplicate or unnamed sales segment";
            else if (s.currency && trim(s.currency).toUpperCase() !== currency)
              r.reason = "Sales currency mismatch";
            else if (
              !locked &&
              !["", "no", "n", "0", "false", "open"].includes(flag)
            )
              r.reason = "Invalid fixed-price flag";
            else if (trim(s.price) && !price)
              r.reason = "Invalid selling price";
            else if (trim(s.units) && vol === null)
              r.reason = "Invalid monthly units";
          }
          r.locked = locked;
          r.units = vol;
          r.price = price;
          if (r.reason) {
            r.status =
              r.reason === "New SKU"
                ? "New"
                : r.reason === "Missing from new list"
                  ? "Missing"
                  : "Check data";
            result.push(r);
            continue;
          }
          r.delta = r.new - r.old;
          r.change = (100 * r.delta) / r.old;
          if (vol !== null) r.impact = r.delta * vol;
          if (price) {
            r.margin = (100 * (price - r.new)) / price;
            r.before = (100 * (price - r.old)) / price;
          }
          const cents = (r.new * 10000) / (100 - margin);
          const floor =
            Math.ceil(cents - Number.EPSILON * Math.abs(cents) * 4) / 100;
          r.floor = floor;
          r.below = !!price && r.margin < margin - 1e-9;
          if (!locked && r.below) r.suggested = floor;
          r.status =
            locked && r.below
              ? "Renegotiate"
              : price && price < r.new
                ? "Below cost"
                : r.below
                  ? "Low margin"
                  : price
                    ? "On target"
                    : r.delta > 0
                      ? "Cost up"
                      : r.delta < 0
                        ? "Cost down"
                        : "Unchanged";
          result.push(r);
        }
      }
      return result;
    }
    function summary(rows) {
      let risk = 0,
        savings = 0,
        volume = 0,
        valid = 0,
        low = 0,
        issues = 0,
        up = 0,
        down = 0,
        same = 0;
      for (const r of rows) {
        if (r.reason) {
          issues++;
          continue;
        }
        valid++;
        if (r.delta > 0) up++;
        else if (r.delta < 0) down++;
        else same++;
        if (r.below) low++;
        if (r.impact != null) {
          volume++;
          risk += Math.max(0, r.impact);
          savings += Math.max(0, -r.impact);
        }
      }
      return { risk, savings, volume, valid, low, issues, up, down, same };
    }
    function csv(rows) {
      return (
        "\uFEFF" +
        rows
          .map((line) =>
            line
              .map((x) => {
                if (typeof x === "number") return String(+x.toFixed(8));
                let s = String(x ?? "");
                if (/^[\s\u0000-\u001f]*[=+@-]/.test(s)) s = "'" + s;
                return '"' + s.replace(/"/g, '""') + '"';
              })
              .join(","),
          )
          .join("\r\n")
      );
    }
    return { analyze, summary, parseCSV, csv, check };
  })();

  ("use strict");
  // Local reader for simple Excel data tables. No formulas, links, or macros run.
  async function workbook(file) {
    const check = PriceReview.check,
      bytes = new Uint8Array(await file.arrayBuffer()),
      d = new DataView(bytes.buffer),
      u16 = (i) => d.getUint16(i, true),
      u32 = (i) => d.getUint32(i, true),
      decode = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
    let end = bytes.length - 22;
    while (end >= 0 && end > bytes.length - 65560 && u32(end) !== 0x06054b50)
      end--;
    check(
      end >= 0 && u32(end) === 0x06054b50,
      "Invalid XLSX. Save as UTF-8 CSV and retry.",
    );
    const index = new Map();
    let ptr = u32(end + 16),
      total = 0;
    check(
      u16(end + 10) < 2048,
      "Too many workbook parts. Export a single CSV.",
    );
    for (let i = 0; i < u16(end + 10); i++) {
      check(u32(ptr) === 0x02014b50, "Invalid XLSX directory.");
      const len = u16(ptr + 28),
        path = decode(bytes.subarray(ptr + 46, ptr + 46 + len));
      index.set(path, {
        offset: u32(ptr + 42),
        method: u16(ptr + 10),
        size: u32(ptr + 20),
        raw: u32(ptr + 24),
      });
      ptr += 46 + len + u16(ptr + 30) + u16(ptr + 32);
    }
    async function xml(path) {
      const f = index.get(path);
      check(
        f && u32(f.offset) === 0x04034b50,
        "Unsupported sheet. Please export a CSV.",
      );
      const start = f.offset + 30 + u16(f.offset + 26) + u16(f.offset + 28);
      check(
        f.raw <= 24000000 && f.size + start <= bytes.length,
        "Excel sheet too large. Export as CSV.",
      );
      let chunk = bytes.subarray(start, start + f.size);
      if (f.method === 8) {
        const reader = new Blob([chunk])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw"))
          .getReader();
        let pos = 0;
        chunk = new Uint8Array(f.raw);
        while (true) {
          let { done, value } = await reader.read();
          if (done) break;
          check(pos + value.length <= f.raw, "Malformed XLSX.");
          chunk.set(value, pos);
          pos += value.length;
        }
        check(pos === f.raw, "Incomplete Excel file.");
      } else
        check(
          f.method === 0 && f.size === f.raw,
          "Unsupported compression. Export a CSV.",
        );
      total += chunk.length;
      check(total < 42000000, "Open a smaller workbook.");
      const src = decode(chunk);
      check(!/<!DOCTYPE|<!ENTITY/i.test(src), "Unsupported XML.");
      const doc = new DOMParser().parseFromString(src, "application/xml");
      check(!doc.querySelector("parsererror"), "Invalid worksheet.");
      return doc;
    }
    const tags = (node, key) =>
        Array.from(node.getElementsByTagNameNS("*", key)),
      strings = (el) =>
        tags(el, "t")
          .map((t) => t.textContent)
          .join("");
    let book = await xml("xl/workbook.xml"),
      rel = await xml("xl/_rels/workbook.xml.rels");
    const paths = new Map(
      tags(rel, "Relationship").map((el) => [
        el.getAttribute("Id"),
        el.getAttribute("Target"),
      ]),
    );
    const sheets = tags(book, "sheet")
      .filter(
        (el) => !["hidden", "veryHidden"].includes(el.getAttribute("state")),
      )
      .map((el) => ({
        name: el.getAttribute("name"),
        path: paths.get(el.getAttribute("r:id")),
      }));
    check(sheets.length, "No visible sheets.");
    let shared = index.has("xl/sharedStrings.xml")
      ? tags(await xml("xl/sharedStrings.xml"), "si").map(strings)
      : [];
    const initial = total;
    return {
      names: sheets.map((x) => x.name),
      async read(n) {
        total = initial;
        let path = sheets[n].path || "";
        let doc = await xml(
          path.startsWith("/") ? path.slice(1) : "xl/" + path,
        );
        const rows = [];
        for (const row of tags(doc, "row")) {
          let out = [];
          for (const c of tags(row, "c")) {
            let col = 0;
            for (const l of (c.getAttribute("r") || "").match(/^[A-Z]+/)?.[0] ||
              "")
              col = col * 26 + l.charCodeAt(0) - 64;
            let v = tags(c, "v")[0]?.textContent ?? "",
              type = c.getAttribute("t");
            if (tags(c, "f").length) v = "#FORMULA!";
            else if (type === "s") v = shared[Number(v)] ?? "";
            else if (type === "inlineStr") v = strings(c);
            else if (["e", "d", "b"].includes(type)) v = "#INVALID!";
            else if (v && (!type || type === "n"))
              v = { numeric: String(Number(v)) };
            if (!v) continue;
            check(col > 0 && col <= 256, "Use up to 256 columns.");
            out[col - 1] = v;
          }
          if (out.length) rows.push(Array.from(out, (v) => v ?? ""));
        }
        return rows;
      },
    };
  }

  ("use strict");
  const $ = (s) => host.querySelector(s),
    el = (id) => host.querySelector("#" + id),
    esc = (x) =>
      String(x ?? "").replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      );
  const { analyze, summary, csv, parseCSV, check } = PriceReview;
  const icons = {
    upload: "M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5",
    download: "M12 3v13m-6-6 6 6 6-6M4 16v5h16v-5",
    lock: "M5 10h14v11H5zm3 0V7a4 4 0 1 1 8 0v3M12 14v3",
    search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
    down: "M2 5l8 8 4-4 8 9m-7 0h7v-7",
    up: "M2 18l8-8 4 4 8-9m-7 0h7v7",
    flag: "M5 21V3m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0",
  };
  function icon(n) {
    return (
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      icons[n] +
      '"/></svg>'
    );
  }
  host
    .querySelectorAll("[data-icon]")
    .forEach((x) => (x.innerHTML = icon(x.dataset.icon)));
  const sampleRows = [
    ["BR-101", "Ceramic brake pads", 32, 39.5, 48, 140],
    ["FL-220", "Oil filter", 6, 7.25, 9.5, 560],
    ["SH-340", "Rear shock absorber", 68, 78, 108, 56],
    ["BT-114", "Timing belt", 23, 28, 35, 88],
    ["CL-510", "Clutch plate", 60, 72, 69, 32],
    ["WP-430", "Water pump", 33, 36, 52, 106],
    ["SP-604", "Spark plug", 28, 32, 6, 480, 8],
    ["BL-073", "Wheel bearing", 12, 14, 22, 90],
    ["AR-932", "Air filter", 10, 9.5, 18, 210],
    ["TN-485", "Belt tensioner", 43, 40, 55, 60],
    ["HS-424", "Radiator hose", 11, 11, 16, 120],
    ["SH-108", "Front strut", 63, 64, 99, 42],
    ["BU-735", "Suspension bush", 36, 44, 13, 60, 4],
    ["LB-203", "Indicator bulb", 16, 18, 3.4, 420, 10],
    ["CL-824", "Coolant cap", 4, 3.5, 7, 88],
    ["FC-099", "Fuel cap", 4, 4, 8, 111],
    ["DS-395", "Front brake disc", 48, 51, 70, 48],
    ["BR-402", "Brake fluid", 6, 7, 12, 90],
    ["EP-912", "Exhaust gasket", 9, 8.75, 13, 78],
    ["TS-729", "Thermostat", 15, 15, 22, 33],
    ["GT-811", "Gasket set", 50, 62, 80, 20, 5, 6],
    ["WS-837", "Wiper blade", 9, null, 17, 46],
    ["BS-002", "Battery sensor", null, 20, null, null],
  ];
  function samples() {
    const data = {
      old: [],
      fresh: [],
      sales: [],
      kits: [
        {
          sku: "KIT-10",
          name: "Brake service kit",
          component: "BR-101",
          qty: 1,
        },
        {
          sku: "KIT-10",
          name: "Brake service kit",
          component: "DS-395",
          qty: 2,
        },
      ],
    };
    for (const [
      sku,
      name,
      old,
      next,
      price,
      units,
      pack = 1,
      newPack = pack,
    ] of sampleRows) {
      if (old) data.old.push({ sku, name, cost: old, pack });
      if (next) data.fresh.push({ sku, name, cost: next, pack: newPack });
      if (price)
        data.sales.push({
          sku,
          price,
          units,
          customer: sku === "FL-220" ? "Fleet contract" : "Retail",
          locked: sku === "FL-220" ? "Yes" : "No",
        });
    }
    data.sales.push({
      sku: "KIT-10",
      price: 175,
      units: 24,
      customer: "Trade",
      locked: "No",
    });
    return data;
  }
  let data = samples(),
    sample = true,
    currency = "USD",
    margin = 25,
    rows = [],
    filtered = [],
    filter = "All",
    page = 0,
    sortBy = "impact",
    direction = -1;
  const pageSize = 20,
    fmt = (v, d = 2) =>
      v == null
        ? "—"
        : v.toLocaleString("en-US", {
            minimumFractionDigits: d,
            maximumFractionDigits: d,
          }),
    money = (v) =>
      v == null ? "—" : (currency === "USD" ? "$" : currency + " ") + fmt(v),
    pct = (v) => (v == null ? "—" : fmt(v, 1) + "%"),
    signed = (v) => (v == null ? "—" : (v > 0 ? "+" : "") + fmt(v)),
    unit = (v) =>
      v == null
        ? "—"
        : fmt(v, Math.abs(v * 100 - Math.round(v * 100)) > 1e-7 ? 6 : 2);
  const filters = {
    All: () => true,
    "Below target": (r) => r.below,
    "Cost up": (r) => r.delta > 0,
    "Cost down": (r) => r.delta < 0,
    "Fixed prices": (r) => r.locked,
    Kits: (r) => r.kit,
    "Check data": (r) => r.status === "Check data",
    New: (r) => r.status === "New",
    Missing: (r) => r.status === "Missing",
  };
  function modal(title, html) {
    el("dialogTitle").textContent = title;
    el("body").innerHTML = html;
    if (!el("modal").open) el("modal").showModal();
    el("modal").scrollTop = 0;
  }
  $(".close").onclick = () => el("modal").close();
  el("modal").onclose = () => el("body").replaceChildren();
  function render() {
    rows = analyze(data, margin, currency);
    el("target").value = margin;
    el("currency").textContent = currency;
    el("reset").hidden = sample;
    el("context").textContent = sample
      ? "SAMPLE DATA   /   AUTO PARTS"
      : "YOUR FILES   /   " + currency;
    const s = summary(rows),
      bars = [
        ["Up", s.up, "#d76c4a"],
        ["Down", s.down, "#18957e"],
        ["Flat", s.same, "#a0b6c0"],
      ];
    function stat(name, ic, value, sub) {
      return (
        '<div class="stat"><div class="label">' +
        icon(ic) +
        name +
        "</div><b>" +
        value +
        "</b><small>" +
        sub +
        "</small></div>"
      );
    }
    const priced = rows.filter((r) => r.margin != null).length;
    el("metrics").innerHTML =
      stat(
        "Monthly profit at risk",
        "down",
        s.volume ? money(s.risk) : "—",
        s.volume ? "From cost increases only" : "Add monthly sales units",
      ) +
      stat(
        "Monthly savings",
        "up",
        s.volume ? money(s.savings) : "—",
        s.volume ? "From cost decreases only" : "Add monthly sales units",
      ) +
      stat(
        "Below target margin",
        "flag",
        priced ? s.low + " / " + priced : "—",
        priced
          ? "At a " + margin + "% gross margin target"
          : "Add selling prices",
      ) +
      '<div class="stat"><div class="label">Cost movements</div><div class="split">' +
      bars
        .filter((x) => x[1])
        .map(
          ([n, v, c]) => '<i style="flex:' + v + ";background:" + c + '"></i>',
        )
        .join("") +
      '</div><div class="key">' +
      bars
        .map(
          ([n, v, c]) =>
            '<small style="--dot:' + c + '">' + v + " " + n + "</small>",
        )
        .join("") +
      "</div></div>";
    el("notice").innerHTML =
      s.valid < rows.length || s.volume < s.valid || priced < s.valid
        ? '<div class="alert ' +
          (sample ? "quiet" : "warn") +
          '">' +
          s.volume +
          " of " +
          rows.length +
          " lines included in monthly totals. " +
          (s.issues
            ? s.issues + " new, missing or flagged lines excluded. "
            : "") +
          (s.volume < s.valid ? "Missing sales volumes are excluded. " : "") +
          (priced < s.valid
            ? "Only lines with valid selling prices count toward margin checks."
            : "") +
          "</div>"
        : "";
    el("total").textContent = rows.length + " lines";
    el("filters").innerHTML = Object.entries(filters)
      .filter(([k, test]) => k !== "Kits" || rows.some(test))
      .map(
        ([k, test]) =>
          '<button aria-pressed="' +
          (filter === k) +
          '" data-filter="' +
          k +
          '">' +
          k +
          " <span>" +
          rows.filter(test).length +
          "</span></button>",
      )
      .join("");
    renderPage();
  }
  const headers = {
    sku: "Product / SKU",
    old: "Old cost",
    new: "New cost",
    change: "Change",
    price: "Sell price",
    margin: "Margin",
    impact: "Risk / mo.",
    suggested: "Suggested",
    status: "Status",
  };
  const tone = (v) => (v > 0 ? "hot" : v < 0 ? "cool" : ""),
    pill = (r) =>
      '<span class="pill ' +
      (r.status === "On target"
        ? "good"
        : r.status === "Below cost"
          ? "bad"
          : r.below || r.status === "Check data"
            ? "warn"
            : "") +
      '">' +
      r.status +
      "</span>";
  function renderPage() {
    const query = el("search").value.toLowerCase().trim();
    filtered = rows
      .filter(
        (r) =>
          filters[filter](r) &&
          (!query ||
            (r.sku + " " + r.name + " " + r.customer)
              .toLowerCase()
              .includes(query)),
      )
      .sort((a, b) => {
        const l = a[sortBy],
          r = b[sortBy];
        if (l == null || r == null) return (l == null) - (r == null);
        return direction * (typeof l === "number" ? l - r : l.localeCompare(r));
      });
    el("head").innerHTML =
      "<tr>" +
      Object.entries(headers)
        .map(
          ([k, h]) =>
            '<th aria-sort="' +
            (k !== sortBy
              ? "none"
              : direction === 1
                ? "ascending"
                : "descending") +
            '"><button data-sort="' +
            k +
            '" class="' +
            (k === sortBy ? "sorted" : "") +
            '">' +
            h +
            (k === sortBy ? (direction === 1 ? " ↑" : " ↓") : "") +
            "</button></th>",
        )
        .join("") +
      "</tr>";
    let start = page * pageSize;
    el("list").innerHTML =
      filtered
        .slice(start, start + pageSize)
        .map(
          (r, i) =>
            '<tr data-row="' +
            (start + i) +
            '"><td><button>' +
            esc(r.name || r.sku) +
            "</button><small>" +
            esc(
              [r.name ? r.sku : "", r.customer, r.kit ? "Kit" : ""]
                .filter(Boolean)
                .join(" · "),
            ) +
            "</small></td><td>" +
            unit(r.old) +
            "</td><td>" +
            unit(r.new) +
            '</td><td class="' +
            tone(r.change) +
            '">' +
            (r.change > 0 ? "+" : "") +
            pct(r.change) +
            "</td><td>" +
            fmt(r.price) +
            '</td><td class="' +
            (r.below ? "hot" : "") +
            '">' +
            pct(r.margin) +
            '</td><td class="' +
            tone(r.impact) +
            '">' +
            signed(r.impact) +
            "</td><td>" +
            (r.locked ? "Fixed" : fmt(r.suggested)) +
            "</td><td>" +
            pill(r) +
            "</td></tr>",
        )
        .join("") ||
      '<tr><td colspan="9">No matching rows. Try a different search or filter.</td></tr>';
    el("pageInfo").textContent =
      (filtered.length ? start + 1 : 0) +
      "–" +
      Math.min(start + pageSize, filtered.length) +
      " of " +
      filtered.length +
      " lines · " +
      currency;
    el("prev").disabled = page === 0;
    el("next").disabled = start + pageSize >= filtered.length;
  }
  function resetTable() {
    filter = "All";
    page = 0;
    sortBy = "impact";
    direction = -1;
    el("search").value = "";
    render();
  }
  el("reset").onclick = () => {
    data = samples();
    sample = true;
    currency = "USD";
    margin = 25;
    resetTable();
  };
  el("search").oninput = () => {
    page = 0;
    renderPage();
  };
  el("filters").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) {
      filter = b.dataset.filter;
      page = 0;
      render();
    }
  };
  el("head").onclick = (e) => {
    const k = e.target.closest("button")?.dataset.sort;
    if (k) {
      direction =
        k === sortBy ? -direction : k === "sku" || k === "status" ? 1 : -1;
      sortBy = k;
      page = 0;
      renderPage();
    }
  };
  for (let k of ["prev", "next"])
    el(k).onclick = () => {
      page += k === "next" ? 1 : -1;
      renderPage();
      $(".toolbar").scrollIntoView({ block: "start" });
    };
  el("target").onchange = (e) => {
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      e.target.value = margin;
      return;
    }
    margin = e.target.valueAsNumber;
    page = 0;
    render();
  };
  el("list").onclick = (e) => {
    const r = filtered[e.target.closest("tr")?.dataset.row];
    if (!r) return;
    const parts = r.kit
      ? data.kits
          .filter((x) => x.sku === r.sku)
          .map((x) => esc(x.component) + " × " + esc(x.qty))
          .join(", ")
      : "";
    const pairs = [
      ["Old unit cost", unit(r.old)],
      ["New unit cost", unit(r.new)],
      ["Old margin", pct(r.before)],
      ["New margin", pct(r.margin)],
      ["Current selling price", fmt(r.price)],
      ["Units per month", r.units ?? "—"],
      [
        "Monthly profit at risk",
        r.impact != null ? money(Math.max(r.impact, 0)) : "—",
      ],
      [
        "Monthly savings",
        r.impact != null ? money(Math.max(-r.impact, 0)) : "—",
      ],
      ["Price at " + margin + "% margin", fmt(r.floor)],
      ["Suggested increase to", r.locked ? "Fixed price" : fmt(r.suggested)],
    ];
    modal(
      "Review line",
      '<div class="pad"><h2>' +
        esc(r.name || r.sku) +
        "</h2><p>" +
        esc(r.sku) +
        " · " +
        esc(r.customer || "Standard") +
        " · " +
        currency +
        " &nbsp; " +
        pill(r) +
        "</p>" +
        (r.reason
          ? '<p class="alert warn">' +
            esc(r.reason) +
            ". Excluded from calculation. Check source files before reimporting.</p>"
          : "") +
        (parts
          ? "<p>Components: " + parts + "</p>"
          : "<p>Units per pack: " +
            (r.packOld || "—") +
            " → " +
            (r.packNew || "—") +
            "</p>") +
        '<div class="detail">' +
        pairs
          .map(
            (x) => "<div><small>" + x[0] + "</small><b>" + x[1] + "</b></div>",
          )
          .join("") +
        "</div>" +
        (r.impact != null
          ? "<p>Monthly cost change = (" +
            unit(r.new) +
            " − " +
            unit(r.old) +
            ") × " +
            r.units +
            " = " +
            money(r.impact) +
            ".</p>"
          : "") +
        (r.locked
          ? '<p class="alert warn">This price is fixed. Review the agreement before changing it.</p>'
          : "") +
        (r.floor != null
          ? "<p>Target price = new unit cost ÷ (1 − " +
            margin +
            "%), rounded up to the next cent if needed.</p>"
          : "") +
        "</div>",
    );
  };
  function download(name, matrix) {
    const url = URL.createObjectURL(
      new Blob([csv(matrix)], { type: "text/csv;charset=utf-8" }),
    );
    let a = document.createElement("a");
    a.href = url;
    a.download = name + ".csv";
    host.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function report(list) {
    const keys = [
      "sku",
      "name",
      "customer",
      "kit",
      "packOld",
      "packNew",
      "old",
      "new",
      "change",
      "price",
      "units",
      "before",
      "margin",
      "impact",
      "target",
      "floor",
      "locked",
      "suggested",
      "status",
      "reason",
    ];
    download((sample ? "Sample-" : "") + "TeraKlik-Review-" + currency, [
      [
        "Currency",
        "SKU",
        "Description",
        "Buyer",
        "Kit",
        "Old pack",
        "New pack",
        "Old unit cost",
        "New unit cost",
        "Cost change (%)",
        "Selling price",
        "Monthly units",
        "Old margin (%)",
        "New margin (%)",
        "Monthly cost change (+ risk / - savings)",
        "Target (%)",
        "Target floor",
        "Fixed price",
        "Suggested selling price",
        "Status",
        "Excluded reason",
      ],
      ...list.map((r) => [
        currency,
        ...keys.map((k) =>
          ["kit", "locked"].includes(k) ? (r[k] ? "Yes" : "No") : r[k],
        ),
      ]),
    ]);
  }
  el("export").onclick = () => {
    const up = filtered.filter((r) => r.suggested != null);
    modal(
      "Export review",
      '<div class="pad"><p>' +
        (sample ? "Sample data · " : "") +
        currency +
        " · " +
        margin +
        '% target margin</p><p>The full report includes excluded lines and reasons. The increases file only includes eligible, non-fixed prices in the current view.</p><p>To preserve leading zeros, import the SKU column as text in Excel. Verify the file before changing your catalogue.</p><p><button class="solid" id="everything">All lines (' +
        rows.length +
        ')</button> <button id="view" ' +
        (!filtered.length ? "disabled" : "") +
        ">Current view (" +
        filtered.length +
        ')</button></p><button id="up" ' +
        (!up.length ? "disabled" : "") +
        ">Proposed increases (" +
        up.length +
        ")</button></div>",
    );
    el("everything").onclick = () => report(rows);
    el("view").onclick = () => report(filtered);
    el("up").onclick = () =>
      download((sample ? "Sample-" : "") + "Proposed-increases-" + currency, [
        [
          "SKU",
          "Buyer",
          "Currency",
          "Current price",
          "Proposed price",
          "Target (%)",
        ],
        ...up.map((r) => [
          r.sku,
          r.customer,
          currency,
          r.price,
          r.suggested,
          margin,
        ]),
      ]);
  };
  const fields = {
    sku: [
      "SKU",
      "item code",
      "part number",
      "item no",
      "product code",
      "product sku",
      "code",
      "kit sku",
    ],
    cost: [
      "Cost",
      "pack cost",
      "unit cost",
      "purchase price",
      "purchase cost",
      "supplier cost",
      "cost price",
      "new cost",
      "old cost",
      "price",
      "rate",
    ],
    name: [
      "Description",
      "item name",
      "product name",
      "name",
      "product",
      "item",
    ],
    pack: ["Pack size", "units per pack", "pack", "pack qty"],
    price: [
      "Selling price",
      "sell price",
      "retail price",
      "unit selling price",
      "price",
    ],
    units: [
      "Monthly units",
      "units sold",
      "monthly sales qty",
      "units",
      "qty sold",
      "quantity",
      "qty",
    ],
    customer: ["Buyer", "customer", "customer name", "segment", "price tier"],
    locked: ["Fixed price", "locked", "fixed", "contract"],
    component: ["Component SKU", "component", "component code"],
    qty: ["Qty", "quantity", "units per kit"],
    currency: ["Currency", "ccy", "currency code"],
  };
  const spec = {
    old: [
      "Current supplier list",
      ["sku", "cost", "name", "pack", "currency"],
      "Supplier cost per pack or per unit.",
    ],
    fresh: [
      "Updated supplier list",
      ["sku", "cost", "name", "pack", "currency"],
      "Use the same supplier and currency.",
    ],
    sales: [
      "Selling prices & sales",
      ["sku", "price", "units", "customer", "locked", "currency"],
      "One line per SKU and buyer. Use monthly unit sales, excluding any units sold inside kits.",
    ],
    kits: [
      "Kit components",
      ["sku", "component", "qty", "name"],
      "One row per component. Use the kit SKU in the sales file.",
    ],
  };
  const keys = Object.keys(spec),
    required = ["sku", "cost", "component", "qty"];
  el("sample").onclick = () => {
    let s = samples();
    modal(
      "Sample CSV files",
      '<div class="pad"><p>Use these fictional auto-parts files as templates. The two supplier files work on their own. Add sales and kits for the full example.</p>' +
        keys
          .map(
            (k) =>
              '<p><button id="get' +
              k +
              '">' +
              icon("download") +
              spec[k][0] +
              "</button></p>",
          )
          .join("") +
        '<p class="quiet">Use USD and 25% for the sample. <a href="https://tools.teraklik.com/guide" target="_blank" rel="noopener noreferrer">Read the file guide ↗</a></p></div>',
    );
    for (const k of keys) {
      let ks = spec[k][1];
      el("get" + k).onclick = () =>
        download("Sample-" + k, [
          ks.map((c) => fields[c][0]),
          ...s[k].map((r) => ks.map((c) => (c === "currency" ? "USD" : r[c]))),
        ]);
    }
  };
  const numText = (x) => x?.numeric ?? String(x ?? "").trim(),
    normalize = (x) =>
      numText(x)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
  function guess(header, key, k) {
    const names = header.map(normalize);
    let alias = fields[key].map(normalize);
    if (key === "cost" && k === "old")
      alias = ["oldcost", "currentcost", ...alias];
    if (key === "cost" && k === "fresh")
      alias = ["newcost", "updatedcost", ...alias];
    for (let name of alias) {
      let i = names.indexOf(name);
      if (i !== -1) return i;
    }
    return -1;
  }
  el("import").onclick = () => {
    const pending = {},
      serial = {};
    let cur = sample ? "USD" : currency;
    modal(
      "Import price lists",
      '<form id="importForm"><div class="pad"><div class="setup"><label>Currency for all files<select id="ccy">' +
        [
          "USD",
          "ZMW",
          "ZAR",
          "GBP",
          "EUR",
          "AUD",
          "CAD",
          "NZD",
          "KES",
          "GHS",
          "NGN",
          "INR",
          "AED",
          "PKR",
          "SGD",
          "CHF",
          "BWP",
          "NAD",
          "MYR",
          "UGX",
          "TZS",
          "ZWG",
        ]
          .map(
            (c) =>
              "<option " +
              (c === cur ? "selected" : "") +
              ">" +
              c +
              "</option>",
          )
          .join("") +
        '</select></label><label>Target margin (%)<input type="number" id="target2" min="0" max="95" step="0.1" required value="' +
        margin +
        '"></label></div><p>Use UTF-8 CSV, TSV or simple XLSX tables with headers first. Prices must exclude tax. Use a decimal point, text SKUs and no formulas. <a target="_blank" rel="noopener noreferrer" href="https://tools.teraklik.com/guide">File guide ↗</a></p><small>Files stay in this tab. Limit 10 MB and 50,000 data rows per file. No conversion between currencies.</small>' +
        keys
          .map(
            (k, i) =>
              '<div class="file"><div class="fileTop"><h3><label for="pick' +
              k +
              '">' +
              spec[k][0] +
              "</label></h3><small>" +
              (i < 2 ? "Required" : "Optional") +
              "</small></div><small>" +
              spec[k][2] +
              '</small><input type="file" accept=".csv,.tsv,.xlsx" id="pick' +
              k +
              '" class="fileInput" ' +
              (i < 2 ? "required" : "") +
              '><div id="extra' +
              k +
              '"></div><div id="map' +
              k +
              '"></div></div>',
          )
          .join("") +
        '<p><label><input type="checkbox" required> I checked the mappings, currency, pack sizes and monthly units. Unmapped packs mean one unit. Sales rows do not overlap.</label></p></div><div class="dlgFoot"><div id="error" class="hot" role="alert"></div><button type="submit" class="solid">Compare files →</button></div></form>',
    );
    const error = el("error"),
      content = el("importForm");
    for (const k of keys) {
      const picker = el("pick" + k),
        extra = el("extra" + k),
        map = el("map" + k);
      picker.onchange = async () => {
        const file = picker.files[0],
          version = (serial[k] = (serial[k] || 0) + 1);
        delete pending[k];
        extra.replaceChildren();
        map.replaceChildren();
        error.textContent = "";
        if (!file) return;
        const failed = (ex) => {
          if (version !== serial[k]) return;
          delete pending[k];
          map.className = "hot";
          map.textContent =
            ex.message || "Could not read this file. Try UTF-8 CSV.";
        };
        function mapped(rows) {
          if (version !== serial[k]) return;
          const h = rows[0];
          check(
            rows.length > 1 && h.length >= 2,
            "A header and at least one data line are required.",
          );
          check(rows.length <= 50001, "Too many rows. Use a smaller file.");
          check(
            !rows.some((r) => r.length > h.length),
            "Extra fields found. Check column headers, separators and quoted fields.",
          );
          pending[k] = rows;
          map.className = "";
          map.innerHTML =
            '<div class="map">' +
            spec[k][1]
              .map((key) => {
                let ix = guess(h, key, k);
                return (
                  "<label>" +
                  (k === "kits" && key === "sku" ? "Kit SKU" : fields[key][0]) +
                  (required.includes(key) ? " *" : "") +
                  '<select data-key="' +
                  key +
                  '"><option value="-1">' +
                  (required.includes(key)
                    ? "Select column"
                    : key === "pack"
                      ? "1 per pack"
                      : "Skip") +
                  "</option>" +
                  h
                    .map(
                      (v, i) =>
                        '<option value="' +
                        i +
                        '" ' +
                        (ix === i ? "selected" : "") +
                        ">" +
                        esc(numText(v) || "Column " + (i + 1)) +
                        "</option>",
                    )
                    .join("") +
                  "</select></label>"
                );
              })
              .join("") +
            '</div><div class="preview"></div>';
          const preview = () =>
            (map.querySelector(".preview").textContent =
              rows.length -
              1 +
              " rows · First row: " +
              [...map.querySelectorAll("select")]
                .filter((sel) => +sel.value >= 0)
                .map(
                  (sel) =>
                    fields[sel.dataset.key][0] +
                    " = " +
                    (numText(rows[1][+sel.value]).slice(0, 70) || "blank"),
                )
                .join(" · "));
          map.onchange = preview;
          preview();
        }
        map.className = "quiet";
        map.textContent = "Reading locally…";
        extra.innerHTML =
          '<button class="text" type="button">Remove file</button>';
        extra.querySelector("button").onclick = () => {
          picker.value = "";
          picker.onchange();
        };
        try {
          check(file.size <= 10000000, "File exceeds 10 MB.");
          if (/\.xlsx$/i.test(file.name)) {
            const wb = await workbook(file);
            if (version !== serial[k]) return;
            const sel = document.createElement("select");
            sel.setAttribute("aria-label", "Worksheet in " + spec[k][0]);
            wb.names.forEach((n, i) => sel.add(new Option(n, i)));
            extra.append(sel);
            sel.onchange = async () => {
              delete pending[k];
              map.textContent = "Reading worksheet…";
              sel.disabled = true;
              try {
                mapped(await wb.read(+sel.value));
              } catch (x) {
                failed(x);
              } finally {
                sel.disabled = false;
              }
            };
            await sel.onchange();
          } else {
            check(/\.(csv|tsv)$/i.test(file.name), "Use CSV, TSV or XLSX.");
            mapped(parseCSV(await file.text()));
          }
        } catch (ex) {
          failed(ex);
        }
      };
    }
    content.onsubmit = (e) => {
      e.preventDefault();
      try {
        const next = {},
          ccy = el("ccy").value,
          m = +el("target2").value;
        for (const k of keys) {
          if (!el("pick" + k).files.length) continue;
          const rows = pending[k],
            title = spec[k][0] + ": ";
          check(rows, title + "select a readable file.");
          const indexes = {},
            used = new Set();
          for (const sel of el("map" + k).querySelectorAll("select")) {
            const key = sel.dataset.key,
              i = Number(sel.value);
            check(
              !required.includes(key) || i >= 0,
              title + "select " + fields[key][0] + ".",
            );
            if (i < 0) continue;
            check(!used.has(i), title + "a column was used twice.");
            used.add(i);
            indexes[key] = i;
          }
          if (k === "sales")
            check(
              "price" in indexes || "units" in indexes,
              "Map selling price or monthly units.",
            );
          next[k] = rows.slice(1).map((row, i) => {
            let item = {};
            for (const key in indexes) {
              let value = row[indexes[key]];
              check(
                !["#FORMULA!", "#INVALID!"].includes(value),
                title +
                  "row " +
                  (i + 2) +
                  " contains a formula or invalid cell. Paste values only.",
              );
              if (key === "sku" || key === "component")
                check(
                  value?.numeric === undefined,
                  title +
                    "row " +
                    (i + 2) +
                    " has a numeric SKU. Use text SKUs or export a CSV to preserve leading zeros.",
                );
              item[key] = numText(value);
            }
            check(item.sku, title + "blank SKU at row " + (i + 2));
            return item;
          });
        }
        const test = analyze(next, m, ccy);
        check(
          test.some((r) => r.old != null && r.new != null),
          "No matching costs. Check SKU columns, duplicates and currency.",
        );
        data = next;
        currency = ccy;
        margin = m;
        sample = false;
        resetTable();
        el("modal").close();
        window.scrollTo(0, 0);
      } catch (ex) {
        error.textContent = ex.message;
      }
    };
  };
  render();
})();
