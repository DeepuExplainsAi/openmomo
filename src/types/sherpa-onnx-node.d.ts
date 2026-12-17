/**
 * Type shim for the optional `sherpa-onnx-node` native module (no published
 * typings). We only use its OfflineTts / OnlineRecognizer entry points.
 */
declare module "sherpa-onnx-node" {
  export const OfflineTts: new (config: unknown) => {
    generate: (text: string, options?: unknown) => { samples: Float32Array; sampleRate: number };
  };
  export const OnlineRecognizer: new (config: unknown) => {
    createStream: () => unknown;
    isReady: (stream: unknown) => boolean;
    decode: (stream: unknown) => void;
    isEndpoint: (stream: unknown) => boolean;
    getResult: (stream: unknown) => { text: string };
  };
}
