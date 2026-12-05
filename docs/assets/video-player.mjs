const dialog = document.getElementById("video-player");
const title = document.getElementById("video-player-title");
const container = document.getElementById("video-player-frame");
const status = document.getElementById("video-player-status");
const retry = document.getElementById("video-player-retry");
const loadTimeout = 8_000;
let apiRequest;
let attempt;
let trigger;

function iframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiRequest) {
    apiRequest = new Promise(resolve => {
      const script = document.createElement("script");
      const fail = () => finish(null);
      const timer = window.setTimeout(fail, loadTimeout);
      function finish(api) {
        window.clearTimeout(timer);
        script.removeEventListener("error", fail);
        delete window.onYouTubeIframeAPIReady;
        if (!api) script.remove();
        resolve(api);
      }
      window.onYouTubeIframeAPIReady = () => finish(window.YT);
      script.src = "https://www.youtube.com/iframe_api";
      script.addEventListener("error", fail, { once:true });
      document.head.append(script);
    }).then(api => {
      if (!api) apiRequest = undefined;
      return api;
    });
  }
  return apiRequest;
}

function stopPlayback() {
  const previous = attempt;
  attempt = undefined;
  window.clearTimeout(previous?.timer);
  previous?.player?.destroy();
  container.replaceChildren();
}

function startPlayback(video) {
  stopPlayback();
  const url = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}`);
  url.search = new URLSearchParams({ autoplay:"1", playsinline:"1", rel:"0", enablejsapi:"1", origin:window.location.origin });
  const frame = document.createElement("iframe");
  frame.id = "youtube-embed";
  frame.title = `${video.title} · YouTube 플레이어`;
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.src = url.href;

  const current = { video };
  attempt = current;
  const update = text => {
    if (attempt !== current) return;
    window.clearTimeout(current.timer);
    status?.replaceChildren(text);
  };
  const delayed = "영상이 표시되지 않으면 다시 불러오세요.";
  status?.replaceChildren("영상을 불러오는 중입니다.");
  current.timer = window.setTimeout(() => update(delayed), loadTimeout);
  container.append(frame);

  iframeApi().then(api => {
    if (attempt !== current || !api?.Player) return;
    current.player = new api.Player(frame, {
      events: {
        onReady: () => update(""),
        onStateChange: event => { if (event.data === 1) update(""); },
        onAutoplayBlocked: () => update("영상 화면의 재생 버튼을 누르세요."),
        onError: () => update("영상을 재생하지 못했습니다. 다시 불러오기를 눌러 보세요."),
      },
    });
  }).catch(() => update(delayed));
}

export function showVideo(video, button) {
  title.textContent = video.title;
  trigger = button;
  dialog.showModal();
  startPlayback(video);
}

export function closeVideo() {
  if (dialog.open) dialog.close();
}

retry?.addEventListener("click", () => {
  if (attempt) startPlayback(attempt.video);
});

dialog.addEventListener("close", () => {
  if (dialog.open) return;
  stopPlayback();
  if (trigger?.isConnected) trigger.focus({ preventScroll:true });
  trigger = undefined;
});
