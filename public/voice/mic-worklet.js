/**
 * Microphone capture for the AI twin voice call.
 * Resamples the mic (usually 48 kHz) to 16 kHz mono PCM16 and posts 512-sample frames
 * (32 ms, the gateway's VAD step) as transferable ArrayBuffers. Also posts the input
 * level (0..1) about 15 times a second for the visualiser.
 */
class MicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.pos = 0;
    this.acc = 0;
    this.count = 0;
    this.frame = new Int16Array(512);
    this.len = 0;
    this.levelSum = 0;
    this.levelN = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      const s = input[i];
      this.levelSum += s * s;
      this.levelN++;
      // box-filter decimation: average the input samples that fall into each output sample
      this.acc += s;
      this.count++;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        const v = Math.max(-1, Math.min(1, this.acc / this.count));
        this.frame[this.len++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        this.acc = 0;
        this.count = 0;
        if (this.len === this.frame.length) {
          this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
          this.frame = new Int16Array(512);
          this.len = 0;
        }
      }
    }
    if (this.levelN >= sampleRate / 15) {
      this.port.postMessage({
        level: Math.min(1, Math.sqrt(this.levelSum / this.levelN) * 4),
      });
      this.levelSum = 0;
      this.levelN = 0;
    }
    return true;
  }
}

registerProcessor("mic-capture", MicCapture);
