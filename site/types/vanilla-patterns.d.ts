/*
 * Types for the vanilla reference implementations the live demos mount.
 * The classes are plain JS in patterns/<id>/vanilla/ and the site compiles
 * with allowJs off, so their public surface is declared here. Only what the
 * demo drivers call is declared.
 */

declare module '@patterns/approval-gate/vanilla/ApprovalGate.js' {
  export interface ApprovalGateOptions {
    summary: string;
    payload: string;
    irreversible?: boolean;
    consequence?: string;
    onApprove: (payload: string) => void | Promise<void>;
    onReject?: () => void;
  }
  export class ApprovalGate {
    constructor(options: ApprovalGateOptions);
    mount(container: HTMLElement | string): void;
    approve(): Promise<void>;
    reject(): void;
  }
}

declare module '@patterns/streaming-response/vanilla/StreamingResponse.js' {
  export class StreamingResponse {
    constructor(options?: { onStop?: (() => void) | null });
    mount(container: HTMLElement | string): void;
    startStream(): void;
    appendContent(chunk: string): void;
    completeStream(): void;
    failStream(error: string): void;
    stop(): void;
    reset(): void;
    destroy(): void;
  }
}

declare module '@patterns/thinking-visibility/vanilla/ThinkingVisibility.js' {
  export type ThinkingPhase = 'idle' | 'thinking' | 'answering' | 'completed';
  export class ThinkingVisibility {
    constructor(options?: { label?: string });
    mount(container: HTMLElement | string): void;
    setPhase(phase: ThinkingPhase): void;
    appendThinking(chunk: string): void;
    getAnswerContainer(): HTMLElement;
  }
}
