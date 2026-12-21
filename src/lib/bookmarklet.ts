// A browser bookmarklet that sends an image on any webpage straight to the
// OS clipboard — which the Shelf's existing clipboard watcher (shelf.rs,
// task 34) already picks up as a new capture if "Watch for new images" is
// on. Deliberately NOT a new ingestion path of its own: the bookmarklet's
// only job is "get this image onto the clipboard reliably," reusing 100% of
// the already-built clipboard-to-Shelf pipeline rather than adding a second
// one (e.g. a local HTTP server the bookmarklet could POST to, which would
// mean running a listening server whenever the app is open — a much bigger,
// riskier surface for the same end result).
//
// Milanote's own clipper attaches the source page's URL to whatever it
// saves — task 46 matches that: the same clipboard write also includes a
// "text/plain" representation holding the page's URL, as a second MIME type
// on the *same* ClipboardItem (an OS clipboard can hold several
// representations of one copy at once). The Shelf's clipboard poller reads
// both from the same tick and carries the URL through to whichever board
// the capture lands on (`ImageItem.sourceUrl`).
//
// Honest limitation, not hidden from the user (see the Settings copy that
// links here): reading a cross-origin image's actual pixels is bound by the
// same browser security model every page script is bound by (CORS) — a
// bookmarklet cannot bypass it the way a browser *extension* with host
// permissions could. Many image CDNs (including Pinterest's own) do serve
// permissive CORS headers and work fine; a site that doesn't falls back to
// copying the image's *link* as plain text instead, which this app's own
// paste handler (App.tsx's onPaste) already turns into a remote image item
// directly — so the fallback still results in something you can paste in,
// just not something the Shelf's clipboard watcher treats as an image.

export const BOOKMARKLET_CODE = `(function(){
  if (window.__mbPicking) return;
  window.__mbPicking = true;
  var overlay = document.createElement('div');
  overlay.textContent = 'Moodboard Companion: click an image to capture (Esc to cancel)';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;padding:10px 16px;background:#18181b;color:#fff;font:600 13px -apple-system,BlinkMacSystemFont,sans-serif;z-index:2147483647;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3)';
  document.body.appendChild(overlay);
  function cleanup(){
    overlay.remove();
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    window.__mbPicking = false;
  }
  function toast(msg){ overlay.textContent = msg; setTimeout(cleanup, 2200); }
  function onKey(e){ if (e.key === 'Escape') cleanup(); }
  function onClick(e){
    var img = e.target && e.target.closest ? e.target.closest('img') : null;
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    document.removeEventListener('click', onClick, true);
    var src = img.currentSrc || img.src;
    fetch(src, { mode: 'cors' }).then(function(r){ return r.blob(); }).then(function(blob){
      var objUrl = URL.createObjectURL(blob);
      var probe = new Image();
      probe.onload = function(){
        var canvas = document.createElement('canvas');
        canvas.width = probe.naturalWidth;
        canvas.height = probe.naturalHeight;
        canvas.getContext('2d').drawImage(probe, 0, 0);
        URL.revokeObjectURL(objUrl);
        canvas.toBlob(function(pngBlob){
          if (!pngBlob) { toast('This site blocks reading that image directly.'); return; }
          if (!navigator.clipboard || !navigator.clipboard.write) { toast('Clipboard access unavailable here.'); return; }
          var urlBlob = new Blob([location.href], { type: 'text/plain' });
          navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob, 'text/plain': urlBlob })]).then(function(){
            toast('Copied! Turn on "Watch for new images" in Moodboard Companion and it will appear in the Shelf.');
          }).catch(function(){ toast('Clipboard write failed.'); });
        }, 'image/png');
      };
      probe.src = objUrl;
    }).catch(function(){
      if (!navigator.clipboard || !navigator.clipboard.writeText) { toast('Could not copy anything from this image.'); return; }
      navigator.clipboard.writeText(src).then(function(){
        toast('This site blocks direct image copying — copied the image link instead. Paste it (Cmd+V) right into Moodboard Companion.');
      }).catch(function(){ toast('Could not copy anything from this image.'); });
    });
  }
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
})();`;

export function bookmarkletHref(): string {
  return "javascript:" + encodeURIComponent(BOOKMARKLET_CODE);
}
