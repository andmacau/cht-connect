// CHT Connect live streaming: host browser streams to each viewer over WebRTC.
// Signalling runs over Supabase Realtime broadcast (or BroadcastChannel in demo mode).
// For large audiences, add a TURN server or an SFU (LiveKit, Cloudflare Stream) via ICE_SERVERS in config.js.
const ICE = (window.CHT_CONNECT_CONFIG || {}).ICE_SERVERS || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
const desc = (d) => ({ type: d.type, sdp: d.sdp })

export class LiveHost {
  constructor(api, { onViewers, onState } = {}) {
    this.api = api; this.peers = new Map(); this.pending = new Map(); this.onViewers = onViewers; this.onState = onState
    this.kind = 'camera'; this.mic = true; this.cam = true
  }
  async capture(kind = 'camera') {
    let s
    if (kind === 'screen') {
      const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })
      let mic = null; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch { }
      s = new MediaStream([...scr.getVideoTracks(), ...(mic ? mic.getAudioTracks() : scr.getAudioTracks())])
      scr.getVideoTracks()[0].onended = () => this.onState && this.onState('screen-ended')
    } else {
      s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: { echoCancellation: true, noiseSuppression: true } })
    }
    this.kind = kind
    return s
  }
  async preview(kind = 'camera') {
    const s = await this.capture(kind)
    if (this.stream) this.stream.getTracks().forEach(t => t.stop())
    this.stream = s; this.applyToggles()
    return s
  }
  async switchTo(kind) {
    const s = await this.capture(kind)
    const v = s.getVideoTracks()[0], a = s.getAudioTracks()[0]
    for (const pc of this.peers.values()) for (const snd of pc.getSenders()) {
      if (snd.track?.kind === 'video' && v) await snd.replaceTrack(v)
      if (snd.track?.kind === 'audio' && a) await snd.replaceTrack(a)
    }
    if (this.stream) this.stream.getTracks().forEach(t => t.stop())
    this.stream = s; this.applyToggles()
    return s
  }
  applyToggles() { this.stream?.getAudioTracks().forEach(t => t.enabled = this.mic); this.stream?.getVideoTracks().forEach(t => t.enabled = this.cam) }
  setMic(on) { this.mic = on; this.applyToggles() }
  setCam(on) { this.cam = on; this.applyToggles() }
  async start(postId) {
    this.postId = postId
    this.sig = this.api.signal(postId, 'host', (t, d) => this.on(t, d))
    await this.sig.ready
    this.sig.send('host-start')
    this.alive = setInterval(() => this.sig.send('host-alive'), 5000)
    this.started = Date.now()
  }
  async on(t, d) {
    if (t === 'join') return this.addViewer(d.from)
    if (t === 'leave') return this.drop(d.from)
    const pc = this.peers.get(d.from)
    if (t === 'answer' && d.to === 'host' && pc) {
      await pc.setRemoteDescription(d.sdp).catch(() => { })
      for (const c of this.pending.get(d.from) || []) pc.addIceCandidate(c).catch(() => { })
      this.pending.delete(d.from)
    }
    if (t === 'ice' && d.to === 'host') {
      if (pc && pc.remoteDescription) pc.addIceCandidate(d.c).catch(() => { })
      else { const q = this.pending.get(d.from) || []; q.push(d.c); this.pending.set(d.from, q) }
    }
  }
  async addViewer(id) {
    if (!this.stream) return
    this.drop(id, true)
    const pc = new RTCPeerConnection({ iceServers: ICE })
    this.peers.set(id, pc)
    this.stream.getTracks().forEach(tr => pc.addTrack(tr, this.stream))
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send('ice', { to: id, from: 'host', c: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.drop(id); this.emit() }
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer)
    this.sig.send('offer', { to: id, sdp: desc(pc.localDescription) })
  }
  drop(id, quiet) { const pc = this.peers.get(id); if (pc) { try { pc.close() } catch { } this.peers.delete(id) } this.pending.delete(id); if (!quiet) this.emit() }
  viewers() { return [...this.peers.values()].filter(pc => pc.connectionState === 'connected').length }
  emit() { this.onViewers && this.onViewers(this.viewers()) }
  stop() {
    try { this.sig?.send('end') } catch { }
    clearInterval(this.alive)
    for (const id of [...this.peers.keys()]) this.drop(id, true)
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null
    setTimeout(() => this.sig?.close(), 300)
  }
}

export class LiveViewer {
  constructor(api, postId, video, { onState } = {}) {
    this.api = api; this.postId = postId; this.video = video; this.onState = onState
    this.id = 'v' + Math.random().toString(36).slice(2, 10); this.pending = []
  }
  async start() {
    this.state('waiting')
    this.sig = this.api.signal(this.postId, 'viewer', (t, d) => this.on(t, d))
    await this.sig.ready
    this.join()
    this.timer = setInterval(() => { if (!this.connected) this.join() }, 4000)
  }
  state(s) { this.st = s; this.onState && this.onState(s) }
  join() { this.sig.send('join', { from: this.id }) }
  async on(t, d) {
    if (t === 'host-start' && !this.connected) return this.join()
    if (t === 'end') { this.state('ended'); return this.stop(false) }
    if (t === 'offer' && d.to === this.id) {
      try { this.pc?.close() } catch { }
      const pc = this.pc = new RTCPeerConnection({ iceServers: ICE })
      pc.ontrack = (e) => { if (this.video.srcObject !== e.streams[0]) this.video.srcObject = e.streams[0]; this.video.play().catch(() => { }) }
      pc.onicecandidate = (e) => { if (e.candidate) this.sig.send('ice', { to: 'host', from: this.id, c: e.candidate.toJSON() }) }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') { this.connected = true; this.state('playing') }
        if (['failed', 'disconnected'].includes(pc.connectionState)) { this.connected = false; this.state('waiting') }
      }
      await pc.setRemoteDescription(d.sdp)
      for (const c of this.pending) pc.addIceCandidate(c).catch(() => { }); this.pending = []
      const a = await pc.createAnswer(); await pc.setLocalDescription(a)
      this.sig.send('answer', { to: 'host', from: this.id, sdp: desc(pc.localDescription) })
    }
    if (t === 'ice' && d.to === this.id) {
      if (this.pc && this.pc.remoteDescription) this.pc.addIceCandidate(d.c).catch(() => { }); else this.pending.push(d.c)
    }
  }
  stop(leave = true) {
    clearInterval(this.timer)
    try { if (leave) this.sig?.send('leave', { from: this.id }) } catch { }
    try { this.pc?.close() } catch { }
    setTimeout(() => this.sig?.close(), 200)
  }
}
