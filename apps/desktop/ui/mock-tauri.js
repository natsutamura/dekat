// Mock Tauri API — dipakai HANYA untuk render preview UI di browser biasa.
// Menjalankan app.js asli dengan data contoh, jadi tampilan yang dihasilkan
// identik dengan app desktop (yang jalan di WebKit).
(function () {
  const now = Date.now();
  const min = 60 * 1000;
  const me = { id: "7fda069ad40267af", name: "ray", fp: "ray#7fda", port: 42101, status: "online" };

  const threads = [
    {
      id: "#g1", kind: "group", name: "Grup Warkop", members: ["7fda069ad40267af", "p-dimas", "p-sinta", "p-adit"],
      last_ts: now - 4 * min, unread: 0, manual_unread: false, preview: "nanti jam 8 ya, bawa laptop",
      pinned: true, archived: false,
    },
    {
      id: "p-dimas", kind: "dm", name: "dimas", members: ["p-dimas"],
      last_ts: now - 18 * min, unread: 0, manual_unread: false, preview: "file sketch-nya udah kekirim?",
      pinned: false, archived: false,
    },
    {
      id: "p-sinta", kind: "dm", name: "sinta", members: ["p-sinta"],
      last_ts: now - 52 * min, unread: 2, manual_unread: false, preview: "wkwk iya bener",
      pinned: false, archived: false,
    },
    {
      id: "p-adit", kind: "dm", name: "adit (PC)", members: ["p-adit"],
      last_ts: now - 26 * 60 * min, unread: 1, manual_unread: true, preview: "lagi compile, jangan diganggu dulu",
      pinned: false, archived: true,
    },
  ];

  // Foto contoh: SVG inline supaya preview tidak butuh file gambar.
  const photo = (bg, fg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${bg}"/>` +
    `<circle cx="48" cy="36" r="17" fill="${fg}"/><circle cx="48" cy="86" r="30" fill="${fg}"/></svg>`);
  const peers = [
    { id: "p-dimas", name: "dimas", os: "linux", fp: "dimas#a1b2", addr: "10.10.1.31:41235", status: "online", online: true, avatar: photo("#f0a35e", "#b4531a") },
    { id: "p-sinta", name: "sinta", os: "android", fp: "sinta#c3d4", addr: "10.10.1.44:41235", status: "online", online: true, avatar: photo("#8f7bff", "#4b3aa6") },
    { id: "p-adit", name: "adit (PC)", os: "windows", fp: "adit#e5f6", addr: "10.10.1.52:41235", status: "online", online: true },
    { id: "p-nadia", name: "nadia", os: "android", fp: "nadia#9988", addr: "10.10.1.61:41235", status: "idle", online: true, listening: { title: "Evaluasi", artist: "Hindia" } },
    { id: "p-rian", name: "rian", os: "windows", fp: "rian#7766", addr: "10.10.1.72:41235", status: "dnd", online: true },
  ];

  function m(id, from_id, from_name, body, ts, mine, delivered) {
    return { id, thread_id: "#g1", from_id, from_name, body, ts, mine: !!mine, delivered: !!delivered };
  }
  const group = [
    Object.assign(m("m1", "p-dimas", "dimas", "besok jadi meeting jam 8?", now - 42 * min), { forwarded: true }),
    m("m2", "7fda069ad40267af", "ray", "jadi. bawa laptop + kabel LAN ya", now - 41 * min, true, true),
    m("m3", "7fda069ad40267af", "ray", "wifi kampus biasanya blokir multicast, nanti kita tes dulu", now - 41 * min + 900, true, true),
    m("m4", "p-sinta", "sinta", "oke, aku bawa switch kecil juga biar aman", now - 38 * min),
    m("m5", "p-adit", "adit (PC)", "udah ada yang nyoba build APK-nya?", now - 12 * min),
    m("m6", "7fda069ad40267af", "ray", "udah, di HP-ku jalan. discovery-nya perlu multicast lock dulu", now - 11 * min, true, true),
    m("m7", "p-dimas", "dimas", "sip, aku bawa proyektor juga biar gampang", now - 6 * min),
    Object.assign(m("m8", "p-dimas", "dimas", "", now - 8 * min), {
      attachment: { name: "beeimgtmp-20261124-143936.png", size: 328908, path: "/tmp/foto1.png", sha256: "aa", mime: "" },
    }),
    m("m9", "7fda069ad40267af", "ray", "nanti jam 8 ya, bawa laptop", now - 4 * min, true, true),
    // Contoh tombstone: pesan dihapus untuk semua.
    { id: "m10", thread_id: "#g1", from_id: "p-sinta", from_name: "sinta", body: "", ts: now - 3 * min,
      mine: false, delivered: false, deleted: true, reactions: [] },
  ];
  const dmDimas = [
    { id: "d1", thread_id: "p-dimas", from_id: "p-dimas", from_name: "dimas", body: "mockup iMessage-nya udah jadi?", ts: now - 30 * min, mine: false, delivered: false },
    { id: "d2", thread_id: "p-dimas", from_id: "7fda069ad40267af", from_name: "ray", body: "udah, tinggal wiring ke core Rust", ts: now - 28 * min, mine: true, delivered: true },
    { id: "d3", thread_id: "p-dimas", from_id: "p-dimas", from_name: "dimas", body: "file sketch-nya udah kekirim?", ts: now - 18 * min, mine: false, delivered: false },
  ];
  const byThread = { "#g1": group, "p-dimas": dmDimas, "p-sinta": [], "p-adit": [] };

  const results = {
    send: () => ({ queued: false, id: null }),
    forward_message: (a) => {
      const src = Object.values(byThread).flat().find((x) => x.id === a.messageId);
      if (!src) return { queued: false, id: null };
      const list = byThread[a.threadId] || (byThread[a.threadId] = []);
      const copy = { ...src, id: "f" + Date.now(), thread_id: a.threadId, mine: true, forwarded: true, ts: Date.now() };
      list.push(copy);
      return { queued: false, id: copy.id };
    },
    bootstrap: {
      me,
      threads,
      peers,
      settings: {
        theme: (location.search.includes("theme=dark") ? "dark" : "light"),
        accent: "#0b84ff", bubble_in: "", bubble_out: "", radius: 18, scale: 1, lang: "id",
        lock_idle_min: (location.search.includes("pin=1") ? 5 : 0),
      },
    },
    app_version: () => "0.4.0",
    messages: (a) => byThread[a.threadId] || [],
    peers: () => peers,
    call_offer: () => null,
    call_answer: () => null,
    call_ice: () => null,
    call_end: () => null,
    open_path: () => null,
    pairing_qr: async () => ({
      uri: "dekat://192.168.1.5:41234",
      ip: "192.168.1.5",
      port: 41234,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><rect width="220" height="220" fill="#fff"/><rect x="20" y="20" width="60" height="60" fill="#000"/><rect x="140" y="20" width="60" height="60" fill="#000"/><rect x="20" y="140" width="60" height="60" fill="#000"/></svg>',
    }),
    add_peer_uri: async (a) => a.uri.replace("dekat://", ""),
    pin_enabled: () => location.search.includes("pin=1"),
    pin_idle_minutes: () => (location.search.includes("pin=1") ? 5 : 0),
    set_pin_idle: (a) => Math.min(Math.max(0, Number(a.minutes) || 0), 480),
    pin_set: () => null,
    pin_clear: () => null,
    pin_check: (a) => a.pin === "1234",
    pin_length: () => (location.search.includes("pin=1") ? 4 : 0),
    open_apps_settings: () => null,
    instances_info: () => ({ count: 1, main: true, max: 5 }),
    set_thread_pinned: (a) => {
      const t = threads.find((x) => x.id === a.threadId);
      if (t) { t.pinned = a.pinned; if (a.pinned) t.archived = false; }
      return null;
    },
    set_thread_archived: (a) => {
      const t = threads.find((x) => x.id === a.threadId);
      if (t) t.archived = a.archived;
      return null;
    },
    add_instance: () => ({ count: 2, main: true, max: 5 }),
    remove_instance: () => ({ count: 1, main: true, max: 5 }),
    peers: async () => [],
    read_image: () => "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAOklEQVR4nO3BMQEAAADCoPVPbQ0PoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==",
  };

  window.__TAURI__ = {
    core: {
      invoke: async (cmd, args) => {
        const r = results[cmd];
        return typeof r === "function" ? r(args || {}) : (r === undefined ? null : r);
      },
    },
    event: { listen: async () => () => {} },
  };
})();