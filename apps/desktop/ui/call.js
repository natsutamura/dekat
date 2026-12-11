/* Panggilan suara: 1:1 dan grup (mesh WebRTC).
 *
 * Rust hanya meneruskan SDP + ICE lewat koneksi TCP chat (command call_*),
 * audio-nya peer-to-peer langsung di LAN. Tidak ada server STUN/TURN karena
 * semua perangkat di subnet yang sama — host candidate cukup.
 *
 * Model grup = mesh penuh: tiap peserta punya satu RTCPeerConnection ke tiap
 * peserta lain, dan satu mikrofon lokal dibagi ke semuanya. Peserta dikenali
 * dari `peerId` karena setiap frame signalling membawa `from`.
 *
 * Anti-dobel: pemanggil menghubungi semua peserta. Saat menerima, peserta
 * menghubungi peserta lain yang id-nya lebih besar dan bukan pemanggil, jadi
 * tiap pasangan punya tepat satu koneksi (aturan yang sama dengan transport).
 */
(function () {
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  const listen = (ev, cb) => window.__TAURI__.event.listen(ev, cb);

  const S = {
    callId: null,
    selfId: null,
    members: [],      // id peserta (termasuk diri sendiri)
    callerId: null,
    pcs: new Map(),   // peerId -> { pc, pendingIce, audio }
    local: null,      // MediaStream mikrofon, dibagi ke semua koneksi
    state: "idle",    // idle | offering | ringing | active
    muted: false,
    startedAt: 0,
    incoming: null,
    // Deteksi siapa yang sedang bicara
    audioCtx: null,
    analysers: new Map(), // peerId -> { analyser, data, el }
    speakTimer: null,
    deviceId: null,       // mikrofon yang dipilih user
  };

  let bar, btnMute, btnEnd, timerEl, nameEl, stateEl, iconEl;
  let nameOf = (id) => String(id || "?").slice(0, 6);
  // Foto peer (data URL) untuk layar panggilan masuk; diisi app.js karena
  // cache-nya di sana.
  let photoOf = () => null;

  /** Escape untuk innerHTML. Lokal, supaya call.js tidak bergantung pada app.js. */
  const esc = (v) =>
    String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  /* ---------- elemen ---------- */

  /* Satu glyph gagang telepon (garis tipis, sudut membulat) dipakai untuk
   * "Terima" apa adanya dan untuk "Tolak"/"Akhiri" setelah diputar 135°.
   * viewBox diberi ruang lebih supaya glyph tidak terpotong saat diputar. */
  const HANDSET =
    '<svg viewBox="-3 -3 30 30" fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 ' +
    "0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 " +
    "0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 " +
    '0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';

  function buildBar() {
    if (bar) return;
    bar = document.createElement("div");
    bar.className = "callbar";
    bar.hidden = true;
    bar.innerHTML = `
      <div class="call-av" id="call-av">?</div>
      <div class="call-meta">
        <div class="call-name" id="call-name">—</div>
        <div class="call-state" id="call-state">menghubungkan…</div>
        <div class="call-participants" id="call-parts"></div>
      </div>
      <div class="call-timer" id="call-timer">00:00</div>
      <button class="call-btn" id="call-mic" title="Pilih mikrofon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>
        </svg>
      </button>
      <button class="call-btn" id="call-mute" title="Bisukan mikrofon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>
        </svg>
      </button>
      <button class="call-btn end" id="call-end" title="Akhiri panggilan">
        ${HANDSET}
      </button>`;
    document.querySelector(".panel").appendChild(bar);
    btnMute = document.getElementById("call-mute");
    btnEnd = document.getElementById("call-end");
    timerEl = document.getElementById("call-timer");
    nameEl = document.getElementById("call-name");
    stateEl = document.getElementById("call-state");
    iconEl = document.getElementById("call-av");
    btnMute.onclick = toggleMute;
    btnEnd.onclick = () => hangup("ditutup");
    document.getElementById("call-mic").onclick = micMenu;
  }

  function setState(text, kind) {
    buildBar();
    stateEl.textContent = text;
    bar.dataset.kind = kind || "connecting";
  }

  /** Kembalikan teks status sesuai fase panggilan saat ini. */
  function restoreCallState() {
    if (S.state === "offering") setState("menunggu dijawab…", "calling");
    else if (S.state === "ringing") setState("menunggu dijawab…", "calling");
    else if (S.state === "active") {
      setState(isGroup() ? `${S.pcs.size + 1} peserta tersambung` : "tersambung", "active");
    }
  }

  function callInfo(title, body) {
    if (typeof window.toast === "function") window.toast(title, body);
  }

  function isGroup() {
    return S.members.length > 2;
  }

  function show(title) {
    buildBar();
    bar.hidden = false;
    nameEl.textContent = title;
    iconEl.textContent = (title || "?").trim().charAt(0).toUpperCase();
    const hue = [...String(title)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 0);
    iconEl.style.background = `linear-gradient(160deg,hsl(${hue} 70% 62%),hsl(${(hue + 32) % 360} 68% 48%))`;
  }

  function startTimer() {
    if (S.startedAt) return;
    S.startedAt = Date.now();
    clearInterval(S._timer);
    S._timer = setInterval(() => {
      const s = Math.floor((Date.now() - S.startedAt) / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, "0");
      const ss = String(s % 60).padStart(2, "0");
      if (timerEl) timerEl.textContent = `${mm}:${ss}`;
      if (isGroup() && stateEl && bar.dataset.kind === "active") {
        stateEl.textContent = `${S.pcs.size + 1} peserta tersambung`;
      }
    }, 500);
  }

  /* ---------- koneksi WebRTC ---------- */
  function newPc(peerId) {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry = { pc, pendingIce: [], audio: null };
    let iceSeen = 0;

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      // Di LAN biasanya 2–3 kandidat sudah cukup; sisanya cuma membanjiri TCP.
      if (++iceSeen > 24) return;
      invoke("call_ice", {
        peerId,
        callId: S.callId,
        candidate: e.candidate.candidate,
        sdpMid: e.candidate.sdpMid || "0",
        sdpMlineIndex: e.candidate.sdpMLineIndex ?? 0,
      }).catch(() => {});
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.srcObject = stream;
      audio.dataset.peer = peerId;
      document.body.appendChild(audio);
      audio.play().catch(() => {});
      entry.audio = audio;
      const w = watchLevel(stream, null);
      if (w) S.analysers.set(peerId, w);
      renderParticipants();
      startSpeakingLoop();
      S.state = "active";
      setState(isGroup() ? `${S.pcs.size + 1} peserta tersambung` : "tersambung", "active");
      startTimer();
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        S.state = "active";
        setState(isGroup() ? `${S.pcs.size + 1} peserta tersambung` : "tersambung", "active");
        startTimer();
      } else if (st === "failed") {
        // Satu koneksi gagal tidak mematikan panggilan grup — keluarkan peer itu saja.
        dropPeer(peerId, "koneksi gagal", true);
      }
    };

    return entry;
  }

  /** Tampilkan avatar peserta (untuk indikator bicara & siapa saja di panggilan). */
  function renderParticipants() {
    const box = document.getElementById("call-parts");
    if (!box) return;
    if (!isGroup()) {
      box.innerHTML = "";
      return;
    }
    const ids = ["self", ...Array.from(S.pcs.keys())];
    box.innerHTML = ids
      .map((id) => {
        const label = id === "self" ? "Kamu" : nameOf(id);
        const initial = String(label).trim().charAt(0).toUpperCase() || "?";
        return `<span class="call-p" data-peer="${esc(id)}" title="${esc(label)}">${esc(initial)}</span>`;
      })
      .join("");
  }

  /** Menu pilih mikrofon. */
  async function micMenu() {
    const mics = await listMics();
    if (!mics.length) return callInfo("Mikrofon", "Tidak ada mikrofon terdeteksi");
    if (mics.length === 1) return callInfo("Mikrofon", "Hanya satu mikrofon terdeteksi");
    const r = btnMute.getBoundingClientRect();
    const items = mics.map((m) => ({
      label: (S.deviceId === m.id ? "✓ " : "") + m.label,
      run: () => switchMic(m.id),
    }));
    // showMenu dari app.js (global), dipakai bersama menu lain.
    showMenu(r.left - 120, r.top - items.length * 36 - 12, items);
  }

  /* ---------- deteksi bicara ---------- */
  function audioCtx() {
    if (!S.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      S.audioCtx = new Ctx();
    }
    // Browser men-suspend AudioContext sampai ada interaksi user.
    if (S.audioCtx.state === "suspended") S.audioCtx.resume().catch(() => {});
    return S.audioCtx;
  }

  /** Pantau level audio sebuah stream, panggil cb(level 0..1) tiap ~100ms. */
  function watchLevel(stream, cb) {
    const ctx = audioCtx();
    if (!ctx || !stream) return null;
    try {
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.6;
      src.connect(analyser);
      return { analyser, data: new Uint8Array(analyser.frequencyBinCount), cb };
    } catch (_) {
      return null; // stream tanpa track audio
    }
  }

  /** Satu timer untuk semua peserta: hitung RMS, tandai elemen yang bicara. */
  function startSpeakingLoop() {
    if (S.speakTimer) return;
    S.speakTimer = setInterval(() => {
      let any = false;
      for (const [peerId, w] of S.analysers) {
        w.analyser.getByteTimeDomainData(w.data);
        let sum = 0;
        for (let i = 0; i < w.data.length; i++) {
          const v = (w.data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / w.data.length);
        // Ambang 0.02 ≈ suara bicara normal; di bawah itu dianggap diam.
        const speaking = rms > 0.02 && !S.muted;
        if (speaking) any = true;
        const el = document.querySelector(`.call-av[data-peer="${peerId}"]`);
        if (el) el.classList.toggle("speaking", speaking);
      }
      // Indikator mikrofon sendiri.
      const self = document.querySelector('.call-av[data-peer="self"]');
      if (self && S.local) {
        const w = S.analysers.get("self");
        if (w) {
          w.analyser.getByteTimeDomainData(w.data);
          let sum = 0;
          for (let i = 0; i < w.data.length; i++) {
            const v = (w.data[i] - 128) / 128;
            sum += v * v;
          }
          const speaking = Math.sqrt(sum / w.data.length) > 0.02 && !S.muted;
          self.classList.toggle("speaking", speaking);
          if (speaking) any = true;
        }
      }
      if (bar) bar.classList.toggle("someone-speaking", any);
    }, 100);
  }

  function stopSpeakingLoop() {
    clearInterval(S.speakTimer);
    S.speakTimer = null;
    S.analysers.clear();
  }

  function addPeerPc(peerId) {
    if (S.pcs.has(peerId)) return S.pcs.get(peerId);
    const entry = newPc(peerId);
    S.pcs.set(peerId, entry);
    if (S.local) S.local.getTracks().forEach((t) => entry.pc.addTrack(t, S.local));
    return entry;
  }

  async function getMic(deviceId) {
    // echoCancellation bikin suara lawan tidak balik ke dia
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    // `exact` supaya browser tidak diam-diam memakai device lain.
    if (deviceId) audio.deviceId = { exact: deviceId };
    return navigator.mediaDevices.getUserMedia({ audio, video: false });
  }

  /** Ganti mikrofon saat panggilan berjalan, tanpa memutus panggilan. */
  async function switchMic(deviceId) {
    if (!S.local) return;
    let next;
    try {
      next = await getMic(deviceId);
    } catch (e) {
      callInfo("Mikrofon", "Gagal mengganti mikrofon");
      return;
    }
    const track = next.getAudioTracks()[0];
    // Tukar track di semua koneksi; RTCRtpSender.replaceTrack tidak butuh
    // negosiasi ulang, jadi audio tidak terputus.
    for (const entry of S.pcs.values()) {
      const sender = entry.pc.getSenders().find((s) => s.track && s.track.kind === "audio");
      if (sender) await sender.replaceTrack(track).catch(() => {});
    }
    S.local.getTracks().forEach((t) => t.stop());
    S.local = next;
    S.deviceId = deviceId;
    const w = watchLevel(next, null);
    if (w) S.analysers.set("self", w);
    restoreCallState();
    callInfo("Mikrofon", "Mikrofon diganti");
  }

  /** Daftar mikrofon yang tersedia (butuh izin mikrofon lebih dulu). */
  async function listMics() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    return all
      .filter((d) => d.kind === "audioinput")
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Mikrofon ${i + 1}` }));
  }

  function waitIce(pc, timeoutMs = 1500) {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => {
        if (pc.iceGatheringState === "complete") done();
      };
      pc.addEventListener("icegatheringstatechange", check);
      setTimeout(done, timeoutMs);
    });
  }

  async function offerTo(peerId) {
    if (S.pcs.has(peerId)) return; // sudah ada koneksi ke peer ini
    const entry = addPeerPc(peerId);
    const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
    await entry.pc.setLocalDescription(offer);
    await waitIce(entry.pc);
    await invoke("call_offer", {
      peerId,
      callId: S.callId,
      sdp: entry.pc.localDescription.sdp,
      members: S.members,
    });
  }

  /* ---------- aksi ---------- */
  function setNameResolver(fn) {
    if (typeof fn === "function") nameOf = fn;
  }

  function setPhotoResolver(fn) {
    if (typeof fn === "function") photoOf = fn;
  }

  /** Mulai panggilan. `peerIds` boleh satu (DM) atau banyak (grup). */
  async function startCall(peerIds, title) {
    if (S.state !== "idle") return;
    const ids = (Array.isArray(peerIds) ? peerIds : [peerIds]).filter(Boolean);
    if (!ids.length) return;

    S.callId = "c-" + Math.random().toString(16).slice(2, 10);
    S.callerId = null;
    S.members = ids.slice();
    if (S.selfId && !S.members.includes(S.selfId)) S.members.push(S.selfId);
    S.state = "offering";
    show(title || (ids.length > 1 ? `${ids.length} peserta` : nameOf(ids[0])));
    setState("memanggil…", "calling");

    try {
      S.local = await getMic(S.deviceId);
    } catch (e) {
      setState("mikrofon ditolak", "error");
      setTimeout(() => cleanup(), 1500);
      return;
    }
    {
      const w = watchLevel(S.local, null);
      if (w) S.analysers.set("self", w);
      renderParticipants();
      startSpeakingLoop();
    }

    let ok = 0;
    for (const pid of ids) {
      try {
        await offerTo(pid);
        ok++;
      } catch (e) {
        console.warn("gagal memanggil", pid, e);
      }
    }
    if (!ok) {
      setState("gagal memanggil", "error");
      setTimeout(() => cleanup(), 1500);
      return;
    }
    setState("menunggu dijawab…", "calling");
  }

  async function acceptCall() {
    const inc = S.incoming;
    if (!inc) return;
    S.callId = inc.callId;
    S.callerId = inc.from;
    S.members = (inc.members && inc.members.length ? inc.members : [inc.from]).slice();
    if (!S.members.includes(inc.from)) S.members.push(inc.from);
    S.state = "active";
    show(S.members.length > 2 ? `${S.members.length} peserta` : inc.fromName);
    setState("menyambung…", "connecting");
    // Layar panggilan masuk ditutup begitu dijawab; status berikutnya (termasuk
    // kalau mikrofon ditolak) tampil di call bar, jadi app tidak tertutup terus.
    S.incoming = null;
    closeIncomingPopup();

    try {
      S.local = await getMic(S.deviceId);
    } catch (e) {
      setState("mikrofon ditolak", "error");
      invoke("call_answer", {
        peerId: inc.from,
        callId: inc.callId,
        accept: false,
        sdp: "",
        reason: "mikrofon tidak tersedia",
      }).catch(() => {});
      setTimeout(() => cleanup(), 1500);
      return;
    }

    // 1. Jawab pemanggil.
    const entry = addPeerPc(inc.from);
    await entry.pc.setRemoteDescription({ type: "offer", sdp: inc.sdp });
    const answer = await entry.pc.createAnswer();
    await entry.pc.setLocalDescription(answer);
    await waitIce(entry.pc);
    await invoke("call_answer", {
      peerId: inc.from,
      callId: inc.callId,
      accept: true,
      sdp: entry.pc.localDescription.sdp,
      reason: "",
    });

    // Setelah mic siap, tampilkan peserta (termasuk diri sendiri) dan mulai
    // memantau level suara.
    {
      const w = watchLevel(S.local, null);
      if (w) S.analysers.set("self", w);
      renderParticipants();
      startSpeakingLoop();
    }

    // 2. Sambung ke peserta lain (mesh). Hanya yang id-nya lebih besar dari kita,
    //    supaya pasangan yang sama tidak membuat dua koneksi.
    //    `selfId` wajib ada: tanpa itu kita bisa memanggil diri sendiri.
    if (!S.selfId) {
      try {
        const me = await invoke("me");
        S.selfId = me && me.id;
      } catch (_) {}
    }
    const self = S.selfId;
    if (!self) return; // tidak bisa menentukan urutan dial dengan aman
    for (const pid of S.members) {
      if (pid === inc.from) continue;
      if (pid === self) continue;
      if (self && pid <= self) continue;
      try {
        await offerTo(pid);
      } catch (e) {
        console.warn("mesh gagal", pid, e);
      }
    }
    // Semua koneksi sudah dibuat: tampilkan seluruh peserta.
    renderParticipants();
  }

  function rejectCall(reason = "ditolak") {
    const inc = S.incoming;
    if (!inc) return;
    invoke("call_answer", {
      peerId: inc.from,
      callId: inc.callId,
      accept: false,
      sdp: "",
      reason,
    }).catch(() => {});
    S.incoming = null;
    closeIncomingPopup();
  }

  async function onAccepted(from, sdp) {
    const entry = S.pcs.get(from);
    if (!entry) return;
    // Jawaban bisa datang terlambat untuk koneksi yang sudah selesai.
    if (entry.pc.signalingState === "stable" && entry.pc.remoteDescription) return;
    await entry.pc.setRemoteDescription({ type: "answer", sdp });
    const q = entry.pendingIce.splice(0);
    q.forEach((c) => entry.pc.addIceCandidate(c).catch(() => {}));
  }

  function onIce(from, candidate, sdpMid, sdpMlineIndex) {
    const entry = S.pcs.get(from);
    if (!entry) return;
    const c = { candidate, sdpMid: String(sdpMid || "0"), sdpMLineIndex: sdpMlineIndex ?? 0 };
    if (!entry.pc.remoteDescription) {
      entry.pendingIce.push(c);
      return;
    }
    entry.pc.addIceCandidate(c).catch(() => {});
  }

  function toggleMute() {
    if (!S.local) return;
    S.muted = !S.muted;
    S.local.getAudioTracks().forEach((t) => (t.enabled = !S.muted));
    if (btnMute) btnMute.classList.toggle("on", S.muted);
    setState(S.muted ? "mikrofon mati" : "tersambung", S.muted ? "muted" : "active");
  }

  /**
   * Keluarkan satu peer dari panggilan.
   * `notify=false` dipakai saat peer itu sendiri yang mengakhiri koneksi.
   */
  function dropPeer(peerId, reason, notify) {
    const entry = S.pcs.get(peerId);
    if (!entry) return;
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.close();
    } catch (_) {}
    if (entry.audio) entry.audio.remove();
    S.pcs.delete(peerId);
    if (notify && S.callId) {
      invoke("call_end", { peerId, callId: S.callId, reason }).catch(() => {});
    }
    if (!S.pcs.size) cleanup();
  }

  function cleanup() {
    clearInterval(S._timer);
    stopSpeakingLoop();
    if (bar) bar.classList.remove("someone-speaking");
    const parts = document.getElementById("call-parts");
    if (parts) parts.innerHTML = "";
    S.pcs.forEach((e) => {
      try {
        e.pc.close();
      } catch (_) {}
      if (e.audio) e.audio.remove();
    });
    S.pcs.clear();
    if (S.local) S.local.getTracks().forEach((t) => t.stop());
    S.local = null;
    S.muted = false;
    S.state = "idle";
    S.callId = null;
    S.callerId = null;
    S.members = [];
    S.startedAt = 0;
    if (bar) bar.hidden = true;
    if (btnMute) btnMute.classList.remove("on");
  }

  function hangup(reason) {
    if (S.callId) {
      for (const pid of Array.from(S.pcs.keys())) {
        invoke("call_end", { peerId: pid, callId: S.callId, reason }).catch(() => {});
      }
    }
    cleanup();
  }

  /* ---------- panggilan masuk ---------- */

  /**
   * Isi avatar besar layar panggilan: foto peer kalau ada, selain itu inisial
   * dengan warna turunan dari namanya. Foto dimuat di belakang supaya inisial
   * tetap terlihat kalau gambarnya gagal.
   */
  function fillCallAvatar(el, id, label) {
    const text = String(label || "").trim() || "?";
    const initial = text.charAt(0).toUpperCase();
    let hue = 0;
    for (const ch of text) hue = (hue * 31 + ch.codePointAt(0)) % 360;
    el.style.background = `linear-gradient(160deg,hsl(${hue} 72% 62%),hsl(${(hue + 34) % 360} 64% 46%))`;
    el.classList.remove("has-photo");
    el.textContent = initial;

    let src = null;
    try {
      src = id ? photoOf(id) : null;
    } catch (_) {
      src = null;
    }
    if (!src) return;
    const img = new Image();
    img.alt = "";
    img.addEventListener("load", () => {
      if (!el.isConnected) return;
      el.classList.add("has-photo");
      el.textContent = "";
      el.appendChild(img);
    });
    img.src = src;
  }

  /** Layar panggilan masuk penuh: avatar, nama, tombol Tolak & Terima. */
  function showIncomingPopup(inc) {
    S.incoming = inc;
    closeIncomingPopup();
    const group = (inc.members || []).length > 2;
    const name = (inc.fromName || "").trim() || "Seseorang";
    const sub = group
      ? `panggilan grup · ${inc.members.length} peserta`
      : "panggilan suara masuk";

    const screen = document.createElement("div");
    screen.className = "call-screen";
    screen.id = "call-pop";
    screen.tabIndex = -1;
    screen.setAttribute("role", "dialog");
    screen.setAttribute("aria-modal", "true");
    screen.setAttribute("aria-label", group ? "Panggilan grup masuk" : "Panggilan suara masuk");
    screen.innerHTML = `
      <div class="call-screen-av" id="call-screen-av"></div>
      <div class="call-screen-name">${esc(name)}</div>
      <div class="call-screen-sub">${esc(sub)}</div>
      <div class="call-screen-actions">
        <button class="call-screen-btn end" id="cp-reject" title="Tolak" aria-label="Tolak panggilan">
          <span class="disc">${HANDSET}</span><span class="lbl">Tolak</span>
        </button>
        <button class="call-screen-btn ok" id="cp-accept" title="Terima" aria-label="Terima panggilan">
          <span class="disc">${HANDSET}</span><span class="lbl">Terima</span>
        </button>
      </div>`;
    document.body.appendChild(screen);
    fillCallAvatar(document.getElementById("call-screen-av"), inc.from, name);
    document.getElementById("cp-accept").onclick = acceptCall;
    document.getElementById("cp-reject").onclick = () => rejectCall("ditolak");
    // Fokus ke panelnya (bukan ke salah satu tombol) supaya tombol tidak
    // terpicu tanpa sengaja oleh Enter yang ditujukan ke kolom chat.
    screen.focus({ preventScroll: true });
    // Penelepon yang membatalkan saat masih dering tidak mengirim event apa pun
    // ke sini, jadi layar ditutup sendiri kalau tidak dijawab.
    S.ringTimer = setTimeout(() => closeIncomingPopup(), 45000);
    // Dering berulang selama layar panggilan tampil; berhenti saat diterima,
    // ditolak, atau panggilan batal. Status DND / popup dimatikan = tanpa dering.
    if (window.dekatSoundAllowed && window.dekatSoundAllowed()) playSound("ring");
  }

  function closeIncomingPopup() {
    if (window.dekatSoundAllowed && window.dekatSoundAllowed()) stopSound("ring");
    if (S.ringTimer) {
      clearTimeout(S.ringTimer);
      S.ringTimer = null;
    }
    const p = document.getElementById("call-pop");
    if (p) p.remove();
  }

  /* ---------- wiring event dari Rust ---------- */
  async function init() {
    buildBar();
    try {
      const me = await invoke("me");
      S.selfId = me && me.id;
    } catch (_) {}

    await listen("lc://call-incoming", (ev) => {
      const p = ev.payload;
      if (S.state !== "idle") {
        // Sudah di panggilan: tolak dengan alasan jelas (merge-call belum ada).
        invoke("call_answer", {
          peerId: p.from,
          callId: p.callId,
          accept: false,
          sdp: "",
          reason: "sedang dalam panggilan lain",
        }).catch(() => {});
        return;
      }
      showIncomingPopup(p);
    });

    await listen("lc://call-accepted", (ev) => {
      const p = ev.payload;
      onAccepted(p.from, p.sdp).catch(() => {});
    });

    await listen("lc://call-rejected", (ev) => {
      const p = ev.payload;
      // Masih dering dan belum dijawab: penelepon membatalkan, tutup layarnya.
      if (S.state === "idle") {
        closeIncomingPopup();
        return;
      }
      // Di grup, satu penolakan bukan akhir panggilan: keluarkan peer itu saja.
      if (S.pcs.size > 1) {
        const e = S.pcs.get(p.from);
        if (e) {
          try { e.pc.close(); } catch (_) {}
          if (e.audio) e.audio.remove();
          S.pcs.delete(p.from);
        }
        return;
      }
      setState("ditolak: " + (p.reason || "tidak dijawab"), "error");
      setTimeout(() => cleanup(), 1600);
    });

    await listen("lc://call-ice", (ev) => {
      const p = ev.payload;
      onIce(p.from, p.candidate, p.sdpMid, p.sdpMlineIndex);
    });

    await listen("lc://call-ended", (ev) => {
      if (S.state === "idle") {
        // Masih dering (belum dijawab): penelepon menutup panggilan.
        closeIncomingPopup();
        return;
      }
      const p = ev.payload;
      if (p && p.from) dropPeer(p.from, p.reason || "keluar");
    });
  }

  window.DekatCall = {
    init,
    startCall,
    acceptCall,
    rejectCall,
    hangup,
    setNameResolver,
    setPhotoResolver,
    state: () => S.state,
    isGroup,
    peerCount: () => S.pcs.size,
    members: () => S.members.slice(),
    // hook uji otomatis
    switchMic,
    listMics,
    speaking: () => Array.from(document.querySelectorAll(".call-p.speaking")).map((e) => e.dataset.peer),
    _pcs: () => Array.from(S.pcs.values()).map((e) => e.pc),
    _local: () => S.local,
  };
})();