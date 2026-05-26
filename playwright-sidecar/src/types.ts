export type ReplayAction =
  | {
      type: "click";
      locator: string;
      timeoutMs?: number;
    }
  | {
      type: "fill";
      locator: string;
      value: string;
      timeoutMs?: number;
    }
  | {
      type: "press";
      locator: string;
      key: string;
      timeoutMs?: number;
    }
  | {
      type: "select";
      locator: string;
      values: string | string[];
      timeoutMs?: number;
    }
  | {
      type: "navigate";
      url: string;
      timeoutMs?: number;
    }
  | {
      type: "wait";
      timeoutMs: number;
    };

export interface ReplayRequest {
  startUrl: string;
  actions: ReplayAction[];
  headless?: boolean;
  slowMoMs?: number;
  trace?: boolean;
  traceDir?: string;
}

export interface ReplayResult {
  ok: true;
  actionsCompleted: number;
  tracePath?: string;
}

export interface ReplayFailure {
  ok: false;
  error: string;
  actionsCompleted?: number;
  tracePath?: string;
}

export type ReplayResponse = ReplayResult | ReplayFailure;

export type ReplayRunner = (request: ReplayRequest) => Promise<ReplayResult>;
