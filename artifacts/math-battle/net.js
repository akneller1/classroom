/* Live connection between the teacher's screen (host) and student Chromebooks.
   Default: PeerJS (WebRTC). The teacher's browser runs the game; students connect
   straight to it. Nothing is stored on any server, and the game ends when the
   teacher closes the tab.
   ?local in the address uses a BroadcastChannel instead, so a whole class can be
   simulated in tabs of one browser (for trying it out and for automated tests). */
(function () {
  "use strict";
  const PREFIX = "mrksclassroom-mathbattle-";
  const local = new URLSearchParams(location.search).has("local");

  function wrapPeerConn(c) {
    const conn = { id: c.peer + ":" + c.connectionId, send: (m) => { try { if (c.open) c.send(JSON.stringify(m)); } catch (e) {} },
      onData: () => {}, onClose: () => {}, close: () => c.close() };
    c.on("data", (d) => { try { conn.onData(typeof d === "string" ? JSON.parse(d) : d); } catch (e) {} });
    c.on("close", () => conn.onClose());
    c.on("error", () => conn.onClose());
    return conn;
  }

  const PEER_OPTS = { debug: 0, config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }] } };

  /* host(code, onConn, onReady, onError) */
  function hostPeer(code, onConn, onReady, onError) {
    const peer = new Peer(PREFIX + code, PEER_OPTS);
    peer.on("open", () => onReady());
    peer.on("connection", (c) => { c.on("open", () => onConn(wrapPeerConn(c))); });
    peer.on("error", (e) => onError(e.type || "error"));
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (e) {} });
    return { close: () => peer.destroy() };
  }
  function joinPeer(code, onOpen, onError) {
    const peer = new Peer(PEER_OPTS);
    let done = false;
    peer.on("open", () => {
      const c = peer.connect(PREFIX + code, { reliable: true });
      c.on("open", () => { done = true; onOpen(wrapPeerConn(c)); });
    });
    peer.on("error", (e) => { if (!done) onError(e.type === "peer-unavailable" ? "no-game" : e.type || "error"); else onError("lost"); });
    setTimeout(() => { if (!done) onError("timeout"); }, 15000);
    return { close: () => peer.destroy() };
  }

  /* BroadcastChannel stand-in with the same shape. */
  function hostLocal(code, onConn, onReady) {
    const ch = new BroadcastChannel(PREFIX + code), conns = {};
    ch.onmessage = (ev) => {
      const { from, to, data, hello, bye } = ev.data;
      if (to !== "host") return;
      if (hello) {
        const conn = { id: from, send: (m) => ch.postMessage({ from: "host", to: from, data: m }), onData: () => {}, onClose: () => {}, close: () => ch.postMessage({ from: "host", to: from, bye: true }) };
        conns[from] = conn; ch.postMessage({ from: "host", to: from, welcome: true }); onConn(conn); return;
      }
      if (bye && conns[from]) { conns[from].onClose(); delete conns[from]; return; }
      if (conns[from]) conns[from].onData(data);
    };
    setTimeout(onReady, 50);
    return { close: () => ch.close() };
  }
  function joinLocal(code, onOpen, onError) {
    const ch = new BroadcastChannel(PREFIX + code), me = "s" + Math.random().toString(36).slice(2, 10);
    let conn = null;
    ch.onmessage = (ev) => {
      const { to, data, welcome, bye } = ev.data;
      if (to !== me) return;
      if (welcome) { conn = { id: me, send: (m) => ch.postMessage({ from: me, to: "host", data: m }), onData: () => {}, onClose: () => {}, close: () => ch.postMessage({ from: me, to: "host", bye: true }) }; onOpen(conn); return; }
      if (bye && conn) { conn.onClose(); return; }
      if (conn) conn.onData(data);
    };
    ch.postMessage({ from: me, to: "host", hello: true });
    addEventListener("pagehide", () => ch.postMessage({ from: me, to: "host", bye: true }));
    setTimeout(() => { if (!conn) onError("no-game"); }, 2500);
    return { close: () => ch.close() };
  }

  window.MB_net = local
    ? { host: hostLocal, join: joinLocal, local: true }
    : { host: hostPeer, join: joinPeer, local: false };
})();
