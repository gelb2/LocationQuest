// 촬영 브라우저의 소리를 끈다. 영상의 소리는 mix.mjs 가 파일에서 섞으므로 여기서는 아무 소리도 필요 없다.
(() => {
  const { connect, disconnect } = AudioNode.prototype, silent = new WeakMap();
  AudioNode.prototype.connect = function (target, ...rest) {
    if (!(target instanceof AudioDestinationNode)) return connect.call(this, target, ...rest);
    let gain = silent.get(target);
    if (!gain) { gain = target.context.createGain(); gain.gain.value = 0; connect.call(gain, target); silent.set(target, gain); }
    connect.call(this, gain, ...rest.slice(0, 1));
    return target;
  };
  AudioNode.prototype.disconnect = function (target, ...rest) {
    if (!arguments.length) return disconnect.call(this);
    return disconnect.call(this, silent.get(target) ?? target, ...rest);
  };
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
})();
