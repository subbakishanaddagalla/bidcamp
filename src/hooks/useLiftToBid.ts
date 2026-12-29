import { useCallback, useEffect, useRef, useState } from 'react';

export type TorchSupportStatus =
  | 'off'
  | 'hardware-front'
  | 'hardware-rear'
  | 'screen-only'
  | 'denied';

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface TorchTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface UseLiftToBidOptions {
  /** Whether the user is currently allowed to place a bid (live phase, seated, not leading, enough purse). */
  canBid: boolean;
  /** Places the standard next-increment bid. */
  onBid: () => void;
}

const FLASH_DURATION_MS = 700;
const BID_COOLDOWN_MS = 1400;

// Strict 90° upright paddle-raise thresholds (beta: 0° = flat face-up, 90° = vertical facing user)
const REARM_BELOW_DEG = 50;
const TRIGGER_MIN_DEG = 80;
const TRIGGER_MAX_DEG = 110;
const HOLD_AT_90_MS = 150;

export function useLiftToBid({ canBid, onBid }: UseLiftToBidOptions) {
  const [enabled, setEnabled] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(true);
  const [flashActive, setFlashActive] = useState(false);
  const [torchStatus, setTorchStatus] = useState<TorchSupportStatus>('off');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tiltAngle, setTiltAngle] = useState<number | null>(null);

  const canBidRef = useRef(canBid);
  const onBidRef = useRef(onBid);
  const enabledRef = useRef(enabled);
  const torchEnabledRef = useRef(torchEnabled);
  const torchStatusRef = useRef<TorchSupportStatus>('off');

  useEffect(() => {
    canBidRef.current = canBid;
  }, [canBid]);

  useEffect(() => {
    onBidRef.current = onBid;
  }, [onBid]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    torchEnabledRef.current = torchEnabled;
  }, [torchEnabled]);

  useEffect(() => {
    torchStatusRef.current = torchStatus;
  }, [torchStatus]);

  const torchStreamRef = useRef<MediaStream | null>(null);
  const torchTrackRef = useRef<MediaStreamTrack | null>(null);
  const torchTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(0);

  // Strict 90° orientation tracking
  const armedRef = useRef(false);
  const entered90AtRef = useRef<number | null>(null);
  const lastAngleEmitRef = useRef<number>(0);

  const stopTorchStream = useCallback(() => {
    if (torchTimerRef.current !== null) {
      window.clearTimeout(torchTimerRef.current);
      torchTimerRef.current = null;
    }
    const track = torchTrackRef.current;
    if (track) {
      try {
        void track.applyConstraints({
          advanced: [{ torch: false } as MediaTrackConstraintSet],
        });
      } catch {
        // Ignore constraint errors during teardown
      }
      track.stop();
      torchTrackRef.current = null;
    }
    if (torchStreamRef.current) {
      torchStreamRef.current.getTracks().forEach((t) => t.stop());
      torchStreamRef.current = null;
    }
  }, []);

  const triggerScreenFlash = useCallback(() => {
    setFlashActive(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashActive(false);
      flashTimerRef.current = null;
    }, FLASH_DURATION_MS);
  }, []);

  const triggerFlash = useCallback(() => {
    // Subtle haptic feedback when supported
    try {
      navigator.vibrate?.([45, 30, 85]);
    } catch {
      // Ignore vibration failures
    }

    if (!torchEnabledRef.current) {
      return;
    }

    // Pulse physical hardware LED torch when available
    const track = torchTrackRef.current;
    const status = torchStatusRef.current;
    if (
      track &&
      track.readyState === 'live' &&
      (status === 'hardware-front' || status === 'hardware-rear')
    ) {
      void track
        .applyConstraints({
          advanced: [{ torch: true } as MediaTrackConstraintSet],
        })
        .then(() => {
          if (torchTimerRef.current !== null) {
            window.clearTimeout(torchTimerRef.current);
          }
          torchTimerRef.current = window.setTimeout(() => {
            if (torchTrackRef.current && torchTrackRef.current.readyState === 'live') {
              void torchTrackRef.current
                .applyConstraints({
                  advanced: [{ torch: false } as MediaTrackConstraintSet],
                })
                .catch(() => {});
            }
            torchTimerRef.current = null;
          }, FLASH_DURATION_MS);
        })
        .catch(() => {
          // If the device rejected the torch constraint, fall back to screen flash
          triggerScreenFlash();
        });
      return;
    }

    // Fallback when no physical hardware LED torch is exposed by the browser/device
    triggerScreenFlash();
  }, [triggerScreenFlash]);

  const fireLiftBid = useCallback(() => {
    const now = Date.now();
    if (!enabledRef.current || !canBidRef.current) return;
    if (now - lastTriggerRef.current < BID_COOLDOWN_MS) return;

    lastTriggerRef.current = now;
    armedRef.current = false;
    entered90AtRef.current = null;
    onBidRef.current();
    triggerFlash();
  }, [triggerFlash]);

  const tryOpenTorch = useCallback(async (facing: 'user' | 'environment') => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { exact: facing },
        width: { ideal: 160 },
        height: { ideal: 120 },
      },
      audio: false,
    });
    const [track] = stream.getVideoTracks();
    if (!track) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    const caps = (track.getCapabilities?.() ?? {}) as TorchTrackCapabilities;
    if (!caps.torch) {
      track.stop();
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    return { stream, track };
  }, []);

  const initHardwareTorch = useCallback(async (): Promise<TorchSupportStatus> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'screen-only';
    }

    // 1. Prefer the front-facing camera LED torch first if the phone has one
    try {
      const front = await tryOpenTorch('user');
      if (front) {
        torchStreamRef.current = front.stream;
        torchTrackRef.current = front.track;
        return 'hardware-front';
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'denied';
      }
    }

    // 2. Fallback to the rear camera LED torch (most phones only put the physical LED there)
    try {
      const rear = await tryOpenTorch('environment');
      if (rear) {
        torchStreamRef.current = rear.stream;
        torchTrackRef.current = rear.track;
        return 'hardware-rear';
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'denied';
      }
    }

    return 'screen-only';
  }, [tryOpenTorch]);

  const disable = useCallback(() => {
    enabledRef.current = false;
    torchStatusRef.current = 'off';
    setEnabled(false);
    setFlashActive(false);
    setTorchStatus('off');
    setStatusMessage(null);
    setTiltAngle(null);
    armedRef.current = false;
    entered90AtRef.current = null;
    stopTorchStream();
  }, [stopTorchStream]);

  const toggle = useCallback(async () => {
    if (enabled) {
      disable();
      return;
    }

    setStatusMessage(null);

    const hasOrientation = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    if (!hasOrientation) {
      setStatusMessage('Tilt sensor not available on this device.');
      setTorchStatus('denied');
      return;
    }

    // iOS 13+ requires explicit permission inside a user tap handler
    try {
      const doEvt =
        window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
      if (doEvt && typeof doEvt.requestPermission === 'function') {
        const res = await doEvt.requestPermission();
        if (res !== 'granted') {
          setStatusMessage('Motion permission denied. Allow it in Safari settings.');
          setTorchStatus('denied');
          return;
        }
      }
    } catch {
      setStatusMessage('Could not enable tilt sensor in this browser.');
      setTorchStatus('denied');
      return;
    }

    armedRef.current = false;
    entered90AtRef.current = null;
    enabledRef.current = true;
    setEnabled(true);

    if (!torchEnabledRef.current) {
      torchStatusRef.current = 'off';
      setTorchStatus('off');
      setStatusMessage('Lift to 90° · Torch off (vibrate only)');
      return;
    }

    setStatusMessage('Hold flat, then lift to 90° to bid');

    const status = await initHardwareTorch();
    if (!enabledRef.current || !torchEnabledRef.current) {
      stopTorchStream();
      return;
    }
    torchStatusRef.current = status;
    setTorchStatus(status);
    if (status === 'hardware-front') {
      setStatusMessage('Lift to 90° · Front flash ready');
    } else if (status === 'hardware-rear') {
      setStatusMessage('Lift to 90° · No front LED, using rear flash');
    } else if (status === 'denied') {
      setStatusMessage('Lift to 90° · Camera blocked, using screen glow');
    } else {
      setStatusMessage('Lift to 90° · No hardware torch, using screen glow');
    }
  }, [disable, enabled, initHardwareTorch, stopTorchStream]);

  const toggleTorch = useCallback(async () => {
    const next = !torchEnabledRef.current;
    torchEnabledRef.current = next;
    setTorchEnabled(next);

    if (!next) {
      setFlashActive(false);
      torchStatusRef.current = 'off';
      setTorchStatus('off');
      stopTorchStream();
      if (enabledRef.current) {
        setStatusMessage('Lift to 90° · Torch off (vibrate only)');
      }
      return;
    }

    if (!enabledRef.current) {
      return;
    }

    setStatusMessage('Enabling torch...');
    const status = await initHardwareTorch();
    if (!enabledRef.current || !torchEnabledRef.current) {
      stopTorchStream();
      return;
    }
    torchStatusRef.current = status;
    setTorchStatus(status);
    if (status === 'hardware-front') {
      setStatusMessage('Lift to 90° · Front flash ready');
    } else if (status === 'hardware-rear') {
      setStatusMessage('Lift to 90° · No front LED, using rear flash');
    } else if (status === 'denied') {
      setStatusMessage('Lift to 90° · Camera blocked, using screen glow');
    } else {
      setStatusMessage('Lift to 90° · No hardware torch, using screen glow');
    }
  }, [initHardwareTorch, stopTorchStream]);

  // Strict 90° orientation listener (no simple-tilt or casual acceleration misfires)
  useEffect(() => {
    if (!enabled) return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null) return;
      const now = Date.now();
      const beta = e.beta;

      // Throttled live tilt readout for clear user feedback
      if (now - lastAngleEmitRef.current > 120) {
        lastAngleEmitRef.current = now;
        setTiltAngle(Math.round(Math.max(0, Math.min(180, beta))));
      }

      // Only arm once the phone is held down below 50°
      if (beta < REARM_BELOW_DEG) {
        if (now - lastTriggerRef.current > 700) {
          armedRef.current = true;
        }
        entered90AtRef.current = null;
        return;
      }

      // Require deliberate ~90° upright hold (80°–110°) for at least 150ms
      const in90Zone = beta >= TRIGGER_MIN_DEG && beta <= TRIGGER_MAX_DEG;
      if (!in90Zone) {
        entered90AtRef.current = null;
        return;
      }

      if (!armedRef.current || !canBidRef.current) {
        entered90AtRef.current = null;
        return;
      }

      if (entered90AtRef.current === null) {
        entered90AtRef.current = now;
        return;
      }

      if (now - entered90AtRef.current >= HOLD_AT_90_MS) {
        fireLiftBid();
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [enabled, fireLiftBid]);

  // Clean up camera torch and timers on unmount
  useEffect(() => {
    return () => {
      stopTorchStream();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [stopTorchStream]);

  return {
    enabled,
    torchEnabled,
    flashActive,
    torchStatus,
    statusMessage,
    tiltAngle,
    toggle,
    toggleTorch,
    disable,
  };
}
