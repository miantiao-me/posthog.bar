export interface MetrixEnv {
  id?: string;
  title?: string;
  reason?: string;
  inputs?: Record<string, unknown>;
}

export interface MetrixEventPayload {
  type?: string;
  tag?: string;
}

export interface MetrixOutputs {
  notch?: string;
}

declare global {
  const $metrix: {
    readonly platform?: string;
    readonly timeZone?: string;
    readonly panel?: {
      open(): Promise<void>;
    };
    secret(name: string): string | undefined;
    invalidate(): void;
    openURL(url: string): void;
    togglePanel(): void;
    outputs?(): MetrixOutputs;
    caniuse?(name: string): Promise<boolean>;
    system?(command: "app.locale"): Promise<string>;
  };
}
