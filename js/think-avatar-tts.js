/**
 * Think! Avatar TTS — Universal Speaking Engine v1.1
 * ═══════════════════════════════════════════════════
 * Drop-in Gemini Neural TTS module for any Think! Design project.
 * Proven across: AVA (Kore), Tia TM (Sulafat), EMMA (Kore), GRANT (Gacrux)
 *
 * v1.1 Changes:
 *   - Added `proxyUrl` config — routes TTS through server proxy (no client-side API key)
 *   - Kept `apiKeySource` as fallback for local dev / direct API calls
 *   - Pre-recorded WAV files are project-specific via `preRecorded` map
 *
 * Usage:
 *   const avatar = ThinkAvatarTTS.create({
 *     name: 'AVA',
 *     voice: 'Kore',
 *     avatarId: 'ava-avatar',
 *     proxyUrl: '/.netlify/functions/gemini-tts-proxy',   // Server-side key
 *     apiKeySource: () => localStorage.getItem('key'),    // Fallback only
 *     preRecorded: { 'welcome': 'assets/audio/en-welcome.wav' },
 *     speakingClass: 'speaking',
 *     onSpeakStart: () => {},
 *     onSpeakEnd: () => {},
 *     onMuteChanged: (muted) => {}
 *   });
 *
 *   avatar.speak('Hello world');       // Live Gemini TTS via proxy
 *   avatar.speak('welcome');           // Pre-recorded WAV lookup
 *   avatar.toggleMute();               // Toggle with UI update
 *   avatar.stop();                     // Stop + clear queue
 *   avatar.isMuted();                  // Check state
 *
 * Architecture:
 *   speak(textOrKey)
 *     ├─ hasPreRecording(key)? → playFile(path) → fallback: generateLive(text)
 *     └─ else → generateLive(text) → PCM→WAV→decodeAudioData→play
 *
 * NO browser speechSynthesis — robotic voices degrade UX.
 * If Gemini API fails, skip silently.
 */

const ThinkAvatarTTS = (() => {

  /**
   * Create a new avatar TTS instance.
   * Each project gets its own instance with its own queue, voice, and config.
   */
  function create(config = {}) {
    // ── Config ──
    const NAME = config.name || 'Avatar';
    const VOICE_NAME = config.voice || 'Kore';
    const TTS_MODEL = config.model || 'gemini-2.5-flash-preview-tts';
    const AVATAR_ID = config.avatarId || null;
    const SPEAKING_CLASS = config.speakingClass || 'speaking';
    const MUTE_STORAGE_KEY = config.muteKey || `${NAME.toLowerCase()}_tts_muted`;
    const PROXY_URL = config.proxyUrl || null;
    const getApiKey = config.apiKeySource || (() => '');

    // ── Callbacks ──
    const onSpeakStart = config.onSpeakStart || (() => {});
    const onSpeakEnd = config.onSpeakEnd || (() => {});
    const onTextGenerated = config.onTextGenerated || (() => {});
    const onMuteChanged = config.onMuteChanged || (() => {});

    // ── State ──
    let _isMuted = false;
    let _isSpeaking = false;
    let _audioContext = null;
    let _currentSource = null;
    let _queue = [];
    let _processing = false;
    let _abortController = null;   // Cancels in-flight TTS fetch on stop()
    let _generation = 0;           // Increments on each speak/stop — stale responses are rejected

    // Pre-recorded WAV mapping { key: 'path/to/file.wav' }
    let _preRecorded = config.preRecorded || {};

    // ═══════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════

    function init() {
      _isMuted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
      _updateAvatarState();
      console.log(`[${NAME} TTS] Initialized — Voice: ${VOICE_NAME}, Muted: ${_isMuted}, Proxy: ${PROXY_URL ? 'YES' : 'direct'}`);
    }

    // ═══════════════════════════════════════
    // SPEAK — Main public entry point
    // ═══════════════════════════════════════

    /**
     * Queue text for playback.
     * @param {string} textOrKey - Pre-recorded key OR raw text
     * @param {object} opts - { coachingKey: string, fallbackText: string }
     */
    function speak(textOrKey, opts = {}) {
      console.log(`[${NAME} TTS] speak() called — muted: ${_isMuted}, speaking: ${_isSpeaking}, key: "${textOrKey?.substring(0,40)}..."`);
      if (_isMuted) {
        console.log(`[${NAME} TTS] Blocked — voice is muted`);
        return;
      }

      // CRITICAL: Stop current speech + cancel in-flight requests
      if (_isSpeaking || _processing) stop();

      // New generation — any stale audio from old requests will be rejected
      _generation++;
      const myGen = _generation;
      console.log(`[${NAME} TTS] Starting generation ${myGen}`);

      // Pre-warm AudioContext on user gesture (browser autoplay policy)
      try {
        const ctx = _getAudioContext();
        if (ctx.state === 'suspended') {
          ctx.resume().then(() => console.log(`[${NAME} TTS] AudioContext resumed`));
        }
      } catch (e) { /* will be created during playback */ }

      _queue.push({
        key: textOrKey,
        text: opts.fallbackText || textOrKey,
        coachingKey: opts.coachingKey || null,
        generation: myGen
      });

      if (!_processing) _processQueue();
    }

    // ═══════════════════════════════════════
    // QUEUE PROCESSOR — Sequential, no overlap
    // ═══════════════════════════════════════

    async function _processQueue() {
      if (_processing || _queue.length === 0) return;
      _processing = true;
      const gen = _generation;

      while (_queue.length > 0 && gen === _generation) {
        const item = _queue.shift();
        // Reject items from a previous generation
        if (item.generation !== undefined && item.generation !== _generation) {
          console.log(`[${NAME} TTS] Skipping stale queue item (gen ${item.generation} vs ${_generation})`);
          continue;
        }
        try {
          // 1. Try pre-recorded WAV
          if (_preRecorded[item.key]) {
            try {
              await _playFile(_preRecorded[item.key]);
              continue;
            } catch (e) {
              console.log(`[${NAME} TTS] Pre-recorded not found: "${item.key}", trying live...`);
            }
          }

          // 2. Fallback: Live Gemini Neural TTS
          if (gen !== _generation) break;  // Stop was called during pre-recorded attempt
          await _generateLiveAudio(item.text);

        } catch (err) {
          if (err.name === 'AbortError') {
            console.log(`[${NAME} TTS] Fetch aborted (stop was called)`);
          } else {
            console.warn(`[${NAME} TTS] Playback failed, skipping:`, err.message);
          }
          _setSpeaking(false);
        }
      }

      _processing = false;
    }

    // ═══════════════════════════════════════
    // AUDIO CONTEXT — Deferred until user gesture
    // ═══════════════════════════════════════

    function _getAudioContext() {
      if (!_audioContext || _audioContext.state === 'closed') {
        _audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      return _audioContext;
    }

    // ═══════════════════════════════════════
    // PRE-RECORDED WAV PLAYBACK
    // ═══════════════════════════════════════

    function _playFile(url) {
      const gen = _generation;
      return new Promise(async (resolve, reject) => {
        try {
          if (_isMuted || gen !== _generation) {
            _setSpeaking(false);
            return resolve();
          }

          const audioCtx = _getAudioContext();
          if (audioCtx.state === 'suspended') await audioCtx.resume();

          if (_isMuted || gen !== _generation) {
            _setSpeaking(false);
            return resolve();
          }

          _setSpeaking(true);

          _abortController = new AbortController();
          const response = await fetch(url, { signal: _abortController.signal });
          if (_isMuted || gen !== _generation) {
            _setSpeaking(false);
            return resolve();
          }
          if (!response.ok) throw new Error(`HTTP ${response.status}`);

          const arrayBuffer = await response.arrayBuffer();
          if (_isMuted || gen !== _generation) {
            _setSpeaking(false);
            return resolve();
          }

          const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
          if (_isMuted || gen !== _generation) {
            _setSpeaking(false);
            return resolve();
          }

          _currentSource = audioCtx.createBufferSource();
          _currentSource.buffer = audioBuffer;
          _currentSource.connect(audioCtx.destination);

          _currentSource.onended = () => {
            _currentSource = null;
            _setSpeaking(false);
            resolve();
          };

          _currentSource.start(0);
        } catch (err) {
          _setSpeaking(false);
          if (err.name === 'AbortError' || gen !== _generation || _isMuted) {
            resolve();
          } else {
            reject(err);
          }
        }
      });
    }

    // ═══════════════════════════════════════
    // LIVE GEMINI TTS — Proxy or Direct API
    // ═══════════════════════════════════════

    async function _generateLiveAudio(text) {
      const gen = _generation;
      console.log(`[${NAME} TTS] _generateLiveAudio — gen: ${gen}, text length: ${text.length}, proxy: ${PROXY_URL ? 'YES' : 'direct'}`);
      const audioCtx = _getAudioContext();
      if (audioCtx.state === 'suspended') {
        console.log(`[${NAME} TTS] Resuming suspended AudioContext...`);
        await audioCtx.resume();
      }

      if (_isMuted || gen !== _generation) {
        _setSpeaking(false);
        return;
      }

      _setSpeaking(true);

      // Create AbortController for this request
      _abortController = new AbortController();
      const signal = _abortController.signal;

      let data;

      if (PROXY_URL) {
        // ── Server-side proxy — API key stays on server ──
        console.log(`[${NAME} TTS] Fetching from proxy: ${PROXY_URL}`);
        const response = await fetch(PROXY_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: VOICE_NAME, model: TTS_MODEL }),
          signal
        });

        // Check if stop was called while waiting for response
        if (gen !== _generation || _isMuted) {
          console.log(`[${NAME} TTS] Generation changed or muted during fetch, discarding`);
          _setSpeaking(false);
          return;
        }

        console.log(`[${NAME} TTS] Proxy response: ${response.status}`);
        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`TTS proxy ${response.status}: ${errText.substring(0, 200)}`);
        }

        data = await response.json();
      } else {
        // ── Direct API call — requires client-side key ──
        const apiKey = getApiKey();
        if (!apiKey) {
          console.log(`[${NAME} TTS] No API key and no proxy — voice disabled.`);
          _setSpeaking(false);
          return;
        }

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } }
                }
              }
            }),
            signal
          }
        );

        if (gen !== _generation || _isMuted) {
          _setSpeaking(false);
          return;
        }

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`Gemini TTS API ${response.status}: ${errText.substring(0, 200)}`);
        }

        data = await response.json();
      }

      if (gen !== _generation || _isMuted) {
        _setSpeaking(false);
        return;
      }

      const audioPart = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData);

      if (!audioPart?.inlineData) {
        throw new Error('No audio data in Gemini response');
      }

      await _playLiveAudio(audioPart.inlineData, audioCtx, gen);
    }

    // ═══════════════════════════════════════
    // PCM → WAV CONVERSION (In-Memory)
    // CRITICAL: WAV wrapper + decodeAudioData eliminates static
    // ═══════════════════════════════════════

    function _playLiveAudio(inlineData, audioCtx, gen) {
      return new Promise(async (resolve, reject) => {
        try {
          if (_isMuted || (typeof gen === 'number' && gen !== _generation)) {
            _setSpeaking(false);
            return resolve();
          }

          const raw = atob(inlineData.data);
          const pcmBytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) pcmBytes[i] = raw.charCodeAt(i);

          const mime = inlineData.mimeType || '';
          const rateMatch = mime.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? parseInt(rateMatch[1]) : 24000;

          // Build WAV header (44 bytes)
          const dataSize = pcmBytes.length;
          const wavBuffer = new ArrayBuffer(44 + dataSize);
          const view = new DataView(wavBuffer);
          const writeStr = (off, s) => {
            for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
          };

          writeStr(0, 'RIFF');
          view.setUint32(4, 36 + dataSize, true);
          writeStr(8, 'WAVE');
          writeStr(12, 'fmt ');
          view.setUint32(16, 16, true);
          view.setUint16(20, 1, true);      // PCM format
          view.setUint16(22, 1, true);      // Mono
          view.setUint32(24, sampleRate, true);
          view.setUint32(28, sampleRate * 2, true);
          view.setUint16(32, 2, true);      // block align
          view.setUint16(34, 16, true);     // bits per sample
          writeStr(36, 'data');
          view.setUint32(40, dataSize, true);
          new Uint8Array(wavBuffer, 44).set(pcmBytes);

          // Browser-native decoding — eliminates static
          const audioBuffer = await audioCtx.decodeAudioData(wavBuffer);

          if (_isMuted || (typeof gen === 'number' && gen !== _generation)) {
            console.log(`[${NAME} TTS] Discarding decoded audio (stopped or muted during decode)`);
            _setSpeaking(false);
            return resolve();
          }

          _currentSource = audioCtx.createBufferSource();
          _currentSource.buffer = audioBuffer;
          _currentSource.connect(audioCtx.destination);

          _currentSource.onended = () => {
            _currentSource = null;
            _setSpeaking(false);
            resolve();
          };

          _currentSource.start(0);
        } catch (err) {
          _setSpeaking(false);
          if (_isMuted || (typeof gen === 'number' && gen !== _generation)) {
            resolve();
          } else {
            reject(err);
          }
        }
      });
    }

    // ═══════════════════════════════════════
    // MUTE / UNMUTE
    // ═══════════════════════════════════════

    function toggleMute() {
      // Toggle mute state
      _isMuted = !_isMuted;
      localStorage.setItem(MUTE_STORAGE_KEY, String(_isMuted));

      // Always stop active speech when muting (or whenever toggle is pressed while speaking)
      if (_isMuted || _isSpeaking) {
        stop();
      }

      _updateAvatarState();
      onMuteChanged(_isMuted);

      console.log(`[${NAME} TTS] ${_isMuted ? 'Muted' : 'Unmuted'}`);
      return _isMuted;
    }

    /**
     * Force unmute without the isSpeaking guard.
     * Used by avatar click handlers that need to guarantee unmute.
     */
    function forceUnmute() {
      if (!_isMuted) return;
      _isMuted = false;
      localStorage.setItem(MUTE_STORAGE_KEY, 'false');
      _updateAvatarState();
      onMuteChanged(false);
      console.log(`[${NAME} TTS] Force unmuted`);
    }

    function isMuted() {
      return _isMuted;
    }

    function isSpeaking() {
      return _isSpeaking;
    }

    // ═══════════════════════════════════════
    // STOP — Clear queue + halt playback
    // ═══════════════════════════════════════

    function stop() {
      console.log(`[${NAME} TTS] stop() — aborting gen ${_generation}`);
      _generation++;  // Invalidate any in-flight requests
      _queue = [];
      _processing = false;

      // Cancel in-flight fetch
      if (_abortController) {
        try { _abortController.abort(); } catch (e) {}
        _abortController = null;
      }

      // Stop current audio playback
      if (_currentSource) {
        try {
          _currentSource.onended = null;
          _currentSource.stop(0);
        } catch (e) {}
        _currentSource = null;
      }

      // Suspend AudioContext to instantly silence any buffered hardware audio
      if (_audioContext && _audioContext.state === 'running') {
        try { _audioContext.suspend(); } catch (e) {}
      }

      _setSpeaking(false);
    }

    // ═══════════════════════════════════════
    // AVATAR STATE — Speaking ring + badge
    // ═══════════════════════════════════════

    function _setSpeaking(speaking) {
      _isSpeaking = speaking;
      if (speaking) onSpeakStart();
      else onSpeakEnd();
      _updateAvatarState();
    }

    function _updateAvatarState() {
      if (!AVATAR_ID) return;
      const avatar = document.getElementById(AVATAR_ID);
      if (!avatar) return;

      // Speaking ring
      avatar.classList.toggle(SPEAKING_CLASS, _isSpeaking);

      // Voice badge
      const badge = avatar.querySelector('.voice-badge');
      if (badge) {
        badge.textContent = _isMuted ? '🔇' : '🔊';
      }
    }

    // ═══════════════════════════════════════
    // PRE-RECORDED MANAGEMENT
    // ═══════════════════════════════════════

    /**
     * Register additional pre-recorded WAV files.
     * @param {object} map - { key: 'path/to/file.wav', ... }
     */
    function registerPreRecorded(map) {
      _preRecorded = { ..._preRecorded, ...map };
    }

    /**
     * Load a coaching manifest JSON file.
     * Format: [{ id: 'key', path: 'assets/audio/key.wav' }, ...]
     */
    async function loadManifest(url) {
      try {
        const resp = await fetch(url);
        if (!resp.ok) {
          console.log(`[${NAME} TTS] No manifest at ${url}`);
          return;
        }
        const manifest = await resp.json();
        manifest.forEach(entry => {
          _preRecorded[entry.id] = entry.path;
        });
        console.log(`[${NAME} TTS] Loaded ${manifest.length} pre-recorded files`);
      } catch (e) {
        console.log(`[${NAME} TTS] Manifest load failed:`, e.message);
      }
    }

    // ═══════════════════════════════════════
    // INIT on creation
    // ═══════════════════════════════════════
    init();

    // ═══════════════════════════════════════
    // PUBLIC API
    // ═══════════════════════════════════════
    return {
      speak,
      stop,
      toggleMute,
      forceUnmute,
      isMuted,
      isSpeaking,
      registerPreRecorded,
      loadManifest,
      init
    };
  }

  // ═══════════════════════════════════════
  // SPEAKING RING CSS (inject once)
  // ═══════════════════════════════════════

  function injectSpeakingCSS(brandColor = '#003366') {
    if (document.getElementById('think-avatar-tts-css')) return;
    const style = document.createElement('style');
    style.id = 'think-avatar-tts-css';
    style.textContent = `
      .speaking {
        border-color: #22c55e !important;
        animation: thinkAvatarPulse 1.2s ease-in-out infinite;
      }
      @keyframes thinkAvatarPulse {
        0%, 100% { box-shadow: 0 0 12px 2px rgba(34,197,94,0.25); transform: scale(1); }
        50% { box-shadow: 0 0 40px 10px rgba(34,197,94,0.2); transform: scale(1.02); }
      }
      .voice-badge {
        position: absolute; bottom: 4px; right: 4px;
        background: rgba(0,0,0,0.7); border-radius: 50%;
        width: 30px; height: 30px; display: flex;
        align-items: center; justify-content: center;
        font-size: 14px; border: 2px solid white;
        cursor: pointer; z-index: 2;
      }
    `;
    document.head.appendChild(style);
  }

  // Factory + CSS injector
  return { create, injectSpeakingCSS };

})();

console.log('[Think! Avatar TTS] Universal module loaded v1.1 (proxy support)');
