/**
 * app.js — ส่องปั๊บ รับเฮง by Electronics
 * โลจิกเกม · สุ่มภารกิจ 5 จาก 9 · เสียง (Web Audio + speechSynthesis) · จัดการ AR Target · Simulator
 *
 * ไฟล์นี้โหลดใน <head> (ก่อน <a-scene>) เพื่อให้ลงทะเบียน A-Frame component ทัน
 * ส่วนที่ยุ่งกับ DOM จะรอ DOMContentLoaded
 */
(function () {
  'use strict';

  const DATA = window.BLESSINGS || [];
  const MISSION_SIZE = 5;
  const STORAGE_KEY = 'sopap-rabheng-state-v1';
  const params = new URLSearchParams(location.search);
  const FORCE_DEMO = ['true', '1', 'yes'].includes((params.get('demo') || '').toLowerCase());

  // เบราว์เซอร์ในแอป (LINE / Facebook / IG ฯลฯ) มักเปิดกล้องแล้วจอดำ
  const UA = navigator.userAgent || '';
  const IS_IOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const IN_APP = /\bLine\//i.test(UA) ? 'LINE'
    : /FBAN|FBAV|FB_IAB|FBIOS/i.test(UA) ? 'Facebook'
    : /Messenger/i.test(UA) ? 'Messenger'
    : /Instagram/i.test(UA) ? 'Instagram'
    : /MicroMessenger/i.test(UA) ? 'WeChat'
    : /musical_ly|TikTok|BytedanceWebview/i.test(UA) ? 'TikTok'
    : /KAKAOTALK/i.test(UA) ? 'KakaoTalk'
    : '';
  // LINE รองรับพารามิเตอร์ openExternalBrowser=1 → เด้งไปเปิดในเบราว์เซอร์หลักให้อัตโนมัติ
  if (IN_APP === 'LINE' && params.get('openExternalBrowser') !== '1') {
    const u = new URL(location.href);
    u.searchParams.set('openExternalBrowser', '1');
    location.replace(u.toString());
  }

  /* =========================================================
     1) A-Frame component: โมเดลโฮโลแกรมสีทอง (torus + octahedron)
     ========================================================= */
  const fontsReady = (() => {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const chars = DATA.map((d) => d.hanzi).join('');
    const wait = Promise.all([
      document.fonts.load('900 160px "Noto Sans SC"', chars),
      document.fonts.load('600 40px "Prompt"', 'Fúฝู')
    ]).catch(() => {});
    const timeout = new Promise((r) => setTimeout(r, 3500));
    return Promise.race([wait, timeout]);
  })();

  function makeHoloTexture(item) {
    const id = 'holo-tex-' + item.id;
    let cv = document.getElementById(id);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = id;
      cv.className = 'holo-tex';
      cv.width = 512;
      cv.height = 512;
      document.body.appendChild(cv);
    }
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 512, 512);
    // เรืองแสงด้านหลัง
    const g = c.createRadialGradient(256, 236, 20, 256, 236, 250);
    g.addColorStop(0, 'rgba(255,215,0,0.55)');
    g.addColorStop(0.55, 'rgba(255,140,0,0.18)');
    g.addColorStop(1, 'rgba(255,215,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    // ตัวอักษรจีน
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 300px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    c.lineWidth = 18;
    c.strokeStyle = 'rgba(110,0,0,0.95)';
    c.strokeText(item.hanzi, 256, 222);
    const tg = c.createLinearGradient(0, 80, 0, 380);
    tg.addColorStop(0, '#FFF6C2');
    tg.addColorStop(0.5, '#FFD700');
    tg.addColorStop(1, '#C58F00');
    c.fillStyle = tg;
    c.fillText(item.hanzi, 256, 222);
    // พินอิน
    c.font = '600 54px "Prompt", sans-serif';
    c.lineWidth = 8;
    c.strokeText(item.pinyin + ' (' + item.reading + ')', 256, 440);
    c.fillStyle = '#FFE680';
    c.fillText(item.pinyin + ' (' + item.reading + ')', 256, 440);
    return '#' + id;
  }

  function mk(tag, attrs, parent) {
    const el = document.createElement(tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(el);
    return el;
  }

  if (window.AFRAME) {
    AFRAME.registerComponent('holo-badge', {
      schema: { index: { type: 'int', default: 0 } },
      init: function () {
        const root = this.el;
        const i = this.data.index;
        const item = DATA[i];
        if (!item) return;
        const GOLD = '#FFD700';
        const goldMat = 'color: ' + GOLD + '; metalness: 0.85; roughness: 0.25; emissive: #B8860B; emissiveIntensity: 0.55';
        const holoMat = 'color: ' + GOLD + '; shader: flat; transparent: true; opacity: 0.35; side: double';

        // แผ่นเรืองแสงบนป้าย
        mk('a-circle', {
          radius: 0.56, position: '0 0 0.01', material: holoMat,
          animation: 'property: material.opacity; from: 0.12; to: 0.38; dir: alternate; loop: true; dur: 1400; easing: easeInOutSine'
        }, root);

        // วงแหวนหลัก หมุนในระนาบป้าย
        const ringSpin = mk('a-entity', {
          position: '0 0 0.03',
          animation: 'property: rotation; to: 0 0 360; loop: true; dur: ' + (7000 + i * 400) + '; easing: linear'
        }, root);
        mk('a-torus', { radius: 0.52, 'radius-tubular': 0.012, 'segments-tubular': 64, material: goldMat }, ringSpin);
        // จุด via บนวงแหวน (ตำแหน่งต่างกันตาม index)
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + i * 0.3;
          mk('a-octahedron', {
            radius: 0.03, position: (Math.cos(a) * 0.52).toFixed(3) + ' ' + (Math.sin(a) * 0.52).toFixed(3) + ' 0',
            material: goldMat
          }, ringSpin);
        }

        // กลุ่มลอยขึ้นลง
        const floatG = mk('a-entity', {
          position: '0 0 0.35',
          animation: 'property: position; from: 0 0 0.32; to: 0 0 0.48; dir: alternate; loop: true; dur: 1600; easing: easeInOutSine'
        }, root);

        // วงแหวนเอียงรอบแกนกลาง
        mk('a-torus', {
          radius: 0.3, 'radius-tubular': 0.01, rotation: '70 0 0', material: goldMat,
          animation: 'property: rotation; from: 70 0 0; to: 70 360 0; loop: true; dur: 5000; easing: linear'
        }, floatG);
        mk('a-torus', {
          radius: 0.24, 'radius-tubular': 0.008, rotation: '0 70 0', material: holoMat + '; opacity: 0.7',
          animation: 'property: rotation; from: 0 70 0; to: 360 70 0; loop: true; dur: 6500; easing: linear'
        }, floatG);

        // คริสตัล octahedron หมุน
        const crystal = mk('a-entity', {
          rotation: '90 0 0',
          animation: 'property: rotation; from: 90 0 0; to: 90 360 0; loop: true; dur: 4000; easing: linear'
        }, floatG);
        mk('a-octahedron', { radius: 0.15, material: goldMat }, crystal);
        mk('a-octahedron', { radius: 0.2, material: 'color: #FFE680; wireframe: true; shader: flat; transparent: true; opacity: 0.8' }, crystal);

        // ป้ายโฮโลแกรมอักษรจีน ลอยเหนือป้าย
        const sign = mk('a-plane', {
          width: 0.62, height: 0.62, position: '0 0.78 0.25',
          material: 'shader: flat; transparent: true; opacity: 0; side: double; alphaTest: 0.02',
          animation: 'property: position; from: 0 0.74 0.25; to: 0 0.82 0.25; dir: alternate; loop: true; dur: 1800; easing: easeInOutSine',
          'animation__in': 'property: scale; from: 0.3 0.3 0.3; to: 1 1 1; dur: 600; easing: easeOutBack; startEvents: holo-in'
        }, root);
        fontsReady.then(() => {
          const sel = makeHoloTexture(item);
          sign.setAttribute('material', 'src: ' + sel + '; shader: flat; transparent: true; opacity: 1; side: double; alphaTest: 0.02');
        });

        // ประกายรอบ ๆ
        const sparkG = mk('a-entity', {
          position: '0 0 0.2',
          animation: 'property: rotation; to: 0 0 -360; loop: true; dur: 9000; easing: linear'
        }, root);
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.4;
          mk('a-octahedron', {
            radius: 0.035, position: (Math.cos(a) * 0.68).toFixed(3) + ' ' + (Math.sin(a) * 0.68).toFixed(3) + ' ' + (0.1 + k * 0.06).toFixed(2),
            material: 'color: #FFF3A6; shader: flat'
          }, sparkG);
        }

        // เล่นแอนิเมชันตอนพบเป้า
        const target = root.parentEl || root.parentNode;
        if (target && target.addEventListener) {
          target.addEventListener('targetFound', () => sign.emit('holo-in'));
        }
      }
    });
  }

  /* =========================================================
     2) เสียง: Web Audio API (SFX) + speechSynthesis (ภาษาจีน)
     ========================================================= */
  const Sound = (() => {
    let ctx = null;
    let master = null;
    let zhVoice = null;

    function pickVoice() {
      if (!('speechSynthesis' in window)) return;
      const vs = window.speechSynthesis.getVoices() || [];
      zhVoice =
        vs.find((v) => /zh[-_]CN/i.test(v.lang)) ||
        vs.find((v) => /cmn/i.test(v.lang)) ||
        vs.find((v) => /^zh/i.test(v.lang)) ||
        null;
    }
    if ('speechSynthesis' in window) {
      pickVoice();
      window.speechSynthesis.addEventListener && window.speechSynthesis.addEventListener('voiceschanged', pickVoice);
    }

    /* ----- เสียงพูดสำรอง: ไฟล์เสียงในโฟลเดอร์ audio/ และ TTS ออนไลน์ ----- */
    const VOICE_DIR = 'audio/';
    const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    const voiceEl = new Audio();
    voiceEl.preload = 'auto';
    voiceEl.setAttribute('playsinline', '');
    let hasLocalAudio = false;
    let localProbed = false;
    let currentUtt = null;   // เก็บอ้างอิงไว้ กัน Chrome เก็บกวาด utterance ทิ้งกลางคัน
    let token = 0;
    let lastCancelAt = 0;
    let noVoiceHandler = null;

    function probeLocalAudio() {
      if (localProbed || location.protocol === 'file:') return;
      localProbed = true;
      fetch(VOICE_DIR + '0.mp3', { method: 'HEAD', cache: 'no-store' })
        .then((r) => {
          const ct = (r.headers.get('content-type') || '').toLowerCase();
          hasLocalAudio = r.ok && !ct.includes('text/html');
        })
        .catch(() => {});
    }
    function onlineTtsUrl(text) {
      return 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&ttsspeed=0.7&q=' + encodeURIComponent(text);
    }

    function unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          if (!ctx) {
            ctx = new AC();
            const comp = ctx.createDynamicsCompressor();
            master = ctx.createGain();
            master.gain.value = 0.9;
            master.connect(comp);
            comp.connect(ctx.destination);
          }
          if (ctx.state === 'suspended') ctx.resume();
          // เล่นบัฟเฟอร์เงียบ 1 ครั้งเพื่อปลดล็อก iOS
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch (e) { /* ignore */ }
      }
      // ปลดล็อก <audio> สำหรับเสียงพูดสำรอง (iOS ต้องเล่นครั้งแรกใน user gesture)
      try {
        voiceEl.src = SILENT_WAV;
        const p = voiceEl.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* ignore */ }
      // ปลดล็อก speechSynthesis ด้วยประโยคจริง (iOS ไม่นับข้อความว่าง)
      if ('speechSynthesis' in window) {
        try {
          pickVoice();
          const synth = window.speechSynthesis;
          synth.cancel();
          synth.resume();
          const u = new SpeechSynthesisUtterance(zhVoice ? '新年快乐' : ' ');
          u.lang = 'zh-CN';
          if (zhVoice) u.voice = zhVoice;
          u.volume = zhVoice ? 1 : 0;
          u.rate = 0.85;
          currentUtt = u;
          synth.speak(u);
        } catch (e) { /* ignore */ }
      }
      probeLocalAudio();
    }

    function tone(freq, at, dur, opt) {
      if (!ctx) return;
      const o = Object.assign({ type: 'sine', gain: 0.18, slideTo: 0 }, opt || {});
      const t = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type;
      osc.frequency.setValueAtTime(freq, t);
      if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.gain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
    function bell(freq, at, dur, gain) {
      tone(freq, at, dur, { type: 'triangle', gain: gain });
      tone(freq * 2, at, dur * 0.6, { type: 'sine', gain: gain * 0.35 });
      tone(freq * 3.01, at, dur * 0.3, { type: 'sine', gain: gain * 0.12 });
    }
    function noise(at, dur, gain, filterFreq) {
      if (!ctx) return;
      const t = ctx.currentTime + at;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq || 1200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t);
    }

    // บันไดเสียงเพนทาโทนิก (C D E G A) ให้ฟีลจีน
    const sfx = {
      success() {
        [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, i * 0.075, 0.6, 0.16));
        tone(1567.98, 0.42, 0.12, { type: 'square', gain: 0.05 });
        tone(2093, 0.5, 0.35, { type: 'square', gain: 0.05 });
      },
      again() {
        bell(783.99, 0, 0.35, 0.12);
        bell(1046.5, 0.09, 0.45, 0.12);
      },
      miss() {
        tone(440, 0, 0.18, { type: 'triangle', gain: 0.14 });
        tone(330, 0.14, 0.3, { type: 'triangle', gain: 0.14, slideTo: 300 });
      },
      tap() { tone(1200, 0, 0.06, { type: 'sine', gain: 0.08 }); },
      victory() {
        // ฉาบ + ฆ้อง + แฟนแฟร์
        noise(0, 0.9, 0.25, 6000);
        tone(98, 0, 2.6, { type: 'sine', gain: 0.35, slideTo: 92 });
        tone(196.5, 0, 2.0, { type: 'sine', gain: 0.12 });
        const seq = [523.25, 659.25, 783.99, 880, 1046.5, 880, 1046.5, 1318.5];
        seq.forEach((f, i) => bell(f, 0.35 + i * 0.12, i === seq.length - 1 ? 1.4 : 0.5, 0.15));
        [0.9, 1.3, 1.7].forEach((t) => noise(t, 0.5, 0.08, 3000));
      }
    };

    function stopVoice() {
      token++;
      try { voiceEl.pause(); } catch (e) { /* ignore */ }
      if ('speechSynthesis' in window) {
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) { synth.cancel(); lastCancelAt = performance.now(); }
      }
    }

    // เล่นไฟล์เสียงผ่าน <audio> → resolve(true) เมื่อเริ่มเล่นจริง
    function playUrl(url, my) {
      return new Promise((resolve) => {
        if (my !== token) return resolve(false);
        let done = false;
        const fin = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          voiceEl.onplaying = voiceEl.onerror = null;
          if (!ok) { try { voiceEl.pause(); } catch (e) { /* ignore */ } }
          resolve(ok);
        };
        const timer = setTimeout(() => fin(false), 5000);
        voiceEl.onplaying = () => fin(my === token);
        voiceEl.onerror = () => fin(false);
        try {
          voiceEl.src = url;
          const p = voiceEl.play();
          if (p && p.catch) p.catch(() => fin(false));
        } catch (e) { fin(false); }
      });
    }

    // อ่านด้วยเสียงภาษาจีนในเครื่อง → resolve(true) เมื่อเริ่มพูดจริง
    function trySynth(text, my) {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) return resolve(false);
        const synth = window.speechSynthesis;
        pickVoice();
        const voicesLoaded = (synth.getVoices() || []).length > 0;
        // มีรายการเสียงแล้วแต่ไม่มีเสียงจีน = พูดไปก็เงียบ (เสียงอังกฤษจะข้ามอักษรจีน)
        if (voicesLoaded && !zhVoice) return resolve(false);
        let done = false;
        const fin = (ok) => { if (done) return; done = true; clearTimeout(timer); resolve(ok); };
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-CN';
        if (zhVoice) u.voice = zhVoice;
        u.rate = 0.75;
        u.pitch = 1.05;
        u.volume = 1;
        u.onstart = () => fin(true);
        u.onerror = () => fin(false);
        currentUtt = u;
        // ถ้าไม่เริ่มพูดภายใน 2.5 วิ (คิวค้าง/ไม่มีเสียง) ให้ไปใช้ทางสำรอง
        const timer = setTimeout(() => { if (!done) { synth.cancel(); fin(false); } }, 2500);
        const go = () => { if (my !== token) return fin(false); synth.resume(); synth.speak(u); };
        // Chrome/Android: speak() ทันทีหลัง cancel() บางทีเสียงหาย จึงหน่วงเล็กน้อย
        if (performance.now() - lastCancelAt < 120) setTimeout(go, 120);
        else go();
      });
    }

    /**
     * อ่านออกเสียงภาษาจีน ลำดับทางเลือก:
     * 1) ไฟล์อัดเสียงเอง audio/<key>.mp3 (ถ้ามี)  2) เสียงภาษาจีนในเครื่อง (speechSynthesis)
     * 3) TTS ออนไลน์  4) แจ้งผู้เล่นว่าอุปกรณ์ไม่มีเสียงจีน
     */
    async function speak(text, key) {
      if (!text) return;
      stopVoice();
      const my = token;
      if (hasLocalAudio && key != null && await playUrl(VOICE_DIR + key + '.mp3', my)) return;
      if (my !== token) return;
      if (await trySynth(text, my)) return;
      if (my !== token) return;
      if (navigator.onLine !== false && await playUrl(onlineTtsUrl(text), my)) return;
      if (my === token && noVoiceHandler) noVoiceHandler();
    }
    function onNoVoice(fn) { noVoiceHandler = fn; }

    function play(name) {
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      try { sfx[name] && sfx[name](); } catch (e) { /* ignore */ }
    }

    return { unlock, play, speak, onNoVoice };
  })();

  function vibrate(p) {
    if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } }
  }

  /* =========================================================
     3) Confetti / พลุ (Canvas)
     ========================================================= */
  const Confetti = (() => {
    let cv, ctx, parts = [], raf = 0, until = 0, w = 0, h = 0;
    const COLORS = ['#FFD700', '#FFE680', '#FFF6C2', '#FF3B3B', '#B30000', '#FFFFFF', '#FFB300'];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];

    function init() {
      cv = document.getElementById('confetti');
      ctx = cv.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
    }
    function resize() {
      if (!cv) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function burst(x, y, n, power, firework) {
      for (let i = 0; i < n; i++) {
        const a = firework ? (i / n) * Math.PI * 2 : rnd(0, Math.PI * 2);
        const s = power * (firework ? rnd(0.85, 1) : rnd(0.35, 1));
        parts.push({
          x, y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - (firework ? 0 : power * 0.35),
          g: firework ? 0.06 : rnd(0.1, 0.18),
          sz: firework ? rnd(2, 3.5) : rnd(5, 10),
          r: rnd(0, 6.28), vr: rnd(-0.25, 0.25),
          c: firework ? pick(['#FFD700', '#FFF3A6', '#FF5A36']) : pick(COLORS),
          shape: firework ? 'dot' : (Math.random() < 0.3 ? 'coin' : 'rect'),
          life: 0, max: firework ? rnd(50, 80) : rnd(150, 240),
          drag: firework ? 0.96 : 0.985,
          wob: rnd(0, 10)
        });
      }
    }
    function rain(n) {
      for (let i = 0; i < n; i++) {
        parts.push({
          x: rnd(0, w), y: rnd(-h * 0.6, -10), vx: rnd(-1, 1), vy: rnd(1, 3), g: 0.05,
          sz: rnd(6, 11), r: rnd(0, 6.28), vr: rnd(-0.2, 0.2), c: pick(COLORS),
          shape: Math.random() < 0.3 ? 'coin' : 'rect', life: 0, max: 400, drag: 0.995, wob: rnd(0, 10)
        });
      }
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      const now = performance.now();
      if (now < until && Math.random() < 0.05) {
        burst(rnd(w * 0.15, w * 0.85), rnd(h * 0.12, h * 0.45), 46, rnd(4, 6.5), true);
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.g;
        p.x += p.vx + (p.shape === 'dot' ? 0 : Math.sin((p.life + p.wob) / 9) * 0.7);
        p.y += p.vy;
        p.r += p.vr;
        p.life++;
        const alpha = Math.max(0, Math.min(1, (p.max - p.life) / 30));
        if (p.life > p.max || p.y > h + 40 || alpha <= 0) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.c;
        if (p.shape === 'dot') {
          ctx.shadowColor = p.c; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(0, 0, p.sz, 0, Math.PI * 2); ctx.fill();
        } else if (p.shape === 'coin') {
          ctx.scale(Math.cos(p.r), 1);
          ctx.beginPath(); ctx.arc(0, 0, p.sz * 0.6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(120,70,0,0.6)'; ctx.lineWidth = 1.5;
          ctx.strokeRect(-p.sz * 0.18, -p.sz * 0.18, p.sz * 0.36, p.sz * 0.36);
        } else {
          ctx.rotate(p.r);
          ctx.scale(1, Math.cos(p.r * 1.7));
          ctx.fillRect(-p.sz / 2, -p.sz * 0.3, p.sz, p.sz * 0.6);
        }
        ctx.restore();
      }
      if (parts.length || now < until) raf = requestAnimationFrame(frame);
      else { raf = 0; ctx.clearRect(0, 0, w, h); }
    }
    function start(duration) {
      if (!cv) init();
      resize();
      until = performance.now() + (duration || 6000);
      burst(w * 0.2, h * 0.65, 90, 13);
      burst(w * 0.8, h * 0.65, 90, 13);
      rain(120);
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function stop() {
      until = 0; parts = [];
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ctx) ctx.clearRect(0, 0, w, h);
    }
    return { start, stop };
  })();

  /* =========================================================
     4) สถานะเกม (บันทึกใน localStorage กันรีเฟรชหาย)
     ========================================================= */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function newMission() {
    return {
      mission: shuffle(DATA.map((d) => d.id)).slice(0, MISSION_SIZE),
      found: [],
      startedAt: Date.now(),
      completedAt: 0,
      code: ''
    };
  }
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && Array.isArray(s.mission) && s.mission.length === MISSION_SIZE &&
          s.mission.every((id) => DATA[id]) && Array.isArray(s.found)) {
        s.found = s.found.filter((id) => s.mission.includes(id));
        return s;
      }
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  let state = newMission();
  let demoMode = false;
  let gameStarted = false;
  let victoryOpen = false;
  let currentCardId = -1;
  const lastSeen = {};
  const visibleTargets = new Set();
  let scanHintTimer = null;

  /* =========================================================
     5) DOM / UI
     ========================================================= */
  const $ = (id) => document.getElementById(id);
  let ui = {};

  function renderHUD(popId) {
    ui.slots.innerHTML = '';
    state.mission.forEach((id) => {
      const d = DATA[id];
      const found = state.found.includes(id);
      const li = document.createElement('li');
      li.className = 'slot' + (found ? ' found' : '') + (popId === id ? ' pop' : '');
      // กติกา: ช่องที่ยังไม่พบ แสดงแค่ "?" + คำแปลไทย ห้ามเฉลยอักษรจีน/พินอิน
      li.innerHTML = found
        ? '<span class="hz">' + d.hanzi + '</span><span class="th">' + d.meaning + '</span><span class="check">✓</span>'
        : '<span class="q">?</span><span class="th">' + d.meaning + '</span>';
      li.setAttribute('aria-label', found ? ('พบแล้ว ' + d.hanzi + ' ' + d.meaning) : ('ยังไม่พบ คำใบ้ ' + d.meaning));
      ui.slots.appendChild(li);
    });
    ui.count.textContent = state.found.length;
    ui.bar.style.width = (state.found.length / MISSION_SIZE) * 100 + '%';
  }

  function renderSimulator() {
    ui.simButtons.innerHTML = '';
    DATA.forEach((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sim-btn';
      // แสดงเฉพาะอักษรจีน + พินอิน/คำอ่าน (ไม่มีคำแปลไทย เหมือนป้ายจริง)
      b.innerHTML = '<span class="hz">' + d.hanzi + '</span><span class="py">' + d.pinyin + ' (' + d.reading + ')</span>';
      b.setAttribute('aria-label', 'จำลองส่องป้าย ' + d.hanzi + ' ' + d.pinyin);
      b.addEventListener('click', () => {
        b.classList.add('press');
        setTimeout(() => b.classList.remove('press'), 160);
        onTargetFound(d.id, 'sim');
      });
      ui.simButtons.appendChild(b);
    });
  }

  function enableSimulator(reason) {
    demoMode = true;
    document.body.classList.add('demo');
    document.body.classList.remove('ar-live');
    document.documentElement.classList.remove('ar-live');
    ui.simBar.classList.remove('hidden');
    ui.modePill.textContent = '🧪 โหมดจำลอง' + (reason ? ' · ' + reason : '');
    ui.modePill.classList.remove('hidden');
    ui.scanText.textContent = 'แตะป้ายด้านล่างแทนการส่องกล้อง';
    requestAnimationFrame(updateSimHeight);
  }
  function updateSimHeight() {
    const h = ui.simBar.classList.contains('hidden') ? 0 : ui.simBar.offsetHeight;
    document.documentElement.style.setProperty('--sim-h', h + 'px');
  }

  let toastTimer = null;
  function toast(html, ms) {
    ui.toast.innerHTML = html;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms || 3200);
  }

  function showScanHint(show) {
    clearTimeout(scanHintTimer);
    if (show) {
      scanHintTimer = setTimeout(() => {
        if (!victoryOpen && gameStarted && !ui.kcard.classList.contains('show')) ui.scanHint.classList.remove('hidden');
      }, 900);
    } else {
      ui.scanHint.classList.add('hidden');
    }
  }

  function showCard(id, isNew) {
    const d = DATA[id];
    currentCardId = id;
    ui.kcStatus.textContent = isNew
      ? '✓ เก็บได้แล้ว! (' + state.found.length + '/' + MISSION_SIZE + ')'
      : '✓ คำนี้คุณเก็บไปแล้ว';
    ui.kcStatus.classList.toggle('again', !isNew);
    ui.kcHanzi.textContent = d.hanzi;
    ui.kcPinyin.textContent = d.pinyin;
    ui.kcReading.textContent = '(' + d.reading + ')';
    ui.kcMeaning.textContent = d.meaning;
    ui.kcFact.textContent = d.fact;
    ui.kcard.classList.remove('show');
    void ui.kcard.offsetWidth; // restart transition
    ui.kcard.classList.add('show');
    ui.kcard.setAttribute('aria-hidden', 'false');
    showScanHint(false);
  }
  function hideCard() {
    ui.kcard.classList.remove('show');
    ui.kcard.setAttribute('aria-hidden', 'true');
    currentCardId = -1;
    if (gameStarted && !victoryOpen && visibleTargets.size === 0) showScanHint(true);
  }

  /* =========================================================
     6) Logic ตอนพบ Target (ทั้ง AR จริง และ Simulator)
     ========================================================= */
  function onTargetFound(id, source) {
    if (!gameStarted || victoryOpen) return;
    const d = DATA[id];
    if (!d) return;
    if (source === 'ar') visibleTargets.add(id);
    showScanHint(false);

    const now = Date.now();
    // กันการเด้งซ้ำรัว ๆ เวลา tracking กระพริบ (เฉพาะกล้องจริง)
    if (source === 'ar' && lastSeen[id] && now - lastSeen[id] < 3000) { lastSeen[id] = now; return; }
    lastSeen[id] = now;

    if (state.mission.includes(id)) {
      if (!state.found.includes(id)) {
        state.found.push(id);
        saveState();
        renderHUD(id);
        Sound.play('success');
        vibrate([40, 40, 80]);
        showCard(id, true);
        setTimeout(() => Sound.speak(d.hanzi, d.id), 450);
        if (state.found.length >= MISSION_SIZE) {
          setTimeout(showVictory, 3200);
        }
      } else {
        if (currentCardId !== id) {
          Sound.play('again');
          showCard(id, false);
          Sound.speak(d.hanzi, d.id);
        }
      }
    } else {
      Sound.play('miss');
      vibrate(60);
      toast('เจอคำว่า "<span class="t-hz">' + d.hanzi + '</span>" (<b>' + d.meaning + '</b>)<br>แต่ไม่อยู่ในภารกิจของคุณ ลองหาคำอื่นดูนะ!', 3400);
    }
  }

  function onTargetLost(id) {
    visibleTargets.delete(id);
    if (visibleTargets.size === 0 && !ui.kcard.classList.contains('show')) showScanHint(true);
  }

  /* =========================================================
     7) Victory
     ========================================================= */
  function makeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 5; i++) s += chars[(Math.random() * chars.length) | 0];
    return s;
  }
  function fmtTime(ts) {
    try {
      return new Date(ts).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) { return new Date(ts).toLocaleString(); }
  }

  function showVictory() {
    if (victoryOpen) return;
    if (!state.completedAt) {
      state.completedAt = Date.now();
      state.code = makeCode();
      saveState();
    }
    victoryOpen = true;
    hideCard();
    showScanHint(false);
    ui.vCards.innerHTML = '';
    state.mission.forEach((id, i) => {
      const d = DATA[id];
      const el = document.createElement('div');
      el.className = 'v-card';
      el.style.animationDelay = (0.25 + i * 0.12) + 's';
      el.innerHTML = '<div class="hz">' + d.hanzi + '</div><div class="py">' + d.pinyin + '</div><div class="th">' + d.meaning + '</div>';
      ui.vCards.appendChild(el);
    });
    const words = state.mission.map((id) => DATA[id]);
    ui.vBlessing.innerHTML =
      '<span class="zh">' + words.map((d) => d.hanzi).join(' · ') + '</span><br>' +
      'ขอให้ปีนี้ ' + words.map((d) => d.meaning).join(' ') + ' เฮง ๆ ตลอดปี! 🧧';
    ui.vCode.textContent = state.code;
    ui.vTime.textContent = 'สำเร็จเมื่อ ' + fmtTime(state.completedAt);
    ui.victory.classList.remove('hidden');
    ui.victoryInner.classList.remove('enter');
    void ui.victoryInner.offsetWidth;
    ui.victoryInner.classList.add('enter');
    ui.victory.scrollTop = 0;
    Sound.play('victory');
    vibrate([80, 60, 80, 60, 200]);
    Confetti.start(7000);
    setTimeout(() => Sound.speak('五福临门', 'victory'), 900);
  }

  function resetMission() {
    state = newMission();
    saveState();
    victoryOpen = false;
    Confetti.stop();
    ui.victory.classList.add('hidden');
    hideCard();
    renderHUD();
    Object.keys(lastSeen).forEach((k) => delete lastSeen[k]);
    Sound.play('tap');
    toast('🎲 สุ่มภารกิจใหม่แล้ว! ดูคำใบ้ด้านบนแล้วออกตามหาได้เลย', 2600);
    showScanHint(true);
  }

  /* =========================================================
     8) ตรวจ targets.mind / เริ่ม AR
     ========================================================= */
  async function probeTargets() {
    if (FORCE_DEMO) return { ok: false, reason: 'เปิดด้วย ?demo=true' };
    if (location.protocol === 'file:') return { ok: false, reason: 'เปิดจากไฟล์ในเครื่อง (file://)' };
    if (!window.isSecureContext) return { ok: false, reason: 'ต้องเปิดผ่าน HTTPS เพื่อใช้กล้อง' };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return { ok: false, reason: 'เบราว์เซอร์ไม่รองรับกล้อง' };
    if (!window.AFRAME) return { ok: false, reason: 'โหลด A-Frame/MindAR ไม่สำเร็จ' };
    try {
      let r = await fetch('./targets.mind', { method: 'HEAD', cache: 'no-store' });
      if (r.status === 405 || r.status === 501) r = await fetch('./targets.mind', { cache: 'no-store' });
      if (!r.ok) return { ok: false, reason: 'ไม่พบไฟล์ targets.mind' };
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return { ok: false, reason: 'ไม่พบไฟล์ targets.mind' };
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'ไม่พบไฟล์ targets.mind' };
    }
  }

  function bindTargets() {
    document.querySelectorAll('[mindar-image-target]').forEach((el) => {
      const attr = el.getAttribute('mindar-image-target');
      const idx = typeof attr === 'object' ? attr.targetIndex : parseInt(String(attr).replace(/\D+/g, ''), 10);
      el.addEventListener('targetFound', () => onTargetFound(idx, 'ar'));
      el.addEventListener('targetLost', () => onTargetLost(idx));
    });
  }

  /* วิดีโอกล้องบางเครื่อง (iOS / เบราว์เซอร์ในแอป) ได้สตรีมแล้วแต่ไม่ยอมเล่น = จอดำ
     → สั่ง play() ซ้ำ, ให้แตะจอเพื่อเล่น และถ้ายังไม่ขึ้นภาพ แนะนำให้เปิดในเบราว์เซอร์หลัก */
  function watchVideo() {
    const findVideo = () => Array.from(document.querySelectorAll('body > video')).pop();
    const kick = () => {
      const v = findVideo();
      if (!v) return;
      v.muted = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    };
    const isLive = () => {
      const v = findVideo();
      return !!(v && !v.paused && v.readyState >= 2 && v.videoWidth > 0);
    };
    kick();
    const onTap = () => { kick(); if (isLive()) document.removeEventListener('touchend', onTap, true); };
    document.addEventListener('touchend', onTap, true);
    document.addEventListener('click', onTap, true);
    setTimeout(kick, 800);
    setTimeout(() => {
      if (isLive()) return;
      kick();
      toast('📷 ยังไม่เห็นภาพจากกล้อง? <b>แตะหน้าจอ 1 ครั้ง</b>' +
        (IN_APP ? '<br>หรือเปิดลิงก์นี้ใน <b>' + (IS_IOS ? 'Safari' : 'Chrome') + '</b> แทนแอป ' + IN_APP : ''), 6000);
    }, 3000);
    setTimeout(() => {
      if (isLive()) return;
      toast('📷 กล้องยังไม่แสดงภาพ<br>ลองปิดแอปอื่นที่ใช้กล้อง แล้วเปิดลิงก์ใน <b>' + (IS_IOS ? 'Safari' : 'Chrome') + '</b> ใหม่อีกครั้ง', 7000);
    }, 9000);
  }

  function startAR() {
    const scene = $('ar-scene');
    ui.loader.classList.remove('hidden');
    ui.loaderText.textContent = 'กำลังเปิดกล้อง AR...';
    let settled = false;

    const fail = (msg) => {
      if (settled) return;
      settled = true;
      ui.loader.classList.add('hidden');
      try { scene.systems['mindar-image-system'].stop(); } catch (e) { /* ignore */ }
      enableSimulator('เปิดกล้องไม่สำเร็จ');
      toast('📷 ' + (msg || 'ไม่สามารถเปิดกล้องได้') + '<br>สลับเป็น <b>โหมดจำลอง</b> ให้ชั่วคราว', 4500);
      showScanHint(true);
    };

    scene.addEventListener('arReady', () => {
      if (settled) return;
      settled = true;
      ui.loader.classList.add('hidden');
      document.body.classList.add('ar-live');
      document.documentElement.classList.add('ar-live');
      ui.modePill.textContent = '📷 กล้อง AR พร้อมแล้ว';
      ui.modePill.classList.remove('hidden');
      setTimeout(() => ui.modePill.classList.add('hidden'), 2500);
      showScanHint(true);
      watchVideo();
    }, { once: true });
    scene.addEventListener('arError', () => fail('ไม่ได้รับอนุญาตให้ใช้กล้อง หรือกล้องไม่พร้อมใช้งาน'), { once: true });

    const go = () => {
      try {
        scene.systems['mindar-image-system'].start();
      } catch (e) {
        fail('เริ่มระบบ AR ไม่สำเร็จ');
      }
    };
    if (scene.hasLoaded) go();
    else scene.addEventListener('loaded', go, { once: true });

    // กันค้าง: ถ้า 60 วินาทียังไม่พร้อม (targets.mind ~6.6 MB อาจโหลดช้าบนเน็ตมือถือ) ให้สลับไปโหมดจำลอง
    setTimeout(() => { if (!settled) ui.loaderText.textContent = 'กำลังโหลดข้อมูลป้าย... (เน็ตช้า รอสักครู่)'; }, 8000);
    setTimeout(() => fail('โหลดข้อมูลป้ายหรือเปิดกล้องใช้เวลานานเกินไป'), 60000);
  }

  /* =========================================================
     9) Boot
     ========================================================= */
  function boot() {
    ui = {
      start: $('start'), btnStart: $('btn-start'), startMode: $('start-mode'),
      hud: $('hud'), slots: $('hud-slots'), count: $('hud-count'), bar: $('hud-bar'), btnReset: $('btn-reset'),
      modePill: $('mode-pill'), scanHint: $('scan-hint'), scanText: $('scan-text'),
      kcard: $('kcard'), kcStatus: $('kc-status'), kcHanzi: $('kc-hanzi'), kcPinyin: $('kc-pinyin'),
      kcReading: $('kc-reading'), kcMeaning: $('kc-meaning'), kcFact: $('kc-fact'),
      kcSpeak: $('kc-speak'), kcOk: $('kc-ok'), kcClose: $('kc-close'),
      toast: $('toast'), simBar: $('sim-bar'), simButtons: $('sim-buttons'),
      loader: $('loader'), loaderText: $('loader-text'),
      victory: $('victory'), victoryInner: $('victory-inner'), vCards: $('v-cards'),
      vBlessing: $('v-blessing'), vCode: $('v-code'), vTime: $('v-time'), btnReplay: $('btn-replay')
    };

    const saved = loadState();
    if (saved && !saved.completedAt) state = saved;
    else state = newMission();
    saveState();

    renderHUD();
    renderSimulator();
    bindTargets();

    const probe = probeTargets().then((res) => {
      ui.startMode.textContent = res.ok
        ? '✅ พร้อมสแกนด้วยกล้อง AR'
        : '🧪 โหมดจำลอง: ' + res.reason;
      if (state.found.length > 0) ui.btnStart.textContent = 'เล่นต่อ (' + state.found.length + '/5)';
      return res;
    });

    if (IN_APP) {
      const note = document.createElement('div');
      note.className = 'inapp-note';
      const browser = IS_IOS ? 'Safari' : 'Chrome';
      note.innerHTML = '⚠️ กำลังเปิดผ่านแอป <b>' + IN_APP + '</b> กล้องอาจเป็นจอดำ<br>' +
        'แนะนำกด <b>⋯ / ⋮</b> แล้วเลือก “เปิดใน ' + browser + '”';
      if (!IS_IOS) {
        const a = document.createElement('a');
        a.className = 'inapp-btn';
        a.textContent = 'เปิดใน Chrome';
        a.href = 'intent://' + location.host + location.pathname + location.search +
          '#Intent;scheme=https;package=com.android.chrome;end';
        note.appendChild(document.createElement('br'));
        note.appendChild(a);
      }
      ui.startMode.insertAdjacentElement('afterend', note);
    }

    ui.btnStart.addEventListener('click', async () => {
      Sound.unlock(); // ต้องเรียกใน user gesture เพื่อปลดล็อกเสียงบน iOS/Android
      Sound.play('tap');
      ui.btnStart.disabled = true;
      const res = await probe;
      gameStarted = true;
      ui.start.classList.add('hidden');
      ui.hud.classList.remove('hidden');
      if (res.ok) startAR();
      else { enableSimulator(res.reason); showScanHint(true); }
    });

    ui.kcSpeak.addEventListener('click', () => {
      if (currentCardId >= 0) Sound.speak(DATA[currentCardId].hanzi, currentCardId);
    });

    let noVoiceWarned = false;
    Sound.onNoVoice(() => {
      if (noVoiceWarned) return;
      noVoiceWarned = true;
      toast('🔇 อุปกรณ์นี้ยังไม่มีเสียงอ่านภาษาจีน<br>ลองเชื่อมต่ออินเทอร์เน็ต หรือติดตั้งเสียง <b>ภาษาจีน (จีนกลาง)</b> ในการตั้งค่า “แปลงข้อความเป็นเสียง”', 5000);
    });
    ui.kcOk.addEventListener('click', () => { Sound.play('tap'); hideCard(); });
    ui.kcClose.addEventListener('click', () => { Sound.play('tap'); hideCard(); });

    ui.btnReset.addEventListener('click', () => {
      if (victoryOpen) return;
      if (state.found.length === 0 || window.confirm('สุ่มภารกิจใหม่? ความคืบหน้าปัจจุบันจะหายไป')) resetMission();
    });
    ui.btnReplay.addEventListener('click', resetMission);

    window.addEventListener('resize', updateSimHeight);
    // กันการซูม/ดับเบิลแทปบน iOS
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // สำหรับดีบักใน console
  window.SopapGame = {
    simulate: (id) => onTargetFound(id, 'sim'),
    reset: () => resetMission(),
    state: () => JSON.parse(JSON.stringify(state))
  };
})();
