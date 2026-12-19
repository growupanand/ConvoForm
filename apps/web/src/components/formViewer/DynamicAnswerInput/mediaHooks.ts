import { type RefObject, useEffect, useRef } from "react";

export function releaseMediaStream(
  stream: MediaStream | null,
  video?: HTMLVideoElement | null,
) {
  stream?.getTracks().forEach((track) => track.stop());
  if (video) {
    video.srcObject = null;
  }
}

/**
 * Bind the active camera stream to whichever video element is currently
 * mounted. `activeKey` must change when the video element is replaced (for
 * example from the inline preview to the recording overlay).
 */
export function useMediaStreamPreview(options: {
  videoRef: RefObject<HTMLVideoElement | null>;
  streamRef: RefObject<MediaStream | null>;
  activeKey: string | null;
}) {
  const { videoRef, streamRef, activeKey } = options;

  useEffect(() => {
    if (!activeKey || !videoRef.current || !streamRef.current) {
      return;
    }

    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => {
      // Autoplay may be blocked; the preview still shows the first frame.
    });
  }, [activeKey, videoRef, streamRef]);
}

/**
 * Move focus to the state's primary control after state changes, skipping the
 * initial mount.
 */
export function useFocusOnStateChange(
  state: string,
  getTarget: () => HTMLElement | null | undefined,
) {
  const hasMountedRef = useRef(false);
  const getTargetRef = useRef(getTarget);
  getTargetRef.current = getTarget;

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const frame = requestAnimationFrame(() => getTargetRef.current()?.focus());
    return () => cancelAnimationFrame(frame);
  }, [state]);
}

export function useWarnBeforeUnload(active: boolean) {
  useEffect(() => {
    if (!active) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [active]);
}
