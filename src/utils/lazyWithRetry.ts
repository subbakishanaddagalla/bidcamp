import React, { useEffect, useState, type ComponentType } from 'react';

const RETRY_DELAYS_MS = [350, 900, 1600];

export interface LazyRetryOptions {
  devPath?: string;
  exportName?: string;
  silentOnError?: boolean;
  label?: string;
}

const resolvedCache = new WeakMap<
  () => Promise<{ default: ComponentType<any> }>,
  ComponentType<any>
>();

async function loadWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: LazyRetryOptions
): Promise<T> {
  const cached = resolvedCache.get(importer);
  if (cached) return cached as T;

  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      let mod: { default: T };
      if (attempt > 0 && import.meta.env.DEV && options?.devPath) {
        const sep = options.devPath.includes('?') ? '&' : '?';
        const cacheBustedUrl = `${options.devPath}${sep}retry=${attempt}_${Date.now()}`;
        const rawMod = (await import(/* @vite-ignore */ cacheBustedUrl)) as Record<
          string,
          unknown
        >;
        const resolved = (
          options.exportName ? rawMod[options.exportName] : rawMod.default
        ) as T | undefined;
        if (!resolved) {
          throw new Error(`Missing export ${options.exportName || 'default'} in ${options.devPath}`);
        }
        mod = { default: resolved };
      } else {
        mod = await importer();
      }
      resolvedCache.set(importer, mod.default);
      return mod.default;
    } catch (err) {
      lastError = err;
      if (attempt < RETRY_DELAYS_MS.length) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, RETRY_DELAYS_MS[attempt]);
        });
      }
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: LazyRetryOptions
): React.FC<React.ComponentProps<T>> {
  const LazyRetryComponent: React.FC<React.ComponentProps<T>> = (props) => {
    const [Component, setComponent] = useState<ComponentType<any> | null>(
      () => resolvedCache.get(importer) ?? null
    );
    const [failed, setFailed] = useState(false);
    const [attemptKey, setAttemptKey] = useState(0);

    useEffect(() => {
      const cached = resolvedCache.get(importer);
      if (cached) {
        setComponent(() => cached);
        setFailed(false);
        return;
      }

      let cancelled = false;
      setFailed(false);

      loadWithRetry(importer, options)
        .then((loaded) => {
          if (!cancelled) {
            setComponent(() => loaded);
            setFailed(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setFailed(true);
          }
        });

      return () => {
        cancelled = true;
      };
    }, [attemptKey]);

    if (Component) {
      return React.createElement(Component, props);
    }

    if (failed) {
      if (options?.silentOnError) {
        return null;
      }
      return React.createElement(
        'div',
        {
          className:
            'mx-auto my-4 flex max-w-md flex-col items-center gap-2.5 rounded-2xl border border-line bg-surface p-5 text-center text-sm text-muted',
        },
        React.createElement(
          'p',
          { className: 'font-medium text-ink' },
          `Unable to load ${options?.label || 'this panel'} right now.`
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => setAttemptKey((k) => k + 1),
            className:
              'cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-hover',
          },
          'Retry'
        )
      );
    }

    return null;
  };

  return LazyRetryComponent;
}
