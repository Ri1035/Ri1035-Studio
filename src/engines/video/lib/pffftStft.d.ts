export declare class PffftSTFT {
  nFft: number
  hopLength: number
  dimF: number
  constructor(nFft: number, hopLength: number, dimF: number)
  init(): Promise<void>
  dimTFor(chunkSize: number): number
  forward(input: Float32Array, batchSize: number, chunkSize: number): Float32Array
  inverse(specData: Float32Array, batchSize: number): Float32Array
}
